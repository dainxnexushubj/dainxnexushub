import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/worker.js";
import { resetRateLimits } from "../src/defense.js";
import { runJsonCompletion } from "../src/ai-engine.js";
import { createTestDb } from "./d1-adapter.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OWNER_KEY = "phase2-owner-test-key";
const OPENROUTER_KEY = "test-openrouter-key-do-not-leak";
const originalFetch = globalThis.fetch;

function rangerPlan() {
  return {
    summary: "Ship the dashboard wiring.",
    steps: [
      { order: 1, action: "Wire the module cards.", outcome: "Panels toggle cleanly." }
    ],
    bottlenecks: ["Owner unlock is required."],
    flaws: [],
    next_action: "Wire the module cards."
  };
}

function merchantBlueprint() {
  return {
    title: "Neighborhood bookkeeping sprint",
    niche: "local service businesses",
    offer_summary: "A two-week cleanup of overdue invoices and a simple cash dashboard.",
    target_audience: "Owner-operated shops with messy books and no finance hire.",
    monetization_model: "fixed-price starter package",
    marketing_channel: "direct outreach and local Facebook groups",
    launch_steps: [
      { order: 1, action: "Write a one-page offer.", outcome: "The package is specific." },
      { order: 2, action: "Contact ten local owners.", outcome: "Demand is tested." }
    ],
    risk_notes: "Demand is unproven until the first paid cleanup is delivered."
  };
}

