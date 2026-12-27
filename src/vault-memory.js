// D.A.I.N.X NEXUS
// MERCHANT BRAND VAULT MEMORY
// Version 4.0 — D1 persistence for brand folders, media, scripts, and notes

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

export function serializeVaultItem(row) {
  if (!row) {
    return null;
  }

  const tags = parseJson(row.tags_json, []);
  return {
    id: row.id,
    brand: row.brand,
    title: row.title,
    asset_type: row.asset_type,
    url: row.url || "",
    content: row.content || "",
    tags: Array.isArray(tags) ? tags : [],
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

export function summarizeVaultBrands(rows) {
  const counts = new Map();
  for (const row of rows) {
    const brand = String(row.brand || "").trim();
    if (!brand) {
      continue;
    }
    counts.set(brand, (counts.get(brand) || 0) + 1);
  }

  return [...counts.entries()]
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([brand, count]) => ({ brand, count }));
}

const VaultMemory = {
  async getById(db, id) {
    const row = await db.prepare("SELECT * FROM merchant_brand_vault WHERE id = ?").bind(id).first();
    return serializeVaultItem(row);
  },

  async listAll(db) {
    const result = await db.prepare(
      `SELECT * FROM merchant_brand_vault
       ORDER BY created_at DESC, id DESC`
    ).all();

    return (result?.results || []).map(serializeVaultItem);
  },

  async listItems(db, filters = {}) {
    const clauses = [];
    const params = [];

    if (filters.brand) {
      clauses.push("brand = ?");
      params.push(filters.brand);
    }
    if (filters.asset_type) {
      clauses.push("asset_type = ?");
      params.push(filters.asset_type);
    }

    const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
    const result = await db.prepare(
      `SELECT * FROM merchant_brand_vault
       ${where}
       ORDER BY created_at DESC, id DESC`
    )
      .bind(...params)
      .all();

    return (result?.results || []).map(serializeVaultItem);
  },

  async listBrands(db) {
    const result = await db.prepare(
      `SELECT brand, COUNT(*) AS count
       FROM merchant_brand_vault
       GROUP BY brand
       ORDER BY brand ASC`
    ).all();

    return (result?.results || []).map((row) => ({
      brand: row.brand,
      count: Number(row.count || 0)
    }));
  },

  async addItem(db, item) {
    const now = new Date().toISOString();
    const id = item.id || crypto.randomUUID();

    await db.prepare(
      `INSERT INTO merchant_brand_vault (
         id, brand, title, asset_type, url, content, tags_json, created_at, updated_at
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        id,
        item.brand,
        item.title,
        item.asset_type,
        item.url || null,
        item.content || null,
        JSON.stringify(item.tags || []),
        now,
        now
      )
      .run();

    return this.getById(db, id);
  },

  async updateItem(db, id, patch) {
    const current = await this.getById(db, id);
    if (!current) {
      return null;
    }

    const next = {
      ...current,
      ...patch,
      tags: patch.tags || current.tags
    };
    const now = new Date().toISOString();

    await db.prepare(
      `UPDATE merchant_brand_vault
       SET brand = ?, title = ?, asset_type = ?, url = ?, content = ?, tags_json = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(
        next.brand,
        next.title,
        next.asset_type,
        next.url || null,
        next.content || null,
        JSON.stringify(next.tags || []),
        now,
        id
      )
      .run();

    return this.getById(db, id);
  },

  async deleteItem(db, id) {
    const current = await this.getById(db, id);
    if (!current) {
      return null;
    }

    await db.prepare("DELETE FROM merchant_brand_vault WHERE id = ?").bind(id).run();
    return current;
  }
};

export default VaultMemory;
