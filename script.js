// D.A.I.N.X NEXUS
// RANGER CONTROL CENTER
// Frontend Controller
// Version 2.0 - Phase 1 live panels, owner unlock, Warrior audit

document.addEventListener("DOMContentLoaded", () => {
  const status = document.getElementById("ranger-status");
  const systemStatus = document.getElementById("system-status");
  const statusDot = document.getElementById("status-dot");
  const rangerForm = document.getElementById("ranger-form");
  const missionInput = document.getElementById("mission-input");
  const missionPriority = document.getElementById("mission-priority");
  const rangerSubmit = document.getElementById("ranger-submit");
  const rangerOutput = document.getElementById("ranger-output");
  const unlockForm = document.getElementById("unlock-form");
  const unlockSession = document.getElementById("unlock-session");
  const ownerPasscode = document.getElementById("owner-passcode");
  const lockSubmit = document.getElementById("lock-submit");
  const unlockNote = document.getElementById("unlock-note");
  const commandCards = document.querySelectorAll(".command-card");
  const panels = document.querySelectorAll("[data-content]");
  const installButton = document.getElementById("install-app");
  let deferredInstallPrompt = null;

  const TOKEN_KEY = "dainx_owner_token";
  let missions = [];
  let defenseEvents = [];

  function getToken() {
    return sessionStorage.getItem(TOKEN_KEY) || "";
  }

  function setToken(token) {
    if (token) {
      sessionStorage.setItem(TOKEN_KEY, token);
    } else {
      sessionStorage.removeItem(TOKEN_KEY);
    }
    renderAuthState();
  }

  function authHeaders(extra = {}) {
    const headers = { Accept: "application/json", ...extra };
    const token = getToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return headers;
  }

  function setStatus(message) {
    if (status) {
      status.textContent = message;
    }
  }

  function setSystemOnline(online, label) {
    if (systemStatus) {
      systemStatus.textContent = label;
    }
    if (statusDot) {
      statusDot.classList.toggle("offline", !online);
    }
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
  }

  function renderAuthState() {
    const unlocked = Boolean(getToken());
    if (unlockForm) {
      unlockForm.classList.toggle("hidden", unlocked);
    }
    if (unlockSession) {
      unlockSession.classList.toggle("hidden", !unlocked);
    }
    if (unlockNote) {
      unlockNote.textContent = unlocked
        ? "Owner session is stored for this browser tab only."
        : "Unlock to run Ranger, load missions, and view the Warrior audit feed.";
    }
  }

  function showPanel(panelName) {
    commandCards.forEach((card) => {
      card.classList.toggle("active", card.dataset.panel === panelName);
    });

    panels.forEach((panel) => {
      panel.classList.toggle("hidden", panel.dataset.content !== panelName);
    });

    const activePanel = document.querySelector(`[data-content="${panelName}"]`);
    if (activePanel && window.matchMedia("(max-width: 700px)").matches) {
      activePanel.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function appendOutput(label, message, kind = "system-message") {
    if (!rangerOutput) {
      return;
    }

    const block = document.createElement("div");
    block.className = `output-message ${kind}`;
    block.innerHTML = `<span class="message-label">${escapeHtml(label)}</span><p>${escapeHtml(message).replaceAll("\n", "<br>")}</p>`;
    rangerOutput.appendChild(block);
    rangerOutput.scrollTop = rangerOutput.scrollHeight;
  }

  function formatPlan(plan) {
    if (!plan) {
      return "No plan returned.";
    }

    const steps = (plan.steps || [])
      .map((step) => `${step.order || ""}. ${step.action}${step.outcome ? ` → ${step.outcome}` : ""}`)
      .join("\n");
    const bottlenecks = (plan.bottlenecks || []).map((item) => `• ${item}`).join("\n");

    return [
      plan.label || "Ranger plan",
      plan.summary || "",
      steps ? `Steps:\n${steps}` : "",
      bottlenecks ? `Bottlenecks / flaws:\n${bottlenecks}` : "",
      plan.next_action ? `Next action: ${plan.next_action}` : ""
    ]
      .filter(Boolean)
      .join("\n\n");
  }

  function emptyState(message) {
    return `<div class="empty-state"><strong>${escapeHtml(message)}</strong></div>`;
  }

  function missionCard(mission, options = {}) {
    const bottlenecks = (mission.bottlenecks || []).map((item) => `<p>• ${escapeHtml(item)}</p>`).join("");
    const actions = options.actions
      ? `<div class="mission-actions">
          <button type="button" data-mission-id="${mission.id}" data-status="in_progress">IN PROGRESS</button>
          <button type="button" data-mission-id="${mission.id}" data-status="completed">COMPLETE</button>
        </div>`
      : "";

    return `<article class="mission-card">
      <div class="mission-meta">
        <span>#${escapeHtml(mission.id)}</span>
        <span>${escapeHtml(mission.priority)}</span>
        <span>${escapeHtml(mission.status)}</span>
      </div>
      <h4>${escapeHtml(mission.goal)}</h4>
      <p>Next action: ${escapeHtml(mission.next_action || "None recorded.")}</p>
      ${bottlenecks}
      ${actions}
    </article>`;
  }

  function renderMissionPanels() {
    const summary = {
      planned: missions.filter((mission) => mission.status === "planned").length,
      in_progress: missions.filter((mission) => mission.status === "in_progress").length,
      completed: missions.filter((mission) => mission.status === "completed").length,
      blocked: missions.filter((mission) => mission.status === "blocked").length
    };

    const setText = (id, value) => {
      const node = document.getElementById(id);
      if (node) {
        node.textContent = String(value);
      }
    };

    setText("metric-active", summary.planned + summary.in_progress);
    setText("metric-progress", summary.in_progress);
    setText("metric-completed", summary.completed);
    setText("metric-priority", missions.filter((mission) => ["HIGH", "CRITICAL"].includes(mission.priority)).length);
    setText("metric-bottlenecks", missions.reduce((count, mission) => count + (mission.bottlenecks || []).length, 0));
    setText("metric-blocked", summary.blocked);

    const productionList = document.getElementById("production-list");
    const efficiencyList = document.getElementById("efficiency-list");
    const operationsList = document.getElementById("operations-list");
    const intelligenceList = document.getElementById("intelligence-list");
    const locked = !getToken();
    const lockedMessage = "Unlock the owner session to load live mission data.";

    if (productionList) {
      productionList.innerHTML = locked
        ? emptyState(lockedMessage)
        : missions.length
          ? missions.map((mission) => missionCard(mission)).join("")
          : emptyState("No saved missions yet. Submit a Ranger objective to populate Production.");
    }

    if (efficiencyList) {
      const flagged = missions.filter((mission) => (mission.bottlenecks || []).length);
      efficiencyList.innerHTML = locked
        ? emptyState(lockedMessage)
        : flagged.length
          ? flagged.map((mission) => missionCard(mission)).join("")
          : emptyState("No bottleneck flags recorded yet.");
    }

    if (operationsList) {
      operationsList.innerHTML = locked
        ? emptyState(lockedMessage)
        : missions.length
          ? missions.map((mission) => missionCard(mission, { actions: true })).join("")
          : emptyState("No active operations yet.");
    }

    if (intelligenceList) {
      intelligenceList.innerHTML = locked
        ? emptyState(lockedMessage)
        : missions.length
          ? missions
              .map((mission) => {
                const steps = (mission.plan?.steps || [])
                  .map((step) => `<p>${escapeHtml(step.order)}. ${escapeHtml(step.action)}</p>`)
                  .join("");
                return `<article class="mission-card">
                  <div class="mission-meta">
                    <span>#${escapeHtml(mission.id)}</span>
                    <span>${escapeHtml(mission.plan?.source || "plan")}</span>
                  </div>
                  <h4>${escapeHtml(mission.goal)}</h4>
                  <p>${escapeHtml(mission.plan?.label || "Ranger intelligence")}</p>
                  ${steps}
                </article>`;
              })
              .join("")
          : emptyState("Ranger plans and decision support will appear here after the first mission.");
    }
  }

  function renderDefenseFeed() {
    const feed = document.getElementById("defense-feed");
    if (!feed) {
      return;
    }

    if (!getToken()) {
      feed.innerHTML = emptyState("Unlock the owner session to view the Warrior Defense audit feed.");
      return;
    }

    if (!defenseEvents.length) {
      feed.innerHTML = emptyState("No Warrior Defense events recorded yet.");
      return;
    }

    feed.innerHTML = defenseEvents
      .map(
        (event) => `<article class="audit-event">
          <strong>${escapeHtml(event.event_type)}</strong>
          <p>${escapeHtml(event.route || "unknown route")} · ${escapeHtml(event.reason || "No reason recorded.")}</p>
          <p>${escapeHtml(event.created_at || "")} · ${escapeHtml(event.ip_hash_or_redacted || "redacted")}</p>
        </article>`
      )
      .join("");
  }

  async function checkRangerStatus() {
    try {
      const response = await fetch("/api/ranger/status", {
        method: "GET",
        credentials: "same-origin"
      });

      if (!response.ok) {
        throw new Error("Ranger status unavailable.");
      }

      const data = await response.json();
      const online = data.status === "ONLINE";

      setSystemOnline(online, online ? "NEXUS ONLINE" : "NEXUS OFFLINE");
      setStatus(online ? "RANGER ONLINE • ENGINE READY" : "RANGER OFFLINE");

      const apiStatus = document.getElementById("api-status");
      const workerStatus = document.getElementById("worker-status");
      const aiStatus = document.getElementById("ai-status");
      const warriorStatus = document.getElementById("warrior-status");
      const moduleStatus = document.getElementById("ranger-module-status");

      if (apiStatus) apiStatus.textContent = online ? `${data.status} • ${data.engine}` : "OFFLINE";
      if (workerStatus) workerStatus.textContent = online ? "CONNECTED" : "OFFLINE";
      if (aiStatus) aiStatus.textContent = data.ai || "UNKNOWN";
      if (warriorStatus) warriorStatus.textContent = data.warrior || "UNKNOWN";
      if (moduleStatus) moduleStatus.textContent = online ? "ONLINE" : "OFFLINE";

      return data;
    } catch (error) {
      setSystemOnline(false, "NEXUS CONNECTION ERROR");
      setStatus("RANGER CONNECTION ERROR");
      const apiStatus = document.getElementById("api-status");
      if (apiStatus) apiStatus.textContent = "UNAVAILABLE";
      console.error("Ranger status error:", error);
      return null;
    }
  }

  async function loadMissions() {
    if (!getToken()) {
      missions = [];
      renderMissionPanels();
      return [];
    }

    const response = await fetch("/api/missions", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      missions = [];
      renderMissionPanels();
      return [];
    }

    const data = await response.json();
    missions = data.missions || [];
    renderMissionPanels();
    return missions;
  }

  async function loadDefenseEvents() {
    if (!getToken()) {
      defenseEvents = [];
      renderDefenseFeed();
      return [];
    }

    const response = await fetch("/api/defense/events", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      defenseEvents = [];
      renderDefenseFeed();
      return [];
    }

    const data = await response.json();
    defenseEvents = data.events || [];
    renderDefenseFeed();
    return defenseEvents;
  }

  async function refreshPrivateData() {
    await Promise.all([loadMissions(), loadDefenseEvents()]);
  }

  async function unlockOwner(passcode) {
    const response = await fetch("/api/auth/unlock", {
      method: "POST",
      credentials: "same-origin",
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${passcode}`
      }
    });

    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || "Unlock failed.");
    }

    setToken(passcode);
    await refreshPrivateData();
  }

  async function sendMission(objective, priority = "NORMAL") {
    const mission = objective ? objective.trim() : "";

    if (!mission) {
      setStatus("MISSION OBJECTIVE REQUIRED");
      return null;
    }

    if (!getToken()) {
      setStatus("OWNER UNLOCK REQUIRED");
      appendOutput("WARRIOR", "Unlock the owner session before submitting a mission.", "error-message");
      return null;
    }

    if (rangerSubmit) {
      rangerSubmit.disabled = true;
      rangerSubmit.textContent = "EXECUTING...";
    }

    setStatus("RANGER PROCESSING MISSION...");
    appendOutput("YOU", mission, "user-message");

    try {
      const response = await fetch("/api/ranger", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          objective: mission,
          priority
        })
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        const errorMessage = data.error || data.reason || "Ranger request failed.";
        setStatus(response.status === 403 ? "MISSION BLOCKED" : "MISSION FAILED");
        appendOutput("RANGER", errorMessage, "error-message");
        await loadDefenseEvents();
        return data;
      }

      setStatus("MISSION PLANNED • MEMORY UPDATED");
      appendOutput("RANGER", formatPlan(data.plan));

      if (missionInput) {
        missionInput.value = "";
      }

      await refreshPrivateData();
      return data;
    } catch (error) {
      console.error("Ranger execution error:", error);
      setStatus("RANGER EXECUTION ERROR");
      appendOutput("RANGER", `Ranger connection error: ${error.message}`, "error-message");
      return null;
    } finally {
      if (rangerSubmit) {
        rangerSubmit.disabled = false;
        rangerSubmit.textContent = "EXECUTE";
      }
    }
  }

  async function updateMissionStatus(id, nextStatus) {
    const response = await fetch(`/api/missions/${id}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ status: nextStatus })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Mission update failed.");
    }

    await loadMissions();
  }

  window.Ranger = {
    status: checkRangerStatus,
    mission: sendMission
  };

  commandCards.forEach((card) => {
    card.addEventListener("click", () => {
      showPanel(card.dataset.panel);
    });
  });

  if (unlockForm) {
    unlockForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const passcode = ownerPasscode ? ownerPasscode.value.trim() : "";
      if (!passcode) {
        if (unlockNote) unlockNote.textContent = "Enter the owner passcode to unlock.";
        return;
      }

      try {
        await unlockOwner(passcode);
        if (ownerPasscode) ownerPasscode.value = "";
      } catch (error) {
        if (unlockNote) unlockNote.textContent = error.message;
      }
    });
  }

  if (lockSubmit) {
    lockSubmit.addEventListener("click", () => {
      setToken("");
      missions = [];
      defenseEvents = [];
      renderMissionPanels();
      renderDefenseFeed();
    });
  }

  if (rangerForm) {
    rangerForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const objective = missionInput ? missionInput.value : "";
      const priority = missionPriority ? missionPriority.value : "NORMAL";
      await sendMission(objective, priority);
    });
  }

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-mission-id][data-status]");
    if (!button) {
      return;
    }

    try {
      await updateMissionStatus(button.dataset.missionId, button.dataset.status);
    } catch (error) {
      setStatus(error.message);
    }
  });

  function hideInstallButton() {
    deferredInstallPrompt = null;
    if (installButton) {
      installButton.classList.add("hidden");
    }
  }

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    if (installButton) {
      installButton.classList.remove("hidden");
    }
  });

  window.addEventListener("appinstalled", hideInstallButton);

  if (installButton) {
    installButton.addEventListener("click", async () => {
      if (!deferredInstallPrompt) {
        return;
      }

      deferredInstallPrompt.prompt();
      await deferredInstallPrompt.userChoice;
      hideInstallButton();
    });
  }

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/sw.js").catch((error) => {
        console.error("Service worker registration failed:", error);
      });
    });
  }

  renderAuthState();
  renderMissionPanels();
  renderDefenseFeed();
  checkRangerStatus();
  refreshPrivateData();
});
