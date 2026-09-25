-- Intent-routing layer: sits in front of category-specific pipelines
-- (inventory, customer support, etc). Every transcribed audio message is
-- inserted here first as raw text + LLM classification (by the Val Town
-- val - see valtown_slack_val/); a category-specific worker (e.g.
-- process_inventory_intents.py) later reads the pending rows for its own
-- category and processes them. Manual review is the workflow today; the
-- queue_status column is what a future job dispatcher will drive off of.

CREATE TABLE IF NOT EXISTS categories (
    category_id     SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    category_name   TEXT NOT NULL UNIQUE
);

INSERT INTO categories (category_name) VALUES
    ('Inventory'),
    ('Customer Support'),
    ('Documentation'),
    ('Messaging'),
    ('Announcement'),
    ('Event Announcement'),
    ('Blog Post'),
    ('Account'),
    ('Calendar'),
    ('Reminder'),
    ('To Do'),
    ('Payment'),
    ('Invoice'),
    ('QR Code')
ON CONFLICT (category_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS ai_users (
    user_id         SMALLINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_name       TEXT NOT NULL UNIQUE
);

INSERT INTO ai_users (user_name) VALUES
    ('Usman'),
    ('Umais'),
    ('Arshad'),
    ('Kiran'),
    ('Not Identified')
ON CONFLICT (user_name) DO NOTHING;

CREATE TABLE IF NOT EXISTS intents (
    intent_id           BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    raw_text            TEXT NOT NULL,             -- verbatim transcript from Deepgram/Val Town
    user_id             SMALLINT NOT NULL REFERENCES ai_users(user_id),  -- LLM's best guess from spoken content; defaults to 'Not Identified'

    understood_intent   TEXT NOT NULL,              -- Claude's plain-language expansion of what the speaker wants done
    category_id         SMALLINT NOT NULL REFERENCES categories(category_id),
    confidence_score    NUMERIC(4, 3) NOT NULL CHECK (confidence_score >= 0 AND confidence_score <= 1),  -- category classification confidence

    source              TEXT,                       -- e.g. 'slack-audio:2026-09-25:audio_message.m4a'

    -- Drives the future job dispatcher. 'pending' today (manual review);
    -- a category worker moves it to 'processing' -> 'done'/'failed' once
    -- automated handling for that category exists.
    queue_status        TEXT NOT NULL DEFAULT 'pending'
                            CHECK (queue_status IN ('pending', 'processing', 'done', 'failed', 'dismissed')),

    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_intents_category_status ON intents(category_id, queue_status);
CREATE INDEX IF NOT EXISTS idx_intents_user_id ON intents(user_id);
CREATE INDEX IF NOT EXISTS idx_intents_created_at ON intents(created_at);