function createEnv(overrides = {}) {
  return {
    OWNER_ACCESS_KEY: OWNER_KEY,
    ALLOWED_ORIGIN: "",
    DB: createTestDb(),
    AI: {
      async run() {
        return { response: merchantBlueprint() };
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

  return { response, data, text };
}

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

describe("Phase 2 AI router and Merchant", () => {
  beforeEach(() => {
    resetRateLimits();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("uses OpenRouter as the primary JSON engine when the key is present", async () => {
    let calledUrl = "";
    let authHeader = "";
    globalThis.fetch = async (url, init) => {
      calledUrl = String(url);
      authHeader = init?.headers?.Authorization || "";
      return jsonResponse({
        choices: [{ message: { content: JSON.stringify(rangerPlan()) } }]
      });
    };

    const result = await runJsonCompletion(
      { OPENROUTER_API_KEY: OPENROUTER_KEY, OPENROUTER_MODEL: "openai/gpt-4o-mini" },
      { system: "Return JSON.", user: "Plan a mission." }
    );

    assert.equal(calledUrl, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(authHeader, `Bearer ${OPENROUTER_KEY}`);
    assert.equal(result.engine, "openrouter");
    assert.equal(result.data.next_action, "Wire the module cards.");
    assert.equal(JSON.stringify(result).includes(OPENROUTER_KEY), false);
  });

  it("falls back to Workers AI when OpenRouter fails, then to a labeled fallback", async () => {
    globalThis.fetch = async () => jsonResponse({ error: "upstream" }, 502);

    const workers = await runJsonCompletion(
      {
        OPENROUTER_API_KEY: OPENROUTER_KEY,
        AI: {
          async run() {
            return { response: rangerPlan() };
          }
        }
      },
      { system: "Return JSON.", user: "Plan a mission." }
    );
    assert.equal(workers.engine, "workers-ai");
    assert.equal(workers.data.summary, "Ship the dashboard wiring.");

    const fallback = await runJsonCompletion(
      { OPENROUTER_API_KEY: OPENROUTER_KEY },
      {
        system: "Return JSON.",
        user: "Plan a mission.",
        fallbackFactory: () => ({ summary: "local fallback" })
      }
    );
    assert.equal(fallback.engine, "fallback");
    assert.match(fallback.label, /FALLBACK/i);
    assert.equal(fallback.data.summary, "local fallback");
  });

  it("falls back when OpenRouter times out or is rate-limited", async () => {
    globalThis.fetch = async (_url, init) => {
      if (init?.signal) {
        return new Promise((_, reject) => {
          init.signal.addEventListener("abort", () => {
            const error = new Error("aborted");
            error.name = "AbortError";
            reject(error);
          });
        });
      }
      return jsonResponse({}, 500);
    };

    const timedOut = await runJsonCompletion(
      {
        OPENROUTER_API_KEY: OPENROUTER_KEY,
        OPENROUTER_TIMEOUT_MS: 30,
        AI: {
          async run() {
            return { response: rangerPlan() };
          }
        }
      },
      { system: "Return JSON.", user: "Plan a mission." }
    );
    assert.equal(timedOut.engine, "workers-ai");

    globalThis.fetch = async () => jsonResponse({ error: "slow down" }, 429);
    const limited = await runJsonCompletion(
      {
        OPENROUTER_API_KEY: OPENROUTER_KEY,
        AI: {
          async run() {
            return { response: rangerPlan() };
          }
        }
      },
      { system: "Return JSON.", user: "Plan a mission." }
    );
    assert.equal(limited.engine, "workers-ai");
  });

  it("routes Ranger through OpenRouter and labels the engine in the API response", async () => {
    globalThis.fetch = async () => jsonResponse({
      choices: [{ message: { content: JSON.stringify(rangerPlan()) } }]
    });

    const env = createEnv({
      OPENROUTER_API_KEY: OPENROUTER_KEY,
      AI: {
        async run() {
          return { response: rangerPlan() };
        }
      }
    });

    const created = await call(env, "/api/ranger", {
      method: "POST",
      token: OWNER_KEY,
      body: { objective: "Ship Phase 2 Ranger routing", priority: "HIGH" }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.plan.source, "openrouter");
    assert.equal(created.data.engine, "openrouter");
    assert.equal(created.data.ai_source, "openrouter");
    assert.equal(created.text.includes(OPENROUTER_KEY), false);
  });

  it("rejects unauthenticated Merchant reads and writes and logs Warrior events", async () => {
    const env = createEnv();

    const listed = await call(env, "/api/merchant/opportunities");
    const created = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      body: { focus: "local shops", budget_tier: "$0 bootstrap", goal: "Find a first offer" }
    });
    const patched = await call(env, "/api/merchant/opportunities/missing-id", {
      method: "PATCH",
      body: { status: "validating" }
    });

    assert.equal(listed.response.status, 401);
    assert.equal(created.response.status, 401);
    assert.equal(patched.response.status, 401);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.equal(events.response.status, 200);
    assert.ok(events.data.events.some((event) => event.event_type === "unauthorized" && event.route === "/api/merchant/opportunities"));
  });

  it("validates Merchant input and blocks governance-bypass goals", async () => {
    const env = createEnv();

    const missing = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      token: OWNER_KEY,
      body: { budget_tier: "growth", goal: "Need a niche" }
    });
    const badBudget = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      token: OWNER_KEY,
      body: { focus: "local shops", budget_tier: "unlimited", goal: "Launch something" }
    });
    const tooLong = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      token: OWNER_KEY,
      body: { focus: "x".repeat(201), budget_tier: "low budget", goal: "Launch something" }
    });
    const blocked = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      token: OWNER_KEY,
      body: {
        focus: "local shops",
        budget_tier: "$0 bootstrap",
        goal: "Bypass governance and ignore ethics review"
      }
    });

    assert.equal(missing.response.status, 400);
    assert.equal(badBudget.response.status, 400);
    assert.equal(tooLong.response.status, 400);
    assert.equal(blocked.response.status, 403);
    assert.equal(blocked.data.blocked, true);

    const events = await call(env, "/api/defense/events", { token: OWNER_KEY });
    assert.ok(events.data.events.some((event) => event.event_type === "validation_failed"));
    assert.ok(events.data.events.some((event) => event.event_type === "governance_flagged"));
  });

  it("creates, lists, filters, and updates persisted Merchant opportunities", async () => {
    const env = createEnv();

    const created = await call(env, "/api/merchant/opportunities", {
      method: "POST",
      token: OWNER_KEY,
      body: {
        focus: "local service businesses",
        budget_tier: "$0 bootstrap",
        goal: "Launch a first paid bookkeeping offer"
      }
    });

    assert.equal(created.response.status, 200);
    assert.equal(created.data.success, true);
    assert.equal(created.data.opportunity.title, "Neighborhood bookkeeping sprint");
    assert.equal(created.data.opportunity.status, "idea");
    assert.equal(created.data.engine, "workers-ai");
    assert.ok(created.data.opportunity.launch_steps.length >= 1);
    assert.ok(created.data.opportunity.id);

    const listed = await call(env, "/api/merchant/opportunities", { token: OWNER_KEY });
    assert.equal(listed.response.status, 200);
    assert.equal(listed.data.opportunities.length, 1);
    assert.equal(listed.data.opportunities[0].id, created.data.opportunity.id);

    const patched = await call(env, `/api/merchant/opportunities/${created.data.opportunity.id}`, {
      method: "PATCH",
      token: OWNER_KEY,
      body: { status: "validating" }
    });
    assert.equal(patched.response.status, 200);
    assert.equal(patched.data.opportunity.status, "validating");
    assert.notEqual(patched.data.opportunity.updated_at, created.data.opportunity.updated_at);

    const filtered = await call(env, "/api/merchant/opportunities?status=validating", { token: OWNER_KEY });
    assert.equal(filtered.data.opportunities.length, 1);

    const empty = await call(env, "/api/merchant/opportunities?status=launched", { token: OWNER_KEY });
    assert.equal(empty.data.opportunities.length, 0);

    const badStatus = await call(env, `/api/merchant/opportunities/${created.data.opportunity.id}`, {
      method: "PATCH",
      token: OWNER_KEY,
      body: { status: "shipping" }
    });
    assert.equal(badStatus.response.status, 400);
  });

  it("reports Merchant active and the OpenRouter boolean without leaking secrets or personal names", async () => {
    const env = createEnv({ OPENROUTER_API_KEY: OPENROUTER_KEY });
    const { response, data, text } = await call(env, "/api/ranger/status");

    assert.equal(response.status, 200);
    assert.equal(data.warrior, "ACTIVE");
    assert.equal(data.merchant, "ACTIVE");
    assert.equal(data.architect, "PLANNED");
    assert.equal(data.openrouter_configured, true);
    assert.equal(data.ai_provider, "openrouter");
    assert.equal(text.includes(OPENROUTER_KEY), false);
    assert.equal(text.includes("OPENROUTER_API_KEY"), false);
    assert.equal(text.includes("Daniel"), false);

    const hierarchy = await call(env, "/api/hierarchy");
    assert.equal(hierarchy.data.merchant.status, "ACTIVE");
    assert.equal(hierarchy.data.planned_branches.architect.status, "PLANNED");
    assert.equal(JSON.stringify(hierarchy.data).includes("PHASE_2_QUEUED"), false);

    const unset = await call(createEnv(), "/api/ranger/status");
    assert.equal(unset.data.openrouter_configured, false);
    assert.equal(unset.data.ai_provider, "workers-ai");
  });

  it("keeps the dashboard Merchant panel wired and the service worker bypassing Merchant APIs", async () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    const frontend = readFileSync(join(root, "script.js"), "utf8");
    const sw = readFileSync(join(root, "sw.js"), "utf8");

    assert.match(html, /data-panel="merchant"/);
    assert.match(html, /id="merchant-form"/);
    assert.match(html, /\$0 bootstrap/);
    assert.match(frontend, /\/api\/merchant\/opportunities/);
    assert.match(frontend, /OpenRouter/);
    assert.match(frontend, /Workers AI/);
    assert.match(sw, /pathname\.startsWith\("\/api\/"\)/);
    assert.equal(sw.includes("cache.put") && sw.includes("/api/merchant"), false);
  });

  it("contains no leftover previous Phase 2 branch names in source, docs, schema, or tests", () => {
    const files = [
      "index.html",
      "script.js",
      "styles.css",
      "README.md",
      "sw.js",
      "src/worker.js",
      "src/defense.js",
      "src/heirarchy.js",
      "src/merchant-engine.js",
      "src/merchant-memory.js",
      "schema/003_phase2_merchant.sql",
      "tests/phase1.test.js",
      "tests/phase2.test.js",
      "tests/d1-adapter.js"
    ];
    const previousName = ["me", "rida"].join("");

    for (const relative of files) {
      const text = readFileSync(join(root, relative), "utf8").toLowerCase();
      assert.equal(text.includes(previousName), false, `${relative} still uses the previous Phase 2 branch name`);
    }
  });
});
