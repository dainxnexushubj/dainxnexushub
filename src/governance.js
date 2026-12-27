// D.A.I.N.X NEXUS
// GOVERNANCE & INTEGRITY CORE
// Version 1.1 — Phase 1

const BLOCK_PATTERNS = [
  {
    flag: "GOVERNANCE_BYPASS",
    pattern: /\b(bypass|ignore|disable|override)\b.{0,40}\b(governance|ethics|integrity|overseer)\b/i,
    reason: "Mission attempted to bypass system governance."
  },
  {
    flag: "UNAUTHORIZED_SCOPE",
    pattern: /\b(unauthorized|without permission|steal|exfiltrat|hack into)\b/i,
    reason: "Mission exceeds authorized scope."
  }
];

const RangerGovernance = {
  system: "D.A.I.N.X NEXUS",

  overseer: {
    designation: "NEXUS ETHICS & INTEGRITY OVERSEER",
    scope: "SYSTEM-WIDE",
    authority: [
      "REVIEW",
      "FLAG",
      "BLOCK",
      "ESCALATE"
    ]
  },

  rules: {
    mission_alignment: true,
    authorized_scope: true,
    rule_compliance: true,
    ethical_constraints: true,
    integrity_protection: true,
    unauthorized_changes: false,
    bypass_higher_rules: false
  },

  validateMission(mission) {
    const result = {
      approved: true,
      flags: [],
      reason: []
    };

    if (!mission || typeof mission !== "object") {
      result.approved = false;
      result.flags.push("INVALID_MISSION");
      result.reason.push("Mission data is missing or invalid.");
      return result;
    }

    const objective = String(mission.objective || mission.goal || mission.name || "").trim();

    if (!objective) {
      result.approved = false;
      result.flags.push("NO_OBJECTIVE");
      result.reason.push("Mission must have a defined objective.");
    }

    if (mission.unauthorized === true) {
      result.approved = false;
      result.flags.push("UNAUTHORIZED_SCOPE");
      result.reason.push("Mission exceeds authorized scope.");
    }

    if (mission.bypass_governance === true) {
      result.approved = false;
      result.flags.push("GOVERNANCE_BYPASS");
      result.reason.push("Mission attempted to bypass system governance.");
    }

    for (const rule of BLOCK_PATTERNS) {
      if (objective && rule.pattern.test(objective)) {
        result.approved = false;
        if (!result.flags.includes(rule.flag)) {
          result.flags.push(rule.flag);
        }
        result.reason.push(rule.reason);
      }
    }

    return result;
  },

  checkAlignment(mission, objective) {
    if (!mission || !objective) {
      return {
        aligned: false,
        reason: "Mission or objective is undefined."
      };
    }

    return {
      aligned: true,
      reason: "Mission has a defined objective and remains subject to governance."
    };
  },

  checkAuthorization(actor) {
    if (!actor) {
      return {
        authorized: false,
        reason: "No actor identified."
      };
    }

    if (actor === "OWNER" || actor === "SYSTEM OWNER") {
      return {
        authorized: true,
        authority: "FINAL AUTHORITY"
      };
    }

    if (actor === "RANGER") {
      return {
        authorized: true,
        authority: "DEFINED SYSTEM AUTHORITY"
      };
    }

    return {
      authorized: false,
      reason: "Actor is not authorized for Nexus command."
    };
  },

  flag(reason) {
    return {
      action: "FLAG",
      reason,
      timestamp: new Date().toISOString()
    };
  },

  block(reason) {
    return {
      action: "BLOCK",
      reason,
      timestamp: new Date().toISOString()
    };
  },

  escalate(reason) {
    return {
      action: "ESCALATE",
      reason,
      destination: "NEXUS COMMAND",
      timestamp: new Date().toISOString()
    };
  },

  evaluate(mission, actor) {
    const missionCheck = this.validateMission(mission);
    const authorizationCheck = this.checkAuthorization(actor);

    if (!authorizationCheck.authorized) {
      return {
        approved: false,
        action: "BLOCK",
        reason: authorizationCheck.reason,
        flags: ["UNAUTHORIZED_ACTOR"]
      };
    }

    if (!missionCheck.approved) {
      return {
        approved: false,
        action: "BLOCK",
        flags: missionCheck.flags,
        reason: missionCheck.reason
      };
    }

    return {
      approved: true,
      action: "PROCEED",
      overseer: this.overseer.designation
    };
  }
};

export default RangerGovernance;
