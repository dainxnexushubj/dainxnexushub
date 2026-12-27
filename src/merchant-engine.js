// D.A.I.N.X NEXUS
// MERCHANT OPPORTUNITY ENGINE
// Version 2.0 — offer framing, launch plans, D1 persistence

import RangerGovernance from "./governance.js";
import RangerHierarchy from "./heirarchy.js";
import MerchantMemory from "./merchant-memory.js";
import { runJsonCompletion } from "./ai-engine.js";

const OPPORTUNITY_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string" },
    niche: { type: "string" },
    offer_summary: { type: "string" },
    target_audience: { type: "string" },
    monetization_model: { type: "string" },
    marketing_channel: { type: "string" },
    launch_steps: {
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
    risk_notes: { type: "string" }
  },
  required: ["title", "offer_summary", "target_audience", "launch_steps"]
};

function clip(value, max) {
  return String(value || "").trim().slice(0, max);
}

function normalizeLaunchSteps(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  return raw
    .map((step, index) => {
      if (typeof step === "string") {
        return { order: index + 1, action: step.trim(), outcome: "" };
      }
      return {
        order: Number(step?.order) || index + 1,
        action: String(step?.action || step?.description || "").trim(),
        outcome: String(step?.outcome || "").trim()
      };
    })
    .filter((step) => step.action)
    .slice(0, 8);
}

export function buildFallbackOpportunity(input, reason) {
  const focus = input.focus;
  const budget = input.budget_tier;
  const goal = input.goal;

  return {
    title: clip(`Labeled fallback opportunity for ${focus}`, 160),
    niche: clip(focus, 160),
    offer_summary: clip(
      `A scoped ${budget} offer that helps the named audience make progress on: ${goal}`,
      800
    ),
    target_audience: clip(`People already trying to solve ${focus} with limited time or budget.`, 400),
    monetization_model: budget === "$0 bootstrap" ? "free lead magnet then paid workshop" : "fixed-price starter offer",
    marketing_channel: budget === "growth" ? "paid search plus email" : "organic content and direct outreach",
    launch_steps: [
      {
        order: 1,
        action: `Write a one-sentence offer for ${focus} that matches the ${budget} constraint.`,
        outcome: "The offer is specific enough to test."
      },
      {
        order: 2,
        action: "Interview or message five people in the target audience and record objections.",
        outcome: "Demand and language are validated before building."
      },
      {
        order: 3,
        action: "Publish a simple landing page and a single call to action.",
        outcome: "Interest can be measured without a full product build."
      },
      {
        order: 4,
        action: "Deliver the smallest paid or waitlist version and collect results.",
        outcome: "The launch produces evidence for the next decision."
      }
    ],
    risk_notes: clip(
      `${reason} This blueprint is a labeled local fallback. Confirm demand, delivery capacity, and legal constraints before spending money.`,
      800
    ),
    engine: "fallback",
    label: reason
  };
}

function normalizeOpportunity(raw, input, engine, label) {
  const launchSteps = normalizeLaunchSteps(raw?.launch_steps || raw?.steps);
  const fallback = buildFallbackOpportunity(input, label);

  return {
    title: clip(raw?.title || fallback.title, 160),
    niche: clip(raw?.niche || input.focus, 160),
    offer_summary: clip(raw?.offer_summary || raw?.offer || fallback.offer_summary, 800),
    target_audience: clip(raw?.target_audience || fallback.target_audience, 400),
    monetization_model: clip(raw?.monetization_model || fallback.monetization_model, 200),
    marketing_channel: clip(raw?.marketing_channel || raw?.channel || fallback.marketing_channel, 200),
    launch_steps: launchSteps.length ? launchSteps : fallback.launch_steps,
    risk_notes: clip(raw?.risk_notes || raw?.risks || fallback.risk_notes, 800),
    engine,
    label
  };
}

const MerchantEngine = {
  system: "D.A.I.N.X NEXUS",
  branch: "MERCHANT",

  authorize(input, actor = "OWNER") {
    return RangerGovernance.evaluate(
      {
        objective: `${input.focus}. ${input.goal}`,
        goal: input.goal,
        unauthorized: input.unauthorized === true,
        bypass_governance: input.bypass_governance === true
      },
      actor
    );
  },

  async generate(env, input) {
    const result = await runJsonCompletion(env, {
      system:
        "You are Merchant, the D.A.I.N.X. Nexus opportunity and launch planner. Return only JSON with keys title, niche, offer_summary, target_audience, monetization_model, marketing_channel, launch_steps, and risk_notes. Keep the opportunity concrete, realistic, and honest about constraints. launch_steps must be an ordered array of objects with order, action, and outcome. risk_notes must name real risks, missing proof, or weak assumptions. Do not invent guaranteed income.",
      user: `Focus / niche: ${input.focus}\nBudget tier: ${input.budget_tier}\nGoal: ${input.goal}`,
      schema: OPPORTUNITY_SCHEMA,
      fallbackFactory: (reasons) => buildFallbackOpportunity(input, reasons.join(" "))
    });

    if (result.engine === "fallback") {
      return buildFallbackOpportunity(input, result.label);
    }

    return normalizeOpportunity(result.data, input, result.engine, result.label);
  },

  async run(env, input, actor = "OWNER") {
    const branch = RangerHierarchy.getBranch("MERCHANT");
    const authorization = this.authorize(input, actor);

    if (!authorization.approved) {
      return {
        success: false,
        blocked: true,
        governance: authorization,
        branch
      };
    }

    const generated = await this.generate(env, input);
    const saved = await MerchantMemory.addOpportunity(env.DB, {
      ...generated,
      status: "idea"
    });

    return {
      success: true,
      opportunity: saved,
      governance: authorization,
      branch,
      engine: saved.engine,
      label: generated.label
    };
  }
};

export default MerchantEngine;
