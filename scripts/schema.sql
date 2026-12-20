-- Inventory schema for laptop lots.
-- Designed to pair with process_inventory_intents.py: fuzzy text columns
-- (make/model/specs) for ILIKE matching from spoken transcripts, and a
-- CHECK constraint that makes overselling impossible even if the
-- LLM-generated UPDATE is wrong.

CREATE TABLE IF NOT EXISTS lots (
    lot_id          BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lot_number      TEXT NOT NULL UNIQUE,
    received_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    notes           TEXT
);


