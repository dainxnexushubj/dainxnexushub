// D.A.I.N.X NEXUS
// WARRIOR DEFENSE LAYER
// Version 1.0 — Phase 1

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 30;
const BURST_WINDOW_MS = 10_000;
const BURST_MAX = 10;
const MAX_BODY_BYTES = 16_384;

const rateBuckets = new Map();

export const PRIORITIES = ["LOW", "NORMAL", "HIGH", "CRITICAL"];
export const MISSION_STATUSES = ["planned", "in_progress", "completed", "blocked", "active"];
export const MERCHANT_STATUSES = ["idea", "validating", "building", "launched", "archived"];
export const MERCHANT_BUDGET_TIERS = ["$0 bootstrap", "low budget", "growth"];
export const MAX_OBJECTIVE_LENGTH = 2000;
export const MAX_NEXT_ACTION_LENGTH = 500;
export const MAX_MERCHANT_FOCUS_LENGTH = 200;
export const MAX_MERCHANT_GOAL_LENGTH = 2000;

export function resetRateLimits() {
  rateBuckets.clear();
}

export function getClientIp(request) {
  return (
    request.headers.get("CF-Connecting-IP") ||
    request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

export async function hashIp(ip, secret) {
  const encoder = new TextEncoder();
  const keyMaterial = secret || "dainx-defense-ip";
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(keyMaterial),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(ip || "unknown"));
  return [...new Uint8Array(signature)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("")
    .slice(0, 32);
}

function timingSafeEqualBytes(leftBuffer, rightBuffer) {
  const left = new Uint8Array(leftBuffer);
  const right = new Uint8Array(rightBuffer);
  const length = Math.max(left.length, right.length);
  let diff = left.length === right.length ? 0 : 1;

  for (let index = 0; index < length; index += 1) {
    diff |= (left[index] || 0) ^ (right[index] || 0);
  }

  return diff === 0;
}

export async function timingSafeEqualText(provided, expected) {
  const encoder = new TextEncoder();
  const [providedHash, expectedHash] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(String(provided ?? ""))),
    crypto.subtle.digest("SHA-256", encoder.encode(String(expected ?? "")))
  ]);

  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(providedHash, expectedHash);
  }

  return timingSafeEqualBytes(providedHash, expectedHash);
}

export function extractOwnerCredential(request) {
  const header = request.headers.get("Authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }

  const passcode = request.headers.get("X-Owner-Passcode");
  if (passcode) {
    return passcode.trim();
  }

  return "";
}

export async function authenticateOwner(request, env) {
  const expected = env?.OWNER_ACCESS_KEY;
  if (!expected) {
    return { ok: false, reason: "Owner access is not configured." };
  }

  const provided = extractOwnerCredential(request);
  if (!provided) {
    return { ok: false, reason: "Owner authentication required." };
  }

  const matches = await timingSafeEqualText(provided, expected);
  if (!matches) {
    return { ok: false, reason: "Owner authentication failed." };
  }

  return { ok: true, actor: "OWNER" };
}

export function checkRateLimit(ip, route) {
  const now = Date.now();
  const key = `${ip}|${route}`;
  const bucket = rateBuckets.get(key) || { hits: [] };
  bucket.hits = bucket.hits.filter((stamp) => now - stamp < RATE_WINDOW_MS);
  const burstHits = bucket.hits.filter((stamp) => now - stamp < BURST_WINDOW_MS);

  if (burstHits.length >= BURST_MAX || bucket.hits.length >= RATE_MAX) {
    rateBuckets.set(key, bucket);
    return {
      ok: false,
      reason: burstHits.length >= BURST_MAX
        ? "Burst rate limit exceeded."
        : "Sliding window rate limit exceeded."
    };
  }

  bucket.hits.push(now);
  rateBuckets.set(key, bucket);
  return { ok: true };
}

export function resolveAllowedOrigin(request, env) {
  const requestOrigin = new URL(request.url).origin;
  const configured = String(env?.ALLOWED_ORIGIN || "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  const incoming = request.headers.get("Origin");
  if (!incoming) {
    return configured[0] || requestOrigin;
  }

  if (incoming === requestOrigin) {
    return incoming;
  }

  if (configured.includes(incoming)) {
    return incoming;
  }

  return null;
}

export function corsHeaders(request, env) {
  const allowed = resolveAllowedOrigin(request, env);
  const headers = {
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Owner-Passcode, Accept",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin"
  };

  if (allowed) {
    headers["Access-Control-Allow-Origin"] = allowed;
  }

  return headers;
}

export function securityHeaders() {
  return {
    "Content-Security-Policy":
      "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cross-Origin-Opener-Policy": "same-origin"
  };
}

export function applyHeaders(response, request, env) {
  const headers = new Headers(response.headers);
  const extras = {
    ...securityHeaders(),
    ...corsHeaders(request, env)
  };

  for (const [key, value] of Object.entries(extras)) {
    headers.set(key, value);
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

export function jsonResponse(data, status, request, env) {
  return applyHeaders(
    new Response(JSON.stringify(data), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" }
    }),
    request,
    env
  );
}

export async function readJsonBody(request) {
  const length = Number(request.headers.get("Content-Length") || "0");
  if (length > MAX_BODY_BYTES) {
    return { ok: false, error: "Request body exceeds the allowed size." };
  }

  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, error: "Request body exceeds the allowed size." };
  }

  if (!text.trim()) {
    return { ok: false, error: "JSON body is required." };
  }

  try {
    return { ok: true, body: JSON.parse(text) };
  } catch {
    return { ok: false, error: "Request body must be valid JSON." };
  }
}

export function validateMissionInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Mission payload must be a JSON object." };
  }

  const objective = typeof body.objective === "string"
    ? body.objective.trim()
    : typeof body.goal === "string"
      ? body.goal.trim()
      : "";

  if (!objective) {
    return { ok: false, error: "Mission objective is required." };
  }

  if (objective.length > MAX_OBJECTIVE_LENGTH) {
    return { ok: false, error: `Mission objective must be ${MAX_OBJECTIVE_LENGTH} characters or fewer.` };
  }

  const priority = String(body.priority || "NORMAL").trim().toUpperCase();
  if (!PRIORITIES.includes(priority)) {
    return { ok: false, error: "Priority must be one of LOW, NORMAL, HIGH, CRITICAL." };
  }

  return {
    ok: true,
    value: {
      objective,
      priority,
      unauthorized: body.unauthorized === true,
      bypass_governance: body.bypass_governance === true
    }
  };
}

