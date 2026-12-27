// D.A.I.N.X NEXUS
// RANGER MEMORY CORE
// Version 1.1 — D1 persistence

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

export function serializeMission(row) {
  if (!row) {
    return null;
  }

  const status = row.status === "active" ? "in_progress" : row.status;

  return {
    id: row.id,
    goal: row.goal,
    objective: row.goal,
    priority: row.priority || "NORMAL",
    status,
    plan: parseJson(row.plan_json, { steps: [] }),
    bottlenecks: parseJson(row.bottlenecks_json, []),
    next_action: row.next_action || "",
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const RangerMemory = {
  schema_version: "1.1",

  identity: {
    owner: "SYSTEM OWNER",
    tagname: "SUPREME NEXUS COMMANDER",
    role: "SYSTEM OWNER",
    authority: "FINAL AUTHORITY"
  },

  system: {
    name: "D.A.I.N.X NEXUS",
    primary_branch: "RANGER",
    status: "ONLINE"
  },

  async ensureReady(db) {
    if (!db) {
      throw new Error("D1 binding DB is not configured.");
    }
  },

  async addMission(db, mission) {
    const now = new Date().toISOString();
    const result = await db.prepare(
      `INSERT INTO missions (goal, status, next_action, priority, plan_json, bottlenecks_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        mission.goal,
        mission.status || "planned",
        mission.next_action || "",
        mission.priority || "NORMAL",
        JSON.stringify(mission.plan || { steps: [] }),
        JSON.stringify(mission.bottlenecks || []),
        now,
        now
      )
      .run();

    const id = result?.meta?.last_row_id;
    return this.getMission(db, id);
  },

  async getMission(db, id) {
    const row = await db.prepare("SELECT * FROM missions WHERE id = ?").bind(id).first();
    return serializeMission(row);
  },

  async listMissions(db) {
    const result = await db.prepare(
      "SELECT * FROM missions ORDER BY datetime(updated_at) DESC, id DESC"
    ).all();

    return (result?.results || []).map(serializeMission);
  },

  async updateMission(db, id, patch) {
    const current = await this.getMission(db, id);
    if (!current) {
      return null;
    }

    const next = {
      status: patch.status || current.status,
      next_action: patch.next_action !== undefined ? patch.next_action : current.next_action
    };

    await db.prepare(
      `UPDATE missions
       SET status = ?, next_action = ?, updated_at = ?
       WHERE id = ?`
    )
      .bind(next.status, next.next_action, new Date().toISOString(), id)
      .run();

    return this.getMission(db, id);
  },

  async listDefenseEvents(db, limit = 50) {
    const result = await db.prepare(
      `SELECT id, event_type, route, ip_hash_or_redacted, reason, created_at
       FROM defense_events
       ORDER BY id DESC
       LIMIT ?`
    )
      .bind(limit)
      .all();

    return result?.results || [];
  },

  summarize(missions) {
    const counts = {
      total: missions.length,
      planned: 0,
      in_progress: 0,
      completed: 0,
      blocked: 0
    };

    for (const mission of missions) {
      if (counts[mission.status] !== undefined) {
        counts[mission.status] += 1;
      }
    }

    return counts;
  }
};

export default RangerMemory;
