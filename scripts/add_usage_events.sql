-- Per-call usage/cost logging for every paid API call the voice pipeline
-- makes (Deepgram transcription, Anthropic classification), managed via
-- the new "Usage & Cost" module in the web app.
--
-- Granularity: one row per API call, not a pre-aggregated daily rollup -
-- this keeps drill-down possible later (which specific recording cost
-- what) and the write path is a plain INSERT, no increment-or-insert
-- logic. At today's call volume (a handful of calls per recording) this
-- is nowhere near a scale concern; if it ever becomes one, roll this up
-- into a summary table fed by a scheduled job rather than changing the
-- write path here.
--
-- Cost is captured, not computed on the fly - see this feature's design
-- decision. `cost_usd` is the actual dollar amount at CURRENT PUBLISHED
-- RATES at the moment of the call (see reason_key's rate table in
-- scripts/valtown_slack_val/lib/usage.ts and web/lib/usage.ts - the same
-- constants must be kept in sync between both runtimes, same requirement
-- as ENCRYPTION_KEY). If a provider's price changes later, past rows keep
-- reflecting what was actually true when logged; only the rate table used
-- by NEW calls changes.
--
-- `reason_key` is an open, ever-growing set on purpose ('audio_transcribe',
-- 'intent_analysis' today) - a plain TEXT column, no CHECK constraint
-- restricting it to a fixed list, because the whole point of this table
-- is that new features will add new reasons over time without a migration
-- each time. reason_display_name is stored alongside it (not looked up
-- from a separate table) so a row remains self-describing even if the
-- display name for a reason_key changes later - old rows keep the label
-- that was true when they were logged, consistent with cost_usd's same
-- "capture what was true at the time" principle.
CREATE TABLE IF NOT EXISTS usage_events (
    usage_event_id      BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tenant_id            BIGINT NOT NULL REFERENCES tenants(tenant_id) ON DELETE CASCADE,

    provider              TEXT NOT NULL CHECK (provider IN ('deepgram', 'anthropic')),
    reason_key             TEXT NOT NULL,          -- e.g. 'audio_transcribe', 'intent_analysis'
    reason_display_name    TEXT NOT NULL,          -- e.g. 'Audio Transcription', 'Intent Analysis'

    -- Usage quantities - only the columns relevant to the provider are
    -- populated (Deepgram bills by audio duration, Anthropic by tokens).
    audio_seconds          NUMERIC(10, 2),          -- Deepgram calls only
    input_tokens           INTEGER,                 -- Anthropic calls only
    output_tokens          INTEGER,                 -- Anthropic calls only

    cost_usd               NUMERIC(10, 6) NOT NULL, -- actual $ cost, computed at call time (see header)

    intent_id              BIGINT REFERENCES intents(intent_id) ON DELETE SET NULL, -- nullable: the call might fail before an intent row exists
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- The dashboard's cost breakdown groups/filters by tenant + reason + time
-- range - this index covers that access pattern directly.
CREATE INDEX IF NOT EXISTS idx_usage_events_tenant_reason_time
    ON usage_events (tenant_id, reason_key, created_at DESC);

-- Register the new module (see add_modules.sql for the pattern). Assigned
-- to the default tenant only for now, same rollout approach as
-- configuration_management (add_tenant_config.sql) - explicit opt-in per
-- tenant rather than automatic, since this is a new module still being
-- proven out rather than a foundational one every tenant should have from
-- day one.
INSERT INTO modules (module_key, display_name, description, status, sort_order) VALUES
    ('usage_cost', 'Usage & Cost', 'Breakdown of what Deepgram and Anthropic usage actually costs, by reason.', 'active', 5)
ON CONFLICT (module_key) DO NOTHING;

INSERT INTO tenant_modules (tenant_id, module_id)
SELECT 1, module_id FROM modules WHERE module_key = 'usage_cost'
ON CONFLICT (tenant_id, module_id) DO NOTHING;
