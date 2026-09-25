#!/usr/bin/env python3
"""
Inventory category worker.

Reads pending rows from the `intents` table (queue_status='pending',
category='Inventory') that the Val Town val (see valtown_slack_val/) has
already queued in real time from Slack audio, asks Claude to turn each
one's raw transcript into a SQL statement against your real inventory
schema, and executes it against Postgres.

This script does not touch Slack or Val Town directly - the val is the
front door that transcribes audio and inserts into `intents`; this script
only drains the Inventory-category slice of that queue. Run it on-demand
or on a schedule (e.g. cron, Task Scheduler) to apply queued Inventory
intents to your actual inventory table.

Setup
-----
1. Install deps:
       pip install -r requirements.txt

2. Run intent_schema.sql and schema.sql against your database if you
   haven't already (see their headers).

3. Fill in .env: DATABASE_URL, INVENTORY_TABLES (comma-separated allowlist
   of tables the generated SQL may touch), ANTHROPIC_API_KEY.

4. Run it:
       python process_inventory_intents.py --dry-run   # print SQL only
       python process_inventory_intents.py              # execute it
       python process_inventory_intents.py --limit 10   # process at most N

Safety model
------------
- Every intent's generated SQL runs in its own transaction. If execution
  raises, that transaction is rolled back and the script moves on to the
  next intent rather than aborting the whole run.
- The model is instructed to only ever emit UPDATE/INSERT statements against
  the allowlisted tables (never DDL, DELETE, or TRUNCATE), and the script
  independently re-checks the generated SQL against that allowlist and a
  statement-type check before running it - the LLM's output is not trusted
  blindly.
- Before running any generated UPDATE, the script re-runs its WHERE clause
  as a SELECT COUNT(*). If that count isn't exactly 1 - the transcript's
  description matched no row, or matched several - the statement is NOT
  executed. Instead it's inserted into the inventory_update_review table
  (see schema.sql) with the transcript, proposed SQL, match count, and
  reason, for a human to resolve manually. The same staging happens when
  the model returns no SQL at all, or when the allowlist check rejects it.
- Every intent processed is marked 'done' (applied or staged for review) or
  'failed' (transient error - eligible to retry on the next run) in the
  intents table's queue_status column.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import anthropic
import psycopg
from dotenv import load_dotenv

LOG_PATH = Path(__file__).parent / "inventory_updates.log"
MODEL_ID = "claude-sonnet-5"
CATEGORY_NAME = "Inventory"

# Only these statement types are ever allowed to execute, regardless of what
# the model returns.
ALLOWED_STATEMENT_PREFIXES = ("UPDATE", "INSERT")


@dataclass
class Config:
    database_url: str
    inventory_tables: list[str]


def load_config() -> Config:
    load_dotenv()

    missing = [k for k in ("DATABASE_URL",) if not os.environ.get(k)]
    if missing:
        print(f"Missing required .env variable(s): {', '.join(missing)}", file=sys.stderr)
        sys.exit(1)

    tables_raw = os.environ.get("INVENTORY_TABLES", "")
    tables = [t.strip() for t in tables_raw.split(",") if t.strip()]

    return Config(database_url=os.environ["DATABASE_URL"], inventory_tables=tables)


# --- Postgres: intent queue ----------------------------------------------

def fetch_pending_inventory_intents(conn: "psycopg.Connection", limit: int | None) -> list[dict[str, Any]]:
    query = """
        SELECT i.intent_id, i.raw_text, i.understood_intent, i.source, u.user_name
        FROM intents i
        JOIN categories c ON c.category_id = i.category_id
        JOIN ai_users u ON u.user_id = i.user_id
        WHERE c.category_name = %s AND i.queue_status = 'pending'
        ORDER BY i.created_at ASC
    """
    params: list[Any] = [CATEGORY_NAME]
    if limit:
        query += " LIMIT %s"
        params.append(limit)

    with conn.cursor() as cur:
        cur.execute(query, params)
        cols = [d.name for d in cur.description]
        return [dict(zip(cols, row)) for row in cur.fetchall()]


def mark_intent_status(conn: "psycopg.Connection", intent_id: int, status: str) -> None:
    with conn.cursor() as cur:
        cur.execute(
            "UPDATE intents SET queue_status = %s, processed_at = now() WHERE intent_id = %s",
            (status, intent_id),
        )
    conn.commit()


# --- Postgres: inventory schema introspection & execution ----------------

def introspect_schema(conn: "psycopg.Connection", tables: list[str]) -> str:
    """Return a compact text description of the given tables' columns/types."""
    lines = []
    with conn.cursor() as cur:
        for qualified in tables:
            if "." in qualified:
                schema, table = qualified.split(".", 1)
            else:
                schema, table = "public", qualified

            cur.execute(
                """
                SELECT column_name, data_type, is_nullable, column_default
                FROM information_schema.columns
                WHERE table_schema = %s AND table_name = %s
                ORDER BY ordinal_position
                """,
                (schema, table),
            )
            rows = cur.fetchall()
            if not rows:
                lines.append(f"-- WARNING: {qualified} not found in information_schema, skipping")
                continue

            lines.append(f"TABLE {schema}.{table} (")
            for col, dtype, nullable, default in rows:
                bits = [f"  {col} {dtype}"]
                if nullable == "NO":
                    bits.append("NOT NULL")
                if default:
                    bits.append(f"DEFAULT {default}")
                lines.append(" ".join(bits))
            lines.append(")")
    return "\n".join(lines)


