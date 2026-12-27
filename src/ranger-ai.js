// D.A.I.N.X NEXUS
// RANGER AI PLANNER
// Version 1.0 — Workers AI with labeled local fallback

export const RANGER_MODEL = "@cf/meta/llama-3.1-8b-instruct";

const PLAN_SCHEMA = {
  type: "object",
  properties: {
    summary: { type: "string" },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          order: { type: "number" },
          action: { type: "string" },
          outcome: { type: "string" }
        },
        required: ["action"]
      }
    },
    bottlenecks: {
      type: "array",
      items: { type: "string" }
    },
    flaws: {
      type: "array",
      items: { type: "string" }
    },
    next_action: { type: "string" }
  },
  required: ["steps", "next_action"]
};

function asStringArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .map((item) => (typeof item === "string" ? item.trim() : String(item?.text || item?.reason || "").trim()))
    .filter(Boolean)
    .slice(0, 8);
}

function normalizePlan(raw, source, label) {
  const steps = Array.isArray(raw?.steps)
    ? raw.steps
        .map((step, index) => ({
          order: Number(step?.order) || index + 1,
          action: String(step?.action || step?.description || step || "").trim(),
          outcome: String(step?.outcome || "").trim()
        }))
        .filter((step) => step.action)
        .slice(0, 8)
    : [];

  const bottlenecks = [
    ...asStringArray(raw?.bottlenecks),
    ...asStringArray(raw?.flaws)
  ].slice(0, 8);

  return {
    source,
    label,
    summary: String(raw?.summary || "").trim(),
    steps: steps.length
      ? steps
      : [{ order: 1, action: "Clarify the mission objective and gather the missing constraints.", outcome: "A scoped first action is ready." }],
    bottlenecks,
    next_action: String(raw?.next_action || steps[0]?.action || "Define the first concrete action.").trim()
  };
}

function extractJson(payload) {
  if (!payload) {
    return null;
  }

  if (typeof payload === "object") {
    if (payload.steps || payload.next_action) {
      return payload;
    }
    if (payload.response) {
      return extractJson(payload.response);
    }
  }

  if (typeof payload !== "string") {
    return null;
  }

  const trimmed = payload.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const match = trimmed.match(/\{[\s\S]*\}/);
    if (!match) {
      return null;
    }
    try {
      return JSON.parse(match[0]);
    } catch {
      return null;
    }
  }
}

export function buildFallbackPlan(objective, priority, reason) {
  return normalizePlan(
    {
      summary: `Fallback plan for: ${objective}`,
      steps: [
        {
          order: 1,
          action: `Restate the ${priority} mission in one measurable outcome.`,
          outcome: "The success condition is explicit."
        },
        {
          order: 2,
          action: "List the constraints, owners, and deadline that currently block progress.",
          outcome: "Bottlenecks are visible before execution."
        },
        {
          order: 3,
          action: "Execute the smallest next action that reduces the largest bottleneck.",
          outcome: "The mission moves from planning into progress."
        }
      ],
      bottlenecks: [
        "Workers AI is unavailable, so this plan is a labeled local fallback.",
        "Confirm scope, deadline, and required resources before execution."
      ],
      next_action: "Confirm the success condition and start the first fallback step."
    },
    "fallback",
    reason
  );
}

export async function planMissionWithAI(env, objective, priority) {
  if (!env?.AI || typeof env.AI.run !== "function") {
    return buildFallbackPlan(
      objective,
      priority,
      "LOCAL FALLBACK PLAN — Workers AI binding is not available in this environment."
    );
  }

  try {
    const result = await env.AI.run(RANGER_MODEL, {
      messages: [
        {
          role: "system",
          content:
            "You are Ranger, the D.A.I.N.X. Nexus mission planner. Return only JSON with keys summary, steps, bottlenecks, flaws, and next_action. Steps must be concrete and ordered. Bottlenecks and flaws must identify real risks, missing information, or weak assumptions."
        },
        {
          role: "user",
          content: `Priority: ${priority}\nMission objective: ${objective}`
        }
      ],
      response_format: {
        type: "json_schema",
        json_schema: PLAN_SCHEMA
      }
    });

    const parsed = extractJson(result);
    if (!parsed) {
      return buildFallbackPlan(
        objective,
        priority,
        "LOCAL FALLBACK PLAN — Workers AI returned an unstructured response."
      );
    }

    return normalizePlan(parsed, "workers-ai", `Workers AI plan via ${RANGER_MODEL}`);
  } catch (error) {
    return buildFallbackPlan(
      objective,
      priority,
      `LOCAL FALLBACK PLAN — Workers AI request failed: ${error.message}`
    );
  }
}