export function validateMissionPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  const patch = {};

  if (body.status !== undefined) {
    const status = String(body.status).trim().toLowerCase();
    if (!MISSION_STATUSES.includes(status)) {
      return { ok: false, error: "Status must be one of planned, in_progress, completed, blocked." };
    }
    patch.status = status === "active" ? "in_progress" : status;
  }

  if (body.next_action !== undefined) {
    if (typeof body.next_action !== "string") {
      return { ok: false, error: "next_action must be a string." };
    }
    const nextAction = body.next_action.trim();
    if (nextAction.length > MAX_NEXT_ACTION_LENGTH) {
      return { ok: false, error: `next_action must be ${MAX_NEXT_ACTION_LENGTH} characters or fewer.` };
    }
    patch.next_action = nextAction;
  }

  if (!Object.keys(patch).length) {
    return { ok: false, error: "Provide status and/or next_action to update a mission." };
  }

  return { ok: true, value: patch };
}

function normalizeBudgetTier(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (raw === "$0 bootstrap" || raw === "bootstrap" || raw === "$0") {
    return "$0 bootstrap";
  }
  if (raw === "low budget" || raw === "low") {
    return "low budget";
  }
  if (raw === "growth") {
    return "growth";
  }
  return "";
}

export function validateMerchantInput(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Opportunity payload must be a JSON object." };
  }

  const focus = typeof body.focus === "string" ? body.focus.trim() : "";
  const goal = typeof body.goal === "string" ? body.goal.trim() : "";
  const budgetTier = normalizeBudgetTier(body.budget_tier);

  if (!focus) {
    return { ok: false, error: "Focus or niche is required." };
  }
  if (focus.length > MAX_MERCHANT_FOCUS_LENGTH) {
    return { ok: false, error: `Focus must be ${MAX_MERCHANT_FOCUS_LENGTH} characters or fewer.` };
  }
  if (!goal) {
    return { ok: false, error: "Goal is required." };
  }
  if (goal.length > MAX_MERCHANT_GOAL_LENGTH) {
    return { ok: false, error: `Goal must be ${MAX_MERCHANT_GOAL_LENGTH} characters or fewer.` };
  }
  if (!budgetTier) {
    return { ok: false, error: "Budget tier must be one of $0 bootstrap, low budget, growth." };
  }

  return {
    ok: true,
    value: {
      focus,
      goal,
      budget_tier: budgetTier,
      unauthorized: body.unauthorized === true,
      bypass_governance: body.bypass_governance === true
    }
  };
}

export function validateMerchantPatch(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Update payload must be a JSON object." };
  }

  if (body.status === undefined) {
    return { ok: false, error: "Provide status to update an opportunity." };
  }

  const status = String(body.status).trim().toLowerCase();
  if (!MERCHANT_STATUSES.includes(status)) {
    return { ok: false, error: "Status must be one of idea, validating, building, launched, archived." };
  }

  return { ok: true, value: { status } };
}

export function validateMerchantStatusFilter(value) {
  if (value == null || value === "") {
    return { ok: true, value: "" };
  }

  const status = String(value).trim().toLowerCase();
  if (!MERCHANT_STATUSES.includes(status)) {
    return { ok: false, error: "Status filter must be one of idea, validating, building, launched, archived." };
  }

  return { ok: true, value: status };
}

export async function logDefenseEvent(env, event) {
  if (!env?.DB) {
    return null;
  }

  const ipHash = event.ip_hash_or_redacted || await hashIp(event.ip || "unknown", env.OWNER_ACCESS_KEY);

  await env.DB.prepare(
    `INSERT INTO defense_events (event_type, route, ip_hash_or_redacted, reason, created_at)
     VALUES (?, ?, ?, ?, ?)`
  )
    .bind(
      event.event_type,
      event.route || "",
      ipHash,
      event.reason || "",
      new Date().toISOString()
    )
    .run();

  return ipHash;
}
