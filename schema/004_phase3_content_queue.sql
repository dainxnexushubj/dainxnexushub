-- Phase 3: Merchant content queue for Faces of the Unspoken social launch.
-- Safe to apply after 001_init.sql, 002_phase1.sql, and 003_phase2_merchant.sql.

CREATE TABLE IF NOT EXISTS merchant_content_queue (
    id TEXT PRIMARY KEY,
    brand TEXT NOT NULL DEFAULT 'faces-of-the-unspoken',
    post_number INTEGER,
    day_number INTEGER,
    slot TEXT NOT NULL CHECK (slot IN ('morning', 'evening', 'custom')),
    theme_style TEXT NOT NULL DEFAULT 'silver' CHECK (theme_style IN ('silver', 'amber')),
    expression_tag TEXT NOT NULL DEFAULT 'stoic',
    pillar TEXT NOT NULL DEFAULT '',
    quote_text TEXT NOT NULL,
    caption TEXT NOT NULL DEFAULT '',
    hashtags TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL DEFAULT 'bank_original' CHECK (source_type IN ('bank_original', 'custom_upload', 'adaptation')),
    platforms_json TEXT NOT NULL DEFAULT '["tiktok","instagram"]',
    media_url TEXT NOT NULL DEFAULT '',
    media_kind TEXT NOT NULL DEFAULT 'quote_card' CHECK (media_kind IN ('quote_card', 'image', 'video')),
    status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'ready', 'scheduled', 'posted', 'archived')),
    scheduled_for TEXT,
    posted_at TEXT,
    dispatch_note TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_merchant_content_queue_brand_status
    ON merchant_content_queue (brand, status, day_number, slot);
