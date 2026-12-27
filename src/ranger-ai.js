// D.A.I.N.X NEXUS
// RANGER AI PLANNER
// Version 2.0 — shared OpenRouter / Workers AI router with labeled local fallback

import { WORKERS_AI_MODEL, runJsonCompletion } from "./ai-engine.js";

export const RANGER_MODEL = WORKERS_AI_MODEL;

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
    engine: source,
    label,
    summary: String(raw?.summary || "").trim(),
    steps: steps.length
      ? steps
      : [{ order: 1, action: "Clarify the mission objective and gather the missing constraints.", outcome: "A scoped first action is ready." }],
    bottlenecks,
    next_action: String(raw?.next_action || steps[0]?.action || "Define the first concrete action.").trim()
  };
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
        "The live AI engines are unavailable, so this plan is a labeled local fallback.",
        "Confirm scope, deadline, and required resources before execution."
      ],
      next_action: "Confirm the success condition and start the first fallback step."
    },
    "fallback",
    reason
  );
}

export async function planMissionWithAI(env, objective, priority) {
  const result = await runJsonCompletion(env, {
    system:
      "You are Ranger, the D.A.I.N.X. Nexus mission planner. Return only JSON with keys summary, steps, bottlenecks, flaws, and next_action. Steps must be concrete and ordered. Bottlenecks and flaws must identify real risks, missing information, or weak assumptions.",
    user: `Priority: ${priority}\nMission objective: ${objective}`,
    schema: PLAN_SCHEMA,
    fallbackFactory: () => ({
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
        "The live AI engines are unavailable, so this plan is a labeled local fallback.",
        "Confirm scope, deadline, and required resources before execution."
      ],
      next_action: "Confirm the success condition and start the first fallback step."
    })
  });

  if (result.engine === "fallback") {
    return buildFallbackPlan(objective, priority, result.label);
  }

  const parsed = result.data;
  if (!parsed?.steps && !parsed?.next_action) {
    return buildFallbackPlan(
      objective,
      priority,
      "LOCAL FALLBACK PLAN — the AI engine returned an unstructured response."
    );
  }

  return normalizePlan(parsed, result.engine, result.label);
}
