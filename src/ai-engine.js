// D.A.I.N.X NEXUS
// SHARED AI ROUTER
// Version 2.0 — OpenRouter primary, Workers AI fallback, labeled local fallback

export const DEFAULT_OPENROUTER_MODEL = "openai/gpt-4o-mini";
export const WORKERS_AI_MODEL = "@cf/meta/llama-3.1-8b-instruct";
export const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
export const OPENROUTER_TIMEOUT_MS = 15_000;

const SECRET_PATTERN = /(sk-[a-z0-9_-]{8,}|bearer\s+[a-z0-9._\-]+|api[_-]?key\s*[:=]\s*\S+)/gi;

export function resolveOpenRouterModel(env) {
  const configured = String(env?.OPENROUTER_MODEL || "").trim();
  return configured || DEFAULT_OPENROUTER_MODEL;
}

export function hasOpenRouterKey(env) {
  return Boolean(String(env?.OPENROUTER_API_KEY || "").trim());
}

export function resolveOpenRouterTimeout(env, override) {
  if (Number(override) > 0) {
    return Number(override);
  }
  const configured = Number(env?.OPENROUTER_TIMEOUT_MS);
  if (Number.isFinite(configured) && configured > 0) {
    return configured;
  }
  return OPENROUTER_TIMEOUT_MS;
}

export function preferredAiProvider(env) {
  if (hasOpenRouterKey(env)) {
    return "openrouter";
  }
  if (env?.AI && typeof env.AI.run === "function") {
    return "workers-ai";
  }
  return "fallback";
}

export function sanitizeEngineText(value) {
  return String(value ?? "")
    .replace(SECRET_PATTERN, "[redacted]")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 240);
}

export function parseJsonSafely(payload) {
  if (payload == null) {
    return null;
  }

  if (typeof payload === "object") {
    if (Array.isArray(payload)) {
      return null;
    }
    if (payload.choices?.[0]?.message?.content) {
      return parseJsonSafely(payload.choices[0].message.content);
    }
    if (payload.response !== undefined && payload.response !== payload) {
      const nested = parseJsonSafely(payload.response);
      if (nested) {
        return nested;
      }
    }
    return payload;
  }

  if (typeof payload !== "string") {
    return null;
  }

  const trimmed = payload.trim();
  if (!trimmed) {
    return null;
  }

  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  try {
    const parsed = JSON.parse(unfenced);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    const match = unfenced.match(/\{[\s\S]*\}/);
    if (!match) {
      return null;
    }
    try {
      const parsed = JSON.parse(match[0]);
      return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }
}

function engineResult(engine, data, label) {
  return {
    engine,
    source: engine,
    data,
    label
  };
}

async function readResponseJson(response) {
  const text = await response.text();
  if (!text.trim()) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return parseJsonSafely(text);
  }
}

async function callOpenRouter(env, messages, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${String(env.OPENROUTER_API_KEY).trim()}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://dainxnexushub.workers.dev",
        "X-Title": "D.A.I.N.X. Nexus"
      },
      body: JSON.stringify({
        model: resolveOpenRouterModel(env),
        messages,
        temperature: 0.3,
        response_format: { type: "json_object" }
      }),
      signal: controller.signal
    });

    if (response.status === 429) {
      return { ok: false, reason: "OpenRouter rate-limited the request." };
    }

    if (!response.ok) {
      return { ok: false, reason: `OpenRouter returned HTTP ${response.status}.` };
    }

    const payload = await readResponseJson(response);
    const parsed = parseJsonSafely(payload);
    if (!parsed) {
      return { ok: false, reason: "OpenRouter returned an unstructured response." };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    const aborted = error?.name === "AbortError" || controller.signal.aborted;
    return {
      ok: false,
      reason: aborted
        ? "OpenRouter request timed out."
        : `OpenRouter request failed: ${sanitizeEngineText(error?.message || "unknown error")}`
    };
  } finally {
    clearTimeout(timer);
  }
}

async function callWorkersAI(env, messages, schema) {
  if (!env?.AI || typeof env.AI.run !== "function") {
    return { ok: false, reason: "Workers AI binding is not available in this environment." };
  }

  try {
    const request = { messages };
    if (schema) {
      request.response_format = {
        type: "json_schema",
        json_schema: schema
      };
    }

    const result = await env.AI.run(WORKERS_AI_MODEL, request);
    const parsed = parseJsonSafely(result);
    if (!parsed) {
      return { ok: false, reason: "Workers AI returned an unstructured response." };
    }

    return { ok: true, data: parsed };
  } catch (error) {
    return {
      ok: false,
      reason: `Workers AI request failed: ${sanitizeEngineText(error?.message || "unknown error")}`
    };
  }
}

export async function runJsonCompletion(env, options = {}) {
  const messages = [
    { role: "system", content: String(options.system || "Return only JSON.") },
    { role: "user", content: String(options.user || "") }
  ];
  const timeoutMs = resolveOpenRouterTimeout(env, options.timeoutMs);
  const reasons = [];

  if (hasOpenRouterKey(env)) {
    const openrouter = await callOpenRouter(env, messages, timeoutMs);
    if (openrouter.ok) {
      return engineResult(
        "openrouter",
        openrouter.data,
        `OpenRouter plan via ${resolveOpenRouterModel(env)}`
      );
    }
    reasons.push(openrouter.reason);
  } else {
    reasons.push("OpenRouter is not configured.");
  }

  const workersAi = await callWorkersAI(env, messages, options.schema);
  if (workersAi.ok) {
    return engineResult(
      "workers-ai",
      workersAi.data,
      `Workers AI plan via ${WORKERS_AI_MODEL}`
    );
  }
  reasons.push(workersAi.reason);

  const fallbackData = typeof options.fallbackFactory === "function"
    ? options.fallbackFactory(reasons)
    : { fallback: true, reasons };

  return engineResult(
    "fallback",
    fallbackData && typeof fallbackData === "object" ? fallbackData : { fallback: true },
    `LOCAL FALLBACK — ${sanitizeEngineText(reasons.filter(Boolean).join(" "))}`
  );
}
