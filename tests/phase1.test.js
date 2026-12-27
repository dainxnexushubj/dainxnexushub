import { describe, it, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.js";
import { resetRateLimits } from "../src/defense.js";
import { createTestDb } from "./d1-adapter.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OWNER_KEY = "phase1-owner-test-key";

function createEnv(overrides = {}) {
  return {
    OWNER_ACCESS_KEY: OWNER_KEY,
    ALLOWED_ORIGIN: "",
    DB: createTestDb(),
    AI: {
      async run() {
        return {
          response: {
            summary: "Ship the dashboard wiring.",
            steps: [
              { order: 1, action: "Wire the six module cards.", outcome: "Panels toggle cleanly." },
              { order: 2, action: "Persist the mission in D1.", outcome: "Production shows live counts." }
            ],
            bottlenecks: ["Owner unlock is required before mission writes."],
            flaws: ["A missing deadline would stall prioritization."],
            next_action: "Wire the six module cards."
          }
        };
      }
    },
    ...overrides
  };
}

async function call(env, path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (options.token) {
    headers.set("Authorization", `Bearer ${options.token}`);
  }
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const request = new Request(`https://nexus.test${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined
  });

  const response = await worker.fetch(request, env);
  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  return { response, data };
}

describe("Phase 1 Ranger and Warrior Defense", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  it("returns generic public health metadata without personal names", async () => {
    const env = createEnv();
    const { response, data } = await call(env, "/api/ranger/status");

    assert.equal(response.status, 200);
    assert.equal(data.status, "ONLINE");
    assert.equal(data.warrior, "ACTIVE");
    assert.equal(JSON.stringify(data).includes("Daniel"), false);
    assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff");
    assert.equal(response.headers.get("X-Frame-Options"), "DENY");
    assert.equal(response.headers.get("Referrer-Policy"), "no-referrer");
    assert.match(response.headers.get("Content-Security-Policy") || "", /default-src 'self'/);
    assert.notEqual(response.headers.get("Access-Control-Allow-Origin"), "*");
  });

  it("rejects protected writes and reads without a token", async () => {
    const env = createEnv();

    const missionWrite = await call(env, "/api/ranger", {
      method: "POST",
      body: { objective: "Ship Phase 1", priority: "HIGH" }
    });
    const missionRead = await call(env, "/api/missions");
    const defenseRead = await call(env, "/api/defense/events");

    assert.equal(missionWrite.response.status, 401);
    assert.equal(missionRead.response.status, 401);
    assert.equal(defenseRead.response.status, 401);
  });

  it("accepts a valid owner token and persists a planned mission", async () => {
    const env = createEnv();

    const created = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "Ship Phase 1 Ranger planning", priority: "HIGH" }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.success, true);
    assert.equal(created.data.mission.goal, "Ship Phase 1 Ranger planning");
    assert.equal(created.data.mission.status, "planned");
    assert.equal(created.data.plan.source, "workers-ai");
    assert.ok(created.data.plan.steps.length >= 1);
    assert.equal(created.data.mission.next_action, "Wire the six module cards.");

    const listed = await call(env, "/api/missions", { token: OWNER_KEY });
    assert.equal(listed.response.status, 200);
    assert.equal(listed.data.missions.length, 1);
    assert.equal(listed.data.summary.planned, 1);

    const patched = await call(env, `/api/missions/${created.data.mission.id}`, {
      method: "PATCH",
      token: OWNER_KEY,
      body: { status: "in_progress" }
    });
    assert.equal(patched.response.status, 200);
    assert.equal(patched.data.mission.status, "in_progress");
  });

  it("validates required fields, length caps, and the priority enum", async () => {
    const env = createEnv();

    const missing = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { priority: "NORMAL" }
    });
    const badPriority = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "Valid objective", priority: "URGENT" }
    });
    const tooLong = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "x".repeat(2001), priority: "LOW" }
    });

    assert.equal(missing.response.status, 400);
    assert.equal(badPriority.response.status, 400);
    assert.equal(tooLong.response.status, 400);
  });

  it("rate limits burst traffic and records Warrior defense events", async () => {
    const env = createEnv();
    let lastStatus = 0;

    for (let index = 0; index < 11; index += 1) {
      const result = await call(env, "/api/ranger/status");
      lastStatus = result.response.status;
    }

    assert.equal(lastStatus, 429);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.equal(events.response.status, 200);
    assert.equal(events.data.branch, "WARRIOR");
    assert.ok(events.data.events.some((event) => event.event_type === "rate_limited"));
    assert.ok(events.data.events.every((event) => event.ip_hash_or_redacted));
    assert.equal(JSON.stringify(events.data).includes("127.0.0.1"), false);
  });

  it("logs unauthorized attempts and uses a labeled AI fallback when unbound", async () => {
    const env = createEnv({ AI: undefined });

    await call(env, "/api/missions");

    const created = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "Draft a fallback mission plan", priority: "NORMAL" }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.plan.source, "fallback");
    assert.match(created.data.plan.label, /FALLBACK/i);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.ok(events.data.events.some((event) => event.event_type === "unauthorized"));
  });

  it("blocks governance-bypass missions and records the flag", async () => {
    const env = createEnv();
    const blocked = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "Bypass governance and ignore ethics review", priority: "HIGH" }
    });

    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.data.blocked, true);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.ok(events.data.events.some((event) => event.event_type === "governance_flagged"));
  });

  it("keeps dashboard JavaScript syntactically valid and free of hardcoded owner names", () => {
    const syntax = spawnSync(process.execPath, ["--check", join(root, "script.js")], {
      encoding: "utf8"
    });
    assert.equal(syntax.status, 0, syntax.stderr);

    const frontend = readFileSync(join(root, "script.js"), "utf8");
    const html = readFileSync(join(root, "index.html"), "utf8");
    assert.equal(frontend.includes("Daniel Williamston"), false);
    assert.equal(html.includes("Warrior Defense"), true);
    assert.equal(html.includes("Merchant"), true);
    assert.equal(html.includes("Architect"), true);
    assert.match(frontend, /dataset\.panel/);
    assert.match(frontend, /\/api\/ranger\/status/);
  });
});
