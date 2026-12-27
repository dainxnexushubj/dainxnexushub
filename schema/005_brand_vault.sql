-- Phase 4: Merchant Brand Vault for logos, covers, promo ads, clips, captions, DM scripts, and brand notes.
-- Safe to apply after 001_init.sql, 002_phase1.sql, 003_phase2_merchant.sql, and 004_phase3_content_queue.sql.

CREATE TABLE IF NOT EXISTS merchant_brand_vault (
    id TEXT PRIMARY KEY,
    brand TEXT NOT NULL,
    title TEXT NOT NULL,
    asset_type TEXT NOT NULL CHECK (asset_type IN ('image', 'video', 'script', 'link', 'note')),
    url TEXT,
    content TEXT,
    tags_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_merchant_brand_vault_brand_created
    ON merchant_brand_vault (brand, created_at DESC);

INSERT OR IGNORE INTO merchant_brand_vault (
    id, brand, title, asset_type, url, content, tags_json, created_at, updated_at
) VALUES
(
    'vault-fotu-avatar',
    'Faces of the Unspoken',
    'Official Square Profile Picture',
    'image',
    'https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/faces-avatar-v3.jpg',
    NULL,
    '["avatar","profile","porcelain"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-fotu-fb-cover',
    'Faces of the Unspoken',
    'Facebook Page Cover Photo',
    'image',
    'https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/faces-of-the-unspoken-fb-cover.jpg',
    NULL,
    '["facebook","cover","banner"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-fotu-day1-morning',
    'Faces of the Unspoken',
    'Post 01 Morning Motion Clip',
    'video',
    'https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/post01-morning.mp4',
    NULL,
    '["reel","morning","day-1"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-fotu-brand-guide',
    'Faces of the Unspoken',
    'Brand Identity & Posting Rules',
    'note',
    NULL,
    'Matte obsidian background, cracked porcelain mask with distinct expression matching each quote. Cool silver rim lighting for Morning posts (6:11 AM CT); warm smoky amber rim lighting for Evening posts (6:11 PM CT). 6-second seamless looping MP4 clips. Preserve Melvin''s exact words verbatim.',
    '["rules","identity","schedule"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-dainx-promo-199',
    'D.A.I.N.X. Media',
    '$199/mo Founding Rate Promo Ad',
    'image',
    'https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/dainx-media-promo-ad-199.jpg',
    NULL,
    '["ad","promo","green-chrome"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-dainx-fb-cover',
    'D.A.I.N.X. Media',
    'Facebook Page Cover Photo',
    'image',
    'https://faces-of-the-unspoken-media.dainxnexushub.workers.dev/media/dainx-media-fb-cover.jpg',
    NULL,
    '["facebook","cover","green-chrome"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-dainx-ad-caption',
    'D.A.I.N.X. Media',
    'Promo Ad Copy-Paste Caption',
    'script',
    NULL,
    'Running a business or pushing your music takes all day—posting every day shouldn''t steal your time.

I built a hands-free daily content engine that creates branded visuals and short motion Reels and auto-posts them to Instagram, TikTok, and Facebook every single day.

- 30-60 branded posts a month
- Instagram, TikTok & Facebook covered
- Founding Client Rate: $199/mo for first 3 clients (Reg. $350/mo, no contracts)
- $150 setup fee waived

Comment or DM "SAMPLE" and I''ll mock up 3 free custom posts for your brand so you can see it live before spending a dime.',
    '["caption","promo","social"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-dainx-local-dm',
    'D.A.I.N.X. Media',
    'Local Business Outreach DM Script',
    'script',
    NULL,
    'Hey [Name] — I checked out [Business Name] and love the work you''re putting out. I run a hands-free daily posting system that builds branded visuals and short motion clips and auto-posts them to Instagram, TikTok, and Facebook every day so you stay in front of local customers without touching a scheduling app.

I''m taking on 3 founding local businesses this month at a locked-in $199/mo founding rate (regularly $350/mo, with the $150 setup fee waived) in exchange for a quick testimonial once you see it running. Want me to send over a free 3-post sample mocked up for [Business Name] so you can see how it looks?',
    '["dm","local-business","outreach"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
),
(
    'vault-dainx-artist-dm',
    'D.A.I.N.X. Media',
    'Indie Artist Outreach DM Script',
    'script',
    NULL,
    'Yo [Name] — been checking out your catalog and you''ve got real momentum. Most indie artists lose steam between drops because posting twice a day across IG, TikTok, and Facebook is a full-time job.

I built an automated daily posting engine that turns your lyrics, quotes, cover art, and promo clips into daily Reels and posts across all 3 platforms hands-free. Taking 3 founding artists this month at $199/mo (regularly $350/mo, setup fee waived) in exchange for a quick testimonial. Want me to mock up 3 branded clips for your next drop so you can see it live?',
    '["dm","indie-artist","outreach"]',
    '2026-01-01T00:00:00.000Z',
    '2026-01-01T00:00:00.000Z'
);
