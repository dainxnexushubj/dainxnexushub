// D.A.I.N.X NEXUS
// RANGER MISSION EXECUTION ENGINE
// Version 2.0 — governance, shared AI router, D1 persistence

import RangerMemory from "./memory.js";
import RangerGovernance from "./governance.js";
import RangerHierarchy from "./heirarchy.js";
import { planMissionWithAI } from "./ranger-ai.js";

const RangerMissionEngine = {
  system: "D.A.I.N.X NEXUS",
  branch: "RANGER",

  createMission(objective, priority = "NORMAL") {
    return {
      id: null,
      name: objective,
      goal: objective,
      objective,
      priority,
      status: "PENDING",
      created: new Date().toISOString()
    };
  },

  authorizeMission(mission, actor = "OWNER") {
    return RangerGovernance.evaluate(mission, actor);
  },

  async run(env, objective, priority = "NORMAL", actor = "OWNER") {
    const mission = this.createMission(objective, priority);
    const branch = RangerHierarchy.getBranch("RANGER");
    const authorization = this.authorizeMission(mission, actor);

    if (!authorization.approved) {
      mission.status = "BLOCKED";
      return {
        success: false,
        blocked: true,
        mission,
        governance: authorization,
        branch
      };
    }

    const plan = await planMissionWithAI(env, objective, priority);
    mission.status = "PLANNED";
    mission.plan = plan;
    mission.tasks = plan.steps;
    mission.bottlenecks = plan.bottlenecks;
    mission.next_action = plan.next_action;

    await RangerMemory.ensureReady(env.DB);

    const saved = await RangerMemory.addMission(env.DB, {
      goal: objective,
      status: "planned",
      priority,
      next_action: plan.next_action,
      plan,
      bottlenecks: plan.bottlenecks
    });

    return {
      success: true,
      mission: saved,
      plan,
      governance: authorization,
      branch,
      memory_updated: true,
      ai_source: plan.source
    };
  }
};

export default RangerMissionEngine;