def validate_sql_against_allowlist(sql: str, allowed_tables: list[str]) -> tuple[bool, str]:
    """Best-effort guard: statement type + referenced-table allowlist check.

    This is a safety net, not a full SQL parser - it exists to catch a model
    mistake or a DROP/DELETE it wasn't supposed to write, not to sandbox
    adversarial input.
    """
    stripped = sql.strip().rstrip(";")
    if not stripped:
        return False, "empty statement"

    first_word = stripped.split(None, 1)[0].upper()
    if first_word not in ALLOWED_STATEMENT_PREFIXES:
        return False, f"statement type '{first_word}' is not allowed (only UPDATE/INSERT)"

    if ";" in stripped:
        return False, "multiple statements in one SQL string are not allowed"

    allowed_names = set()
    for t in allowed_tables:
        allowed_names.add(t.lower())
        allowed_names.add(t.split(".")[-1].lower())

    referenced = re.findall(
        r"\b(?:UPDATE|INSERT\s+INTO|FROM|JOIN)\s+([a-zA-Z_][a-zA-Z0-9_.]*)",
        stripped,
        flags=re.IGNORECASE,
    )
    if not referenced:
        return False, "could not identify a target table in the statement"

    for table in referenced:
        if table.lower() not in allowed_names:
            return False, f"statement references table '{table}' which is not in INVENTORY_TABLES"

    return True, ""


def extract_update_target(sql: str) -> tuple[str, str] | None:
    """For an UPDATE statement, return (table, where_clause) or None (e.g. for INSERT)."""
    match = re.match(
        r"\s*UPDATE\s+([a-zA-Z_][a-zA-Z0-9_.]*)\s+SET\s+.*?\sWHERE\s+(.+)$",
        sql.strip().rstrip(";"),
        flags=re.IGNORECASE | re.DOTALL,
    )
    if not match:
        return None
    return match.group(1), match.group(2)


def count_matching_rows(conn: "psycopg.Connection", table: str, where_clause: str) -> int:
    with conn.cursor() as cur:
        cur.execute(f"SELECT COUNT(*) FROM {table} WHERE {where_clause}")  # noqa: S608 - table/clause already allowlist-validated
        (count,) = cur.fetchone()
    return count


