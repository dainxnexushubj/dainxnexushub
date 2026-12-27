// D.A.I.N.X NEXUS
// RANGER + WARRIOR WORKER
// Version 3.0 — Phase 2 Ranger AI router and live Merchant

import RangerMissionEngine from "./mission-engine.js";
import RangerMemory from "./memory.js";
import RangerHierarchy from "./heirarchy.js";
import MerchantEngine from "./merchant-engine.js";
import MerchantMemory from "./merchant-memory.js";
import { hasOpenRouterKey, preferredAiProvider } from "./ai-engine.js";
import {
  applyHeaders,
  authenticateOwner,
  checkRateLimit,
  getClientIp,
  jsonResponse,
  logDefenseEvent,
  readJsonBody,
  validateMerchantInput,
  validateMerchantPatch,
  validateMerchantStatusFilter,
  validateMissionInput,
  validateMissionPatch
} from "./defense.js";

const PROTECTED_ROUTES = [
  { method: "POST", pattern: /^\/api\/ranger$/ },
  { method: "GET", pattern: /^\/api\/missions$/ },
  { method: "PATCH", pattern: /^\/api\/missions\/\d+$/ },
  { method: "GET", pattern: /^\/api\/defense\/events$/ },
  { method: "POST", pattern: /^\/api\/auth\/unlock$/ },
  { method: "GET", pattern: /^\/api\/merchant\/opportunities$/ },
  { method: "POST", pattern: /^\/api\/merchant\/opportunities$/ },
  { method: "PATCH", pattern: /^\/api\/merchant\/opportunities\/[^/]+$/ }
];

function isApiRoute(pathname) {
  return pathname.startsWith("/api/");
}

const PWA_CONTENT_TYPES = {
  "/manifest.webmanifest": "application/manifest+json; charset=utf-8",
  "/sw.js": "text/javascript; charset=utf-8",
  "/favicon.svg": "image/svg+xml",
  "/icons/favicon.svg": "image/svg+xml"
};

function pwaContentType(pathname) {
  if (PWA_CONTENT_TYPES[pathname]) {
    return PWA_CONTENT_TYPES[pathname];
  }
  if (pathname.startsWith("/icons/") && pathname.endsWith(".png")) {
    return "image/png";
  }
  if (pathname.startsWith("/icons/") && pathname.endsWith(".svg")) {
    return "image/svg+xml";
  }
  return null;
}

async function serveAsset(request, env) {
  const assetResponse = await env.ASSETS.fetch(request);
  const url = new URL(request.url);
  const headers = new Headers(assetResponse.headers);
  const contentType = pwaContentType(url.pathname);

  if (contentType && assetResponse.ok) {
    headers.set("Content-Type", contentType);
  }

  if (assetResponse.ok && (url.pathname === "/sw.js" || url.pathname === "/manifest.webmanifest")) {
    headers.set("Cache-Control", "no-cache");
  }

  if (assetResponse.ok && url.pathname === "/sw.js") {
    headers.set("Service-Worker-Allowed", "/");
  }

  return applyHeaders(
    new Response(assetResponse.body, {
      status: assetResponse.status,
      statusText: assetResponse.statusText,
      headers
    }),
    request,
    env
  );
}

function isProtected(method, pathname) {
  return PROTECTED_ROUTES.some((route) => route.method === method && route.pattern.test(pathname));
}

function publicStatus(env) {
  return {
    system: "D.A.I.N.X NEXUS",
    branch: "RANGER",
    status: "ONLINE",
    engine: env?.DB ? "READY" : "DEGRADED",
    ai: env?.AI ? "BOUND" : "FALLBACK",
    ai_provider: preferredAiProvider(env),
    openrouter_configured: hasOpenRouterKey(env),
    warrior: "ACTIVE",
    merchant: "ACTIVE",
    architect: "PLANNED",
    timestamp: new Date().toISOString()
  };
}

async function reject(request, env, status, eventType, reason, extra = {}) {
  const ip = getClientIp(request);
  const url = new URL(request.url);

  try {
    await logDefenseEvent(env, {
      event_type: eventType,
      route: url.pathname,
      ip,
      reason
    });
  } catch (error) {
    console.error(JSON.stringify({ message: "defense log failed", error: error.message }));
  }

  return jsonResponse(
    {
      success: false,
      error: reason,
      ...extra
    },
    status,
    request,
    env
  );
}

