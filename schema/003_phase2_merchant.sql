-- Phase 2: Merchant opportunity, offer, and marketing launch persistence.
-- Safe to apply after 001_init.sql and 002_phase1.sql on the existing dainxranger database.

CREATE TABLE IF NOT EXISTS merchant_opportunities (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    niche TEXT NOT NULL,
    offer_summary TEXT NOT NULL,
    target_audience TEXT NOT NULL,
    monetization_model TEXT NOT NULL,
    marketing_channel TEXT NOT NULL,
    launch_steps_json TEXT NOT NULL,
    risk_notes TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'idea' CHECK (status IN ('idea', 'validating', 'building', 'launched', 'archived')),
    engine TEXT NOT NULL DEFAULT 'fallback',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_merchant_opportunities_status_created
    ON merchant_opportunities (status, created_at DESC);
