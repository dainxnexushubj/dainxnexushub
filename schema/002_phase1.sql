-- Phase 1: expand missions for Ranger planning and add Defense audit events.
-- Safe to apply after 001_init.sql on the existing dainxranger database.

ALTER TABLE missions ADD COLUMN priority TEXT NOT NULL DEFAULT 'NORMAL';
ALTER TABLE missions ADD COLUMN plan_json TEXT;
ALTER TABLE missions ADD COLUMN bottlenecks_json TEXT;

CREATE TABLE IF NOT EXISTS defense_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    route TEXT,
    ip_hash_or_redacted TEXT,
    reason TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_missions_status ON missions(status);
CREATE INDEX IF NOT EXISTS idx_missions_updated ON missions(updated_at);
CREATE INDEX IF NOT EXISTS idx_defense_events_created ON defense_events(created_at);