async function requireOwner(request, env) {
  const auth = await authenticateOwner(request, env);
  if (!auth.ok) {
    return {
      ok: false,
      response: await reject(request, env, 401, "unauthorized", auth.reason)
    };
  }
  return { ok: true, actor: auth.actor };
}

async function handleApi(request, env) {
  const url = new URL(request.url);
  const ip = getClientIp(request);

  if (request.method === "OPTIONS") {
    return applyHeaders(new Response(null, { status: 204 }), request, env);
  }

  const rate = checkRateLimit(ip, url.pathname);
  if (!rate.ok) {
    return reject(request, env, 429, "rate_limited", rate.reason);
  }

  if (url.pathname === "/api/ranger/status" && request.method === "GET") {
    return jsonResponse(publicStatus(env), 200, request, env);
  }

  if (url.pathname === "/api/auth/unlock" && request.method === "POST") {
    const owner = await requireOwner(request, env);
    if (!owner.ok) {
      return owner.response;
    }
    return jsonResponse({ success: true, unlocked: true, actor: "OWNER" }, 200, request, env);
  }

  if (isProtected(request.method, url.pathname)) {
    const owner = await requireOwner(request, env);
    if (!owner.ok) {
      return owner.response;
    }
  }

  if (url.pathname === "/api/ranger" && request.method === "POST") {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return reject(request, env, 400, "validation_failed", parsed.error);
    }

    const input = validateMissionInput(parsed.body);
    if (!input.ok) {
      return reject(request, env, 400, "validation_failed", input.error);
    }

    if (!env.DB) {
      return jsonResponse(
        { success: false, error: "Mission storage is not configured." },
        503,
        request,
        env
      );
    }

    try {
      const result = await RangerMissionEngine.run(
        env,
        input.value.objective,
        input.value.priority,
        "OWNER"
      );

      if (!result.success) {
        await logDefenseEvent(env, {
          event_type: "governance_flagged",
          route: url.pathname,
          ip,
          reason: Array.isArray(result.governance?.reason)
            ? result.governance.reason.join(" ")
            : result.governance?.reason || "Mission blocked by governance."
        });

        return jsonResponse(
          {
            success: false,
            blocked: true,
            error: "Mission blocked by Ethics & Integrity governance.",
            governance: result.governance
          },
          403,
          request,
          env
        );
      }

      return jsonResponse(
        {
          success: true,
          actor: "RANGER",
          mission: result.mission,
          plan: result.plan,
          governance: result.governance,
          branch: result.branch,
          ai_source: result.ai_source,
          engine: result.ai_source,
          memory_updated: true
        },
        200,
        request,
        env
      );
    } catch (error) {
      console.error(JSON.stringify({ message: "ranger execution error", error: error.message }));
      return jsonResponse(
        { success: false, error: "Ranger execution error." },
        500,
        request,
        env
      );
    }
  }

  if (url.pathname === "/api/missions" && request.method === "GET") {
    if (!env.DB) {
      return jsonResponse({ success: false, error: "Mission storage is not configured." }, 503, request, env);
    }

    const missions = await RangerMemory.listMissions(env.DB);
    return jsonResponse(
      {
        success: true,
        missions,
        summary: RangerMemory.summarize(missions)
      },
      200,
      request,
      env
    );
  }

  const missionMatch = url.pathname.match(/^\/api\/missions\/(\d+)$/);
  if (missionMatch && request.method === "PATCH") {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return reject(request, env, 400, "validation_failed", parsed.error);
    }

    const patch = validateMissionPatch(parsed.body);
    if (!patch.ok) {
      return reject(request, env, 400, "validation_failed", patch.error);
    }

    if (!env.DB) {
      return jsonResponse({ success: false, error: "Mission storage is not configured." }, 503, request, env);
    }

    const updated = await RangerMemory.updateMission(env.DB, Number(missionMatch[1]), patch.value);
    if (!updated) {
      return jsonResponse({ success: false, error: "Mission not found." }, 404, request, env);
    }

    return jsonResponse({ success: true, mission: updated }, 200, request, env);
  }

  if (url.pathname === "/api/defense/events" && request.method === "GET") {
    if (!env.DB) {
      return jsonResponse({ success: false, error: "Warrior audit storage is not configured." }, 503, request, env);
    }

    const events = await RangerMemory.listDefenseEvents(env.DB, 50);
    return jsonResponse(
      {
        success: true,
        branch: "WARRIOR",
        events
      },
      200,
      request,
      env
    );
  }

  if (url.pathname === "/api/merchant/opportunities" && request.method === "GET") {
    if (!env.DB) {
      return jsonResponse({ success: false, error: "Opportunity storage is not configured." }, 503, request, env);
    }

    const filter = validateMerchantStatusFilter(url.searchParams.get("status"));
    if (!filter.ok) {
      return reject(request, env, 400, "validation_failed", filter.error);
    }

    const opportunities = await MerchantMemory.listOpportunities(env.DB, filter.value || undefined);
    return jsonResponse(
      {
        success: true,
        branch: "MERCHANT",
        opportunities
      },
      200,
      request,
      env
    );
  }

  if (url.pathname === "/api/merchant/opportunities" && request.method === "POST") {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return reject(request, env, 400, "validation_failed", parsed.error);
    }

    const input = validateMerchantInput(parsed.body);
    if (!input.ok) {
      return reject(request, env, 400, "validation_failed", input.error);
    }

    if (!env.DB) {
      return jsonResponse(
        { success: false, error: "Opportunity storage is not configured." },
        503,
        request,
        env
      );
    }

    try {
      const result = await MerchantEngine.run(env, input.value, "OWNER");

      if (!result.success) {
        await logDefenseEvent(env, {
          event_type: "governance_flagged",
          route: url.pathname,
          ip,
          reason: Array.isArray(result.governance?.reason)
            ? result.governance.reason.join(" ")
            : result.governance?.reason || "Opportunity blocked by governance."
        });

        return jsonResponse(
          {
            success: false,
            blocked: true,
            error: "Opportunity blocked by Ethics & Integrity governance.",
            governance: result.governance
          },
          403,
          request,
          env
        );
      }

      return jsonResponse(
        {
          success: true,
          actor: "MERCHANT",
          opportunity: result.opportunity,
          governance: result.governance,
          branch: result.branch,
          engine: result.engine,
          label: result.label
        },
        200,
        request,
        env
      );
    } catch (error) {
      console.error(JSON.stringify({ message: "merchant execution error", error: error.message }));
      return jsonResponse(
        { success: false, error: "Merchant execution error." },
        500,
        request,
        env
      );
    }
  }

  const merchantMatch = url.pathname.match(/^\/api\/merchant\/opportunities\/([^/]+)$/);
  if (merchantMatch && request.method === "PATCH") {
    const parsed = await readJsonBody(request);
    if (!parsed.ok) {
      return reject(request, env, 400, "validation_failed", parsed.error);
    }

    const patch = validateMerchantPatch(parsed.body);
    if (!patch.ok) {
      return reject(request, env, 400, "validation_failed", patch.error);
    }

    if (!env.DB) {
      return jsonResponse({ success: false, error: "Opportunity storage is not configured." }, 503, request, env);
    }

    const updated = await MerchantMemory.updateOpportunityStatus(env.DB, merchantMatch[1], patch.value.status);
    if (!updated) {
      return jsonResponse({ success: false, error: "Opportunity not found." }, 404, request, env);
    }

    return jsonResponse({ success: true, opportunity: updated }, 200, request, env);
  }

  if (url.pathname === "/api/hierarchy" && request.method === "GET") {
    return jsonResponse(
      {
        success: true,
        ...RangerHierarchy.getPublicSummary()
      },
      200,
      request,
      env
    );
  }

  return jsonResponse({ success: false, error: "Endpoint not found." }, 404, request, env);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    try {
      if (isApiRoute(url.pathname)) {
        return await handleApi(request, env);
      }

      if (env?.ASSETS) {
        return await serveAsset(request, env);
      }

      return jsonResponse({ success: false, error: "Endpoint not found." }, 404, request, env);
    } catch (error) {
      console.error(JSON.stringify({ message: "worker failure", error: error.message }));
      return jsonResponse({ success: false, error: "Internal server error." }, 500, request, env);
    }
  }
};