def stage_for_review(
    conn: "psycopg.Connection",
    transcript: str,
    proposed_sql: str | None,
    match_count: int | None,
    reason: str,
    source: str,
) -> None:
    with conn.cursor() as cur:
        cur.execute(
            """
            INSERT INTO inventory_update_review
                (transcript, proposed_sql, match_count, reason, source)
            VALUES (%s, %s, %s, %s, %s)
            """,
            (transcript, proposed_sql, match_count, reason, source),
        )
    conn.commit()


def execute_sql(conn: "psycopg.Connection", sql: str) -> str:
    """Run one statement in its own transaction. Returns a result summary."""
    try:
        with conn.cursor() as cur:
            cur.execute(sql)
            rowcount = cur.rowcount
        conn.commit()
        return f"committed ({rowcount} row(s) affected)"
    except Exception as exc:
        conn.rollback()
        raise RuntimeError(f"execution failed, rolled back: {exc}") from exc


# --- Claude: intent -> SQL -------------------------------------------------

SQL_GENERATION_SYSTEM_PROMPT = """\
You convert a spoken inventory update - already transcribed and expanded \
into a plain-language intent - into a single SQL statement against a \
Postgres inventory database.

Rules:
- Output only UPDATE or INSERT statements. Never DELETE, DROP, TRUNCATE, ALTER, \
  or any DDL/DCL statement.
- Only reference the tables and columns given in the schema below. Never invent \
  column or table names.
- A sale decreases the relevant quantity column (e.g. `quantity = quantity - N`); \
  a restock increases it. Use relative arithmetic (`column = column - N` or \
  `column = column + N`), never overwrite a quantity with an absolute value \
  unless the transcript explicitly states the new total.
- Match a spoken product description (e.g. "HP i3 laptops, 16 GB RAM") to the \
  most plausible existing row by name/description columns using a WHERE clause \
  with ILIKE, rather than assuming an ID. If no column in the schema could \
  plausibly identify the row, set "sql" to null and explain why in "notes".
- If the intent is ambiguous, not an inventory update, or you are not \
  reasonably confident in the mapping, set "sql" to null rather than guessing.
- Never fabricate a WHERE clause that would match every row (e.g. always-true \
  conditions) - an unconstrained UPDATE is worse than doing nothing.
"""


def generate_sql(client: anthropic.Anthropic, schema_text: str, raw_text: str, understood_intent: str) -> dict[str, Any]:
    response = client.messages.create(
        model=MODEL_ID,
        max_tokens=1024,
        thinking={"type": "adaptive"},
        output_config={
            "effort": "low",
            "format": {
                "type": "json_schema",
                "schema": {
                    "type": "object",
                    "properties": {
                        "sql": {
                            "type": ["string", "null"],
                            "description": "A single UPDATE or INSERT statement, or null if no confident update can be made.",
                        },
                        "notes": {
                            "type": "string",
                            "description": "Brief explanation of the mapping made, or why sql is null.",
                        },
                    },
                    "required": ["sql", "notes"],
                    "additionalProperties": False,
                },
            },
        },
        system=SQL_GENERATION_SYSTEM_PROMPT + "\n\nSchema:\n" + schema_text,
        messages=[
            {
                "role": "user",
                "content": f'Raw transcript: "{raw_text}"\nUnderstood intent: "{understood_intent}"',
            }
        ],
    )

    if response.stop_reason == "refusal":
        return {"sql": None, "notes": f"model declined: {response.stop_details}"}

    text_block = next((b for b in response.content if b.type == "text"), None)
    if text_block is None:
        return {"sql": None, "notes": "model returned no text content"}

    return json.loads(text_block.text)


# --- Main -----------------------------------------------------------------

