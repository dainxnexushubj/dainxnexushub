// D.A.I.N.X NEXUS
// MERCHANT MEMORY
// Version 2.0 — D1 persistence for opportunities and launch plans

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

export function serializeOpportunity(row) {
  if (!row) {
    return null;
  }

  return {
    id: row.id,
    title: row.title,
    niche: row.niche,
    offer_summary: row.offer_summary,
    target_audience: row.target_audience,
    monetization_model: row.monetization_model,
    marketing_channel: row.marketing_channel,
    launch_steps: parseJson(row.launch_steps_json, []),
    risk_notes: row.risk_notes || "",
    status: row.status || "idea",
    engine: row.engine || "fallback",
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const MerchantMemory = {
  async addOpportunity(db, opportunity) {
    const now = new Date().toISOString();
    const id = opportunity.id || crypto.randomUUID();

    await db.prepare(
      `INSERT INTO merchant_opportunities (
         id, title, niche, offer_summary, target_audience, monetization_model,
         marketing_channel, launch_steps_json, risk_notes, status, engine, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        opportunity.title,
        opportunity.niche,
        opportunity.offer_summary,
        opportunity.target_audience,
        opportunity.monetization_model,
        opportunity.marketing_channel,
        JSON.stringify(opportunity.launch_steps || []),
        opportunity.risk_notes || "",
        opportunity.status || "idea",
        opportunity.engine || "fallback",
        now,
        now
      )
      .run();

    return this.getOpportunity(db, id);
  },

  async getOpportunity(db, id) {
    const row = await db.prepare("SELECT * FROM merchant_opportunities WHERE id = ?").bind(id).first();
    return serializeOpportunity(row);
  },

  async listOpportunities(db, status) {
    if (status) {
      const result = await db.prepare(
        `SELECT * FROM merchant_opportunities
         WHERE status = ?
         ORDER BY created_at DESC, id DESC`
      )
        .bind(status)
        .all();
      return (result?.results || []).map(serializeOpportunity);
    }

    const result = await db.prepare(
      `SELECT * FROM merchant_opportunities
       ORDER BY created_at DESC, id DESC`
    ).all();

    return (result?.results || []).map(serializeOpportunity);
  },

  async updateOpportunityStatus(db, id, status) {
    const current = await this.getOpportunity(db, id);
    if (!current) {
      return null;
    }

    const updatedAt = new Date().toISOString();
    await db.prepare(
      `UPDATE merchant_opportunities
       SET status = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(status, updatedAt, id)
      .run();

    return this.getOpportunity(db, id);
  }
};

export default MerchantMemory;
