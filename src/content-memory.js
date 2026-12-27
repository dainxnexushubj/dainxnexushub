// D.A.I.N.X NEXUS
// MERCHANT CONTENT MEMORY
// Version 3.0 — D1 persistence for the Faces of the Unspoken queue

import { FACES_BRAND, FACES_OF_THE_UNSPOKEN_BANK } from "./data/faces-of-the-unspoken-bank.js";

function parseJson(value, fallback) {
  if (!value) {
    return fallback;
  }

  if (typeof value === "object") {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function clipSearch(value) {
  return String(value || "").trim().slice(0, 40);
}

export function serializeContent(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    brand: row.brand || FACES_BRAND,
    post_number: row.post_number == null ? null : Number(row.post_number),
    day_number: row.day_number == null ? null : Number(row.day_number),
    slot: row.slot,
    theme_style: row.theme_style || "silver",
    expression_tag: row.expression_tag || "stoic",
    pillar: row.pillar || "",
    quote_text: row.quote_text,
    caption: row.caption || "",
    hashtags: row.hashtags || "",
    source_type: row.source_type || "bank_original",
    platforms: parseJson(row.platforms_json, ["tiktok", "instagram"]),
    media_url: row.media_url || "",
    media_kind: row.media_kind || "quote_card",
    status: row.status || "queued",
    scheduled_for: row.scheduled_for || null,
    posted_at: row.posted_at || null,
    dispatch_note: row.dispatch_note || "",
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function summarizeContent(rows) {
  const summary = {
    total: rows.length,
    queued: 0,
    ready: 0,
    scheduled: 0,
    posted: 0,
    custom: 0
  };

  for (const row of rows) {
    if (row.status === "queued") summary.queued += 1;
    if (row.status === "ready") summary.ready += 1;
    if (row.status === "scheduled") summary.scheduled += 1;
    if (row.status === "posted") summary.posted += 1;
    if (row.source_type === "custom_upload") summary.custom += 1;
  }

  return summary;
}

async function runStatements(db, statements) {
  if (!statements.length) {
    return;
  }

  if (typeof db.batch === "function") {
    await db.batch(statements);
    return;
  }

  for (const statement of statements) {
    await statement.run();
  }
}

const ContentMemory = {
  async getById(db, id) {
    const row = await db.prepare("SELECT * FROM merchant_content_queue WHERE id = ?").bind(id).first();
    return serializeContent(row);
  },

  async findBankPost(db, postNumber, brand = FACES_BRAND) {
    const row = await db.prepare(
      `SELECT * FROM merchant_content_queue
       WHERE brand = ? AND source_type = 'bank_original' AND post_number = ?`
    )
      .bind(brand, postNumber)
      .first();
    return serializeContent(row);
  },

  async listBankPostNumbers(db, brand = FACES_BRAND) {
    const result = await db.prepare(
      `SELECT post_number FROM merchant_content_queue
       WHERE brand = ? AND source_type = 'bank_original' AND post_number IS NOT NULL`
    )
      .bind(brand)
      .all();

    return new Set((result?.results || []).map((row) => Number(row.post_number)));
  },

  insertStatement(db, post, now) {
    return db.prepare(
      `INSERT INTO merchant_content_queue (
         id, brand, post_number, day_number, slot, theme_style, expression_tag, pillar,
         quote_text, caption, hashtags, source_type, platforms_json, media_url, media_kind,
         status, scheduled_for, posted_at, dispatch_note, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      post.id,
      post.brand || FACES_BRAND,
      post.post_number ?? null,
      post.day_number ?? null,
      post.slot,
      post.theme_style || (post.slot === "evening" ? "amber" : "silver"),
      post.expression_tag || "stoic",
      post.pillar || "",
      post.quote_text,
      post.caption || "",
      post.hashtags || "",
      post.source_type || "custom_upload",
      JSON.stringify(post.platforms || ["tiktok", "instagram"]),
      post.media_url || "",
      post.media_kind || "quote_card",
      post.status || "queued",
      post.scheduled_for || null,
      post.posted_at || null,
      post.dispatch_note || "",
      now,
      now
    );
  },

  async addPost(db, post) {
    const now = new Date().toISOString();
    const id = post.id || crypto.randomUUID();
    await this.insertStatement(db, { ...post, id }, now).run();
    return this.getById(db, id);
  },

  async seedUnspokenBank(db, brand = FACES_BRAND) {
    const existing = await this.listBankPostNumbers(db, brand);
    const now = new Date().toISOString();
    const missing = FACES_OF_THE_UNSPOKEN_BANK.filter((post) => !existing.has(post.post_number));
    const statements = missing.map((post) => this.insertStatement(db, { ...post, brand }, now));

    await runStatements(db, statements);

    return {
      inserted: missing.length,
      skipped: FACES_OF_THE_UNSPOKEN_BANK.length - missing.length,
      total: FACES_OF_THE_UNSPOKEN_BANK.length
    };
  },

  async listAll(db, brand = FACES_BRAND) {
    const result = await db.prepare(
      `SELECT * FROM merchant_content_queue
       WHERE brand = ?
       ORDER BY
         CASE WHEN day_number IS NULL THEN 1 ELSE 0 END,
         day_number ASC,
         CASE slot WHEN 'morning' THEN 0 WHEN 'evening' THEN 1 ELSE 2 END,
         created_at ASC`
    )
      .bind(brand)
      .all();

    return (result?.results || []).map(serializeContent);
  },

  async listPosts(db, filters = {}) {
    const brand = filters.brand || FACES_BRAND;
    const clauses = ["brand = ?"];
    const params = [brand];

    if (filters.status) {
      clauses.push("status = ?");
      params.push(filters.status);
    }
    if (filters.slot) {
      clauses.push("slot = ?");
      params.push(filters.slot);
    }
    if (filters.source_type) {
      clauses.push("source_type = ?");
      params.push(filters.source_type);
    }
    if (filters.search) {
      const needle = `%${clipSearch(filters.search)}%`;
      clauses.push("(quote_text LIKE ? OR caption LIKE ? OR hashtags LIKE ? OR pillar LIKE ?)");
      params.push(needle, needle, needle, needle);
    }

    const result = await db.prepare(
      `SELECT * FROM merchant_content_queue
       WHERE ${clauses.join(" AND ")}
       ORDER BY
         CASE WHEN day_number IS NULL THEN 1 ELSE 0 END,
         day_number ASC,
         CASE slot WHEN 'morning' THEN 0 WHEN 'evening' THEN 1 ELSE 2 END,
         created_at ASC`
    )
      .bind(...params)
      .all();

    return (result?.results || []).map(serializeContent);
  },

  async updatePost(db, id, patch) {
    const current = await this.getById(db, id);
    if (!current) {
      return null;
    }

    const next = {
      ...current,
      ...patch,
      platforms: patch.platforms || current.platforms
    };
    const now = new Date().toISOString();
    let postedAt = current.posted_at;

    if (patch.status === "posted") {
      postedAt = current.posted_at || now;
    }
    if (patch.posted_at !== undefined) {
      postedAt = patch.posted_at;
    }

    await db.prepare(
      `UPDATE merchant_content_queue
       SET slot = ?, theme_style = ?, expression_tag = ?, caption = ?, hashtags = ?,
           platforms_json = ?, media_url = ?, media_kind = ?, status = ?, scheduled_for = ?,
           posted_at = ?, dispatch_note = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(
        next.slot,
        next.theme_style,
        next.expression_tag,
        next.caption,
        next.hashtags,
        JSON.stringify(next.platforms || ["tiktok", "instagram"]),
        next.media_url || "",
        next.media_kind || current.media_kind,
        next.status,
        next.scheduled_for || null,
        postedAt,
        next.dispatch_note || "",
        now,
        id
      )
      .run();

    return this.getById(db, id);
  },

  async deletePost(db, id) {
    const current = await this.getById(db, id);
    if (!current) {
      return null;
    }

    await db.prepare("DELETE FROM merchant_content_queue WHERE id = ?").bind(id).run();
    return current;
  },

  async listDueScheduled(db, nowIso) {
    const result = await db.prepare(
      `SELECT * FROM merchant_content_queue
       WHERE status = 'scheduled' AND scheduled_for IS NOT NULL AND scheduled_for <= ?
       ORDER BY scheduled_for ASC, created_at ASC`
    )
      .bind(nowIso)
      .all();

    return (result?.results || []).map(serializeContent);
  },

  async nextQueuedSlotPost(db, slot, brand = FACES_BRAND) {
    const row = await db.prepare(
      `SELECT * FROM merchant_content_queue
       WHERE brand = ? AND status = 'queued' AND slot = ? AND source_type = 'bank_original'
       ORDER BY day_number ASC, post_number ASC
       LIMIT 1`
    )
      .bind(brand, slot)
      .first();

    return serializeContent(row);
  }
};

export default ContentMemory;
