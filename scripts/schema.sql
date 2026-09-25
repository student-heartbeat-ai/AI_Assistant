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

CREATE TABLE IF NOT EXISTS laptop_items (
    item_number     BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    lot_id          BIGINT NOT NULL REFERENCES lots(lot_id) ON DELETE RESTRICT,

    make            TEXT NOT NULL,              -- e.g. 'HP', 'Dell', 'Lenovo'
    model           TEXT NOT NULL,               -- e.g. 'EliteBook 840 G5'

    ram_size_gb     SMALLINT NOT NULL CHECK (ram_size_gb > 0),
    ram_type        TEXT NOT NULL,               -- e.g. 'DDR4', 'DDR5', 'LPDDR5'

    hard_drive      TEXT NOT NULL,               -- e.g. 'SSD', 'HDD', 'eMMC'
    hdd_subtype     TEXT,                        -- e.g. 'NVMe', 'SATA' — SSDs only, NULL otherwise
    storage_size_gb INTEGER CHECK (storage_size_gb > 0),

    processor       TEXT NOT NULL,               -- e.g. 'Intel Core i3-8130U'

    quantity        INTEGER NOT NULL DEFAULT 0 CHECK (quantity >= 0),   -- units currently on hand
    units_sold      INTEGER NOT NULL DEFAULT 0 CHECK (units_sold >= 0), -- cumulative units sold

    unit_price      NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),    -- cost basis per unit
    selling_price   NUMERIC(10, 2) CHECK (selling_price >= 0),          -- current/most recent sale price

    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT hdd_subtype_only_for_ssd
        CHECK (hdd_subtype IS NULL OR hard_drive ILIKE 'SSD')
);

CREATE INDEX IF NOT EXISTS idx_laptop_items_lot_id ON laptop_items(lot_id);
CREATE INDEX IF NOT EXISTS idx_laptop_items_make_model ON laptop_items(make, model);

-- Keep updated_at current on every write.
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_laptop_items_updated_at ON laptop_items;
CREATE TRIGGER trg_laptop_items_updated_at
    BEFORE UPDATE ON laptop_items
    FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- Optional but recommended: an append-only audit trail of every sale/
-- restock event, independent of the mutable laptop_items row. Pairs well
-- with the auto-execute pipeline — even though quantity/units_sold get
-- overwritten in place, this table keeps a permanent record of what each
-- transcript-driven change actually did.
CREATE TABLE IF NOT EXISTS inventory_events (
    event_id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    item_number     BIGINT NOT NULL REFERENCES laptop_items(item_number) ON DELETE CASCADE,
    event_type      TEXT NOT NULL CHECK (event_type IN ('sale', 'restock', 'adjustment')),
    quantity_delta  INTEGER NOT NULL,            -- negative for sales, positive for restocks
    unit_price      NUMERIC(10, 2),              -- price at time of event, if applicable
    source          TEXT,                        -- e.g. 'slack-audio:2026-09-25:audio_message.m4a'
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inventory_events_item_number ON inventory_events(item_number);

-- Anything the pipeline can't apply automatically — the generated SQL's
-- WHERE clause matched zero rows, more than one row, or the model itself
-- was unsure — lands here for a human to resolve instead of being applied
-- blindly or silently dropped.
CREATE TABLE IF NOT EXISTS inventory_update_review (
    review_id       BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    transcript      TEXT NOT NULL,
    proposed_sql    TEXT,                        -- NULL if the model couldn't propose anything
    match_count     INTEGER,                     -- how many laptop_items rows the WHERE clause matched, if known
    reason          TEXT NOT NULL,                -- e.g. 'ambiguous_match', 'no_match', 'model_uncertain'
    source          TEXT,                         -- e.g. 'slack-audio:2026-09-25:audio_message.m4a'
    status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'resolved', 'dismissed')),
    resolved_item_number BIGINT REFERENCES laptop_items(item_number),
    resolution_notes TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at     TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_inventory_update_review_status ON inventory_update_review(status);