def log_line(line: str) -> None:
    print(line)
    with open(LOG_PATH, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--dry-run", action="store_true", help="Print generated SQL but do not execute it or update queue_status")
    parser.add_argument("--limit", type=int, default=None, help="Process at most N pending intents")
    args = parser.parse_args()

    config = load_config()

    if not config.inventory_tables:
        print(
            "INVENTORY_TABLES is empty in .env - refusing to guess which tables to touch.\n"
            "Set INVENTORY_TABLES=schema.table[,schema.table...] and re-run.",
            file=sys.stderr,
        )
        sys.exit(1)

    claude = anthropic.Anthropic()
    conn = psycopg.connect(config.database_url)

    try:
        intents = fetch_pending_inventory_intents(conn, args.limit)
        if not intents:
            print(f"No pending '{CATEGORY_NAME}' intents to process.")
            return

        print(f"Found {len(intents)} pending '{CATEGORY_NAME}' intent(s).", file=sys.stderr)
        schema_text = introspect_schema(conn, config.inventory_tables)

        for intent in intents:
            intent_id = intent["intent_id"]
            raw_text = intent["raw_text"]
            understood_intent = intent["understood_intent"]
            source = intent["source"] or f"intent:{intent_id}"

            print(f"\n--- intent_id={intent_id} (user={intent['user_name']}) ---")
            print(f"Raw: {raw_text}")
            print(f"Understood: {understood_intent}")

            try:
                result = generate_sql(claude, schema_text, raw_text, understood_intent)
            except Exception as exc:  # noqa: BLE001 - surface any generation failure and continue
                log_line(f"[intent {intent_id}] SQL generation failed: {exc}")
                if not args.dry_run:
                    mark_intent_status(conn, intent_id, "failed")
                continue

            sql = result.get("sql")
            notes = result.get("notes", "")
            print(f"Notes: {notes}")

            if not sql:
                log_line(f"[intent {intent_id}] no SQL generated ({notes}) - staged for review")
                if not args.dry_run:
                    stage_for_review(conn, raw_text, None, None, "model_uncertain", source)
                    mark_intent_status(conn, intent_id, "done")
                continue

            print(f"Generated SQL: {sql}")

            ok, reason = validate_sql_against_allowlist(sql, config.inventory_tables)
            if not ok:
                log_line(f"[intent {intent_id}] REJECTED - {reason} | sql={sql}")
                if not args.dry_run:
                    stage_for_review(conn, raw_text, sql, None, f"rejected: {reason}", source)
                    mark_intent_status(conn, intent_id, "done")
                continue

            if args.dry_run:
                log_line(f"[intent {intent_id}] DRY RUN - would execute | sql={sql}")
                continue

            # For UPDATEs, require the WHERE clause to match exactly one row.
            # Zero or multiple matches go to the review table instead of running.
            target = extract_update_target(sql)
            if target is not None:
                table, where_clause = target
                try:
                    match_count = count_matching_rows(conn, table, where_clause)
                except Exception as exc:  # noqa: BLE001 - malformed WHERE clause etc.
                    log_line(f"[intent {intent_id}] could not evaluate match count ({exc}) - staged for review")
                    stage_for_review(conn, raw_text, sql, None, "match_count_error", source)
                    mark_intent_status(conn, intent_id, "done")
                    continue

                if match_count != 1:
                    match_reason = "no_match" if match_count == 0 else "ambiguous_match"
                    log_line(f"[intent {intent_id}] {match_reason} ({match_count} row(s)) - staged for review | sql={sql}")
                    stage_for_review(conn, raw_text, sql, match_count, match_reason, source)
                    mark_intent_status(conn, intent_id, "done")
                    continue

            try:
                outcome = execute_sql(conn, sql)
                log_line(f"[intent {intent_id}] {outcome} | sql={sql}")
                mark_intent_status(conn, intent_id, "done")
            except RuntimeError as exc:
                log_line(f"[intent {intent_id}] {exc} | sql={sql}")
                mark_intent_status(conn, intent_id, "failed")
    finally:
        conn.close()


if __name__ == "__main__":
    main()
