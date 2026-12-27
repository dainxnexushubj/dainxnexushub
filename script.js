// D.A.I.N.X NEXUS
// RANGER CONTROL CENTER
// Frontend Controller
// Version 4.1 - Merchant Brand Vault, content queue, quote-card export, owner unlock

document.addEventListener("DOMContentLoaded", () => {
  const status = document.getElementById("ranger-status");
  const systemStatus = document.getElementById("system-status");
  const statusDot = document.getElementById("status-dot");
  const rangerForm = document.getElementById("ranger-form");
  const missionInput = document.getElementById("mission-input");
  const missionPriority = document.getElementById("mission-priority");
  const rangerSubmit = document.getElementById("ranger-submit");
  const rangerOutput = document.getElementById("ranger-output");
  const merchantForm = document.getElementById("merchant-form");
  const merchantFocus = document.getElementById("merchant-focus");
  const merchantBudget = document.getElementById("merchant-budget");
  const merchantGoal = document.getElementById("merchant-goal");
  const merchantSubmit = document.getElementById("merchant-submit");
  const merchantNote = document.getElementById("merchant-note");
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
  let opportunities = [];
  let contentPosts = [];
  let contentSummary = { total: 0, queued: 0, ready: 0, scheduled: 0, posted: 0, custom: 0 };
  let contentFilter = "all";
  let vaultItems = [];
  let vaultBrands = [];
  let vaultBrandFilter = "";
  let merchantTab = "opportunities";
  let socialDispatchConfigured = false;
  let previewPost = null;
  let customMediaDataUrl = "";
  let customMediaKind = "quote_card";
  let customObjectUrl = "";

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
        : "Unlock to run Ranger, generate Merchant opportunities, manage the Faces of the Unspoken content queue, open the Brand Vault, load missions, and view the Warrior audit feed.";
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
      `Engine: ${engineLabel(plan.engine || plan.source)}`,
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

  function engineLabel(engine) {
    const value = String(engine || "fallback").toLowerCase();
    if (value === "openrouter") return "OpenRouter";
    if (value === "workers-ai") return "Workers AI";
    return "Fallback";
  }

  function engineBadge(engine) {
    return `<span class="engine-badge">${escapeHtml(engineLabel(engine))}</span>`;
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
                    ${engineBadge(mission.plan?.engine || mission.plan?.source)}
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

  function opportunityCard(opportunity) {
    const steps = (opportunity.launch_steps || [])
      .map((step) => `<p>${escapeHtml(step.order)}. ${escapeHtml(step.action)}${step.outcome ? ` → ${escapeHtml(step.outcome)}` : ""}</p>`)
      .join("");
    const statuses = ["idea", "validating", "building", "launched", "archived"];
    const options = statuses
      .map((status) => `<option value="${status}"${status === opportunity.status ? " selected" : ""}>${status}</option>`)
      .join("");

    return `<article class="mission-card">
      <div class="mission-meta">
        <span>${escapeHtml(opportunity.niche)}</span>
        <span>${escapeHtml(opportunity.status)}</span>
        ${engineBadge(opportunity.engine)}
      </div>
      <h4>${escapeHtml(opportunity.title)}</h4>
      <p>${escapeHtml(opportunity.offer_summary)}</p>
      <p>Audience: ${escapeHtml(opportunity.target_audience)}</p>
      <p>Monetization: ${escapeHtml(opportunity.monetization_model)}</p>
      <p>Channel: ${escapeHtml(opportunity.marketing_channel)}</p>
      <p>Risks: ${escapeHtml(opportunity.risk_notes || "None recorded.")}</p>
      <details class="launch-steps">
        <summary>Launch steps</summary>
        ${steps || "<p>No launch steps recorded.</p>"}
      </details>
      <div class="opportunity-status">
        <label for="merchant-status-${escapeHtml(opportunity.id)}">Status</label>
        <select id="merchant-status-${escapeHtml(opportunity.id)}" data-opportunity-id="${escapeHtml(opportunity.id)}">${options}</select>
      </div>
    </article>`;
  }

  function renderMerchantPanel() {
    const list = document.getElementById("merchant-list");
    if (!list) {
      return;
    }

    if (!getToken()) {
      list.innerHTML = emptyState("Unlock the owner session to load saved Merchant opportunities.");
      if (merchantNote) {
        merchantNote.textContent = "Unlock the owner session, then generate a concrete opportunity, offer, and launch plan.";
      }
      return;
    }

    list.innerHTML = opportunities.length
      ? opportunities.map((opportunity) => opportunityCard(opportunity)).join("")
      : emptyState("No saved opportunities yet. Generate a Merchant launch blueprint to populate this list.");

    if (merchantNote && /unlock the owner session/i.test(merchantNote.textContent || "")) {
      merchantNote.textContent = "Generate a concrete opportunity, offer, and launch plan.";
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
      const aiProviderStatus = document.getElementById("ai-provider-status");
      const openrouterStatus = document.getElementById("openrouter-status");
      const warriorStatus = document.getElementById("warrior-status");
      const merchantStatus = document.getElementById("merchant-status");
      const architectStatus = document.getElementById("architect-status");
      const moduleStatus = document.getElementById("ranger-module-status");
      const merchantModuleStatus = document.getElementById("merchant-module-status");

      if (apiStatus) apiStatus.textContent = online ? `${data.status} • ${data.engine}` : "OFFLINE";
      if (workerStatus) workerStatus.textContent = online ? "CONNECTED" : "OFFLINE";
      if (aiStatus) aiStatus.textContent = data.ai || "UNKNOWN";
      if (aiProviderStatus) aiProviderStatus.textContent = engineLabel(data.ai_provider).toUpperCase();
      if (openrouterStatus) openrouterStatus.textContent = data.openrouter_configured ? "CONFIGURED" : "NOT SET";
      if (warriorStatus) warriorStatus.textContent = data.warrior || "UNKNOWN";
      if (merchantStatus) merchantStatus.textContent = data.merchant || "UNKNOWN";
      if (architectStatus) architectStatus.textContent = data.architect || "PLANNED";
      if (moduleStatus) moduleStatus.textContent = online ? "ONLINE" : "OFFLINE";
      if (merchantModuleStatus) merchantModuleStatus.textContent = data.merchant === "ACTIVE" ? "PHASE 3 LIVE" : "OFFLINE";
      socialDispatchConfigured = data.social_dispatch_configured === true;
      const socialDispatchStatus = document.getElementById("social-dispatch-status");
      if (socialDispatchStatus) {
        socialDispatchStatus.textContent = socialDispatchConfigured ? "AUTO-DISPATCH CONNECTED" : "MANUAL READY";
      }
      renderContentStats();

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

  async function loadOpportunities() {
    if (!getToken()) {
      opportunities = [];
      renderMerchantPanel();
      return [];
    }

    const response = await fetch("/api/merchant/opportunities", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      opportunities = [];
      renderMerchantPanel();
      return [];
    }

    const data = await response.json();
    opportunities = data.opportunities || [];
    renderMerchantPanel();
    return opportunities;
  }

  async function refreshPrivateData() {
    await Promise.all([loadMissions(), loadDefenseEvents(), loadOpportunities(), loadContentQueue(), loadBrandVault()]);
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

  async function generateOpportunity(focus, budgetTier, goal) {
    if (!getToken()) {
      if (merchantNote) merchantNote.textContent = "Unlock the owner session before generating an opportunity.";
      return null;
    }

    if (merchantSubmit) {
      merchantSubmit.disabled = true;
      merchantSubmit.textContent = "GENERATING...";
    }
    if (merchantNote) {
      merchantNote.textContent = "Merchant is framing the opportunity and launch plan.";
    }

    try {
      const response = await fetch("/api/merchant/opportunities", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          focus,
          budget_tier: budgetTier,
          goal
        })
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        if (merchantNote) {
          merchantNote.textContent = data.error || "Merchant request failed.";
        }
        await loadDefenseEvents();
        return data;
      }

      if (merchantFocus) merchantFocus.value = "";
      if (merchantGoal) merchantGoal.value = "";
      if (merchantNote) {
        merchantNote.textContent = `Saved ${data.opportunity.title} via ${engineLabel(data.engine)}.`;
      }
      await refreshPrivateData();
      return data;
    } catch (error) {
      if (merchantNote) {
        merchantNote.textContent = `Merchant connection error: ${error.message}`;
      }
      return null;
    } finally {
      if (merchantSubmit) {
        merchantSubmit.disabled = false;
        merchantSubmit.textContent = "GENERATE";
      }
    }
  }

  async function updateOpportunityStatus(id, nextStatus) {
    const response = await fetch(`/api/merchant/opportunities/${encodeURIComponent(id)}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ status: nextStatus })
    });

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Opportunity update failed.");
    }

    await loadOpportunities();
    if (merchantNote) {
      merchantNote.textContent = `Opportunity status updated to ${nextStatus}.`;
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

  function platformLabel(platform) {
    if (platform === "youtube_shorts") return "YouTube Shorts";
    if (platform === "tiktok") return "TikTok";
    if (platform === "instagram") return "Instagram";
    if (platform === "x") return "X";
    return platform;
  }

  function filteredContentPosts() {
    return contentPosts.filter((post) => {
      if (contentFilter === "morning") return post.slot === "morning";
      if (contentFilter === "evening") return post.slot === "evening";
      if (contentFilter === "custom") return post.source_type === "custom_upload" || post.slot === "custom";
      if (contentFilter === "ready") return post.status === "ready";
      if (contentFilter === "posted") return post.status === "posted";
      return true;
    });
  }

  function renderContentStats() {
    const setText = (id, value) => {
      const node = document.getElementById(id);
      if (node) node.textContent = String(value);
    };
    setText("content-stat-total", contentSummary.total || 0);
    setText("content-stat-queued", contentSummary.queued || 0);
    setText("content-stat-ready", contentSummary.ready || 0);
    setText("content-stat-posted", contentSummary.posted || 0);
    setText("content-stat-custom", contentSummary.custom || 0);
    const pill = document.getElementById("content-dispatch-pill");
    if (pill) {
      pill.textContent = socialDispatchConfigured ? "Auto-Dispatch Connected" : "Manual Ready";
    }
    renderDispatchReadyButton();
  }

  function readyDispatchCount() {
    return Number(contentSummary.ready || 0);
  }

  function renderDispatchReadyButton() {
    const button = document.getElementById("content-dispatch-ready-btn");
    if (!button || button.dataset.dispatching === "true") {
      return;
    }
    button.textContent = `Dispatch Ready (${readyDispatchCount()})`;
  }

  function contentCard(post) {
    const platforms = (post.platforms || []).map((platform) => `<span class="platform-chip">${escapeHtml(platformLabel(platform))}</span>`).join("");
    const statuses = ["queued", "ready", "scheduled", "posted", "archived"];
    const options = statuses
      .map((status) => `<option value="${status}"${status === post.status ? " selected" : ""}>${status}</option>`)
      .join("");
    const dayLabel = post.day_number ? `Day ${post.day_number}` : "Custom";
    const postLabel = post.post_number ? `Post ${String(post.post_number).padStart(2, "0")}` : "Upload";
    const themeLabel = post.slot === "evening"
      ? "Evening Amber"
      : post.slot === "morning"
        ? "Morning Silver"
        : post.theme_style === "amber"
          ? "Custom Amber"
          : "Custom Silver";
    const isReady = post.status === "ready";
    const readyLabel = isReady ? "✓ Ready" : "Mark Ready";

    return `<article class="mission-card content-card ${escapeHtml(post.theme_style || "silver")}">
      <div class="mission-meta">
        <span>${escapeHtml(dayLabel)}</span>
        <span>${escapeHtml(postLabel)}</span>
        <span class="theme-badge ${escapeHtml(post.theme_style || "silver")}">${escapeHtml(themeLabel)}</span>
        <span class="expression-tag">${escapeHtml(post.expression_tag || "stoic")}</span>
        <span>${escapeHtml(post.source_type)}</span>
      </div>
      <p class="content-quote">${escapeHtml(post.quote_text)}</p>
      <p>${escapeHtml(post.caption || "")}</p>
      <p>${escapeHtml(post.hashtags || "")}</p>
      <div class="mission-meta">${platforms}</div>
      <div class="content-status">
        <label for="content-status-${escapeHtml(post.id)}">Status</label>
        <select id="content-status-${escapeHtml(post.id)}" data-content-id="${escapeHtml(post.id)}">${options}</select>
      </div>
      ${post.dispatch_note ? `<p class="content-dispatch-note">${escapeHtml(post.dispatch_note)}</p>` : ""}
      <button type="button" class="content-ready-toggle${isReady ? " is-ready" : ""}" data-toggle-ready="${escapeHtml(post.id)}" aria-pressed="${isReady ? "true" : "false"}">${readyLabel}</button>
      <div class="content-card-actions">
        <button type="button" data-copy-caption="${escapeHtml(post.id)}">Copy Caption</button>
        <button type="button" data-mark-posted="${escapeHtml(post.id)}">Mark Posted</button>
        <button type="button" data-preview-card="${escapeHtml(post.id)}">Preview / Export Card</button>
      </div>
    </article>`;
  }

  function renderContentQueue() {
    renderContentStats();
    const list = document.getElementById("content-list");
    const note = document.getElementById("content-note");
    if (!list) {
      return;
    }

    if (!getToken()) {
      list.innerHTML = emptyState("Unlock the owner session to load the Faces of the Unspoken content queue.");
      if (note) note.textContent = "Unlock the owner session, then load the 60-post bank or add a custom post.";
      return;
    }

    if (note && /unlock the owner session/i.test(note.textContent || "")) {
      note.textContent = "Load the 60-post bank or add a custom post for Faces of the Unspoken.";
    }

    const visible = filteredContentPosts();
    list.innerHTML = visible.length
      ? visible.map((post) => contentCard(post)).join("")
      : emptyState(contentPosts.length ? "No posts match this filter." : "No queued posts yet. Load the 60-post bank to begin.");
  }

  function showMerchantTab(tabName) {
    merchantTab = tabName;
    document.querySelectorAll("[data-merchant-tab]").forEach((button) => {
      const active = button.dataset.merchantTab === tabName;
      button.classList.toggle("active", active);
      button.setAttribute("aria-selected", active ? "true" : "false");
    });
    const opportunitiesPane = document.getElementById("merchant-opportunities-pane");
    const contentPane = document.getElementById("merchant-content-pane");
    const vaultPane = document.getElementById("merchant-vault-pane");
    if (opportunitiesPane) opportunitiesPane.classList.toggle("hidden", tabName !== "opportunities");
    if (contentPane) contentPane.classList.toggle("hidden", tabName !== "content");
    if (vaultPane) vaultPane.classList.toggle("hidden", tabName !== "vault");
    if (tabName === "content") {
      loadContentQueue();
    }
    if (tabName === "vault") {
      loadBrandVault();
    }
  }

  function vaultCopyValue(item) {
    if (item.asset_type === "script" || item.asset_type === "note") {
      return item.content || "";
    }
    return item.url || item.content || "";
  }

  function vaultPreview(item) {
    if (item.asset_type === "image" && item.url) {
      return `<img class="vault-preview-image" src="${escapeHtml(item.url)}" alt="${escapeHtml(item.title)}" loading="lazy">`;
    }
    if (item.asset_type === "video" && item.url) {
      return `<video controls muted playsinline preload="metadata" src="${escapeHtml(item.url)}"></video>`;
    }
    if (item.content) {
      return `<pre class="vault-copy">${escapeHtml(item.content)}</pre>`;
    }
    if (item.url) {
      return `<p class="vault-copy">${escapeHtml(item.url)}</p>`;
    }
    return "";
  }

  function vaultCard(item) {
    const tags = (item.tags || []).map((tag) => `<span class="platform-chip">${escapeHtml(tag)}</span>`).join("");
    const canDownload = (item.asset_type === "image" || item.asset_type === "video") && item.url;
    const canOpen = Boolean(item.url);

    return `<article class="mission-card vault-card">
      <div class="mission-meta">
        <span>${escapeHtml(item.brand)}</span>
        <span class="vault-type-badge">${escapeHtml(item.asset_type)}</span>
      </div>
      <h4>${escapeHtml(item.title)}</h4>
      ${vaultPreview(item)}
      ${tags ? `<div class="mission-meta">${tags}</div>` : ""}
      <div class="vault-card-actions">
        <button type="button" data-vault-copy="${escapeHtml(item.id)}">Copy</button>
        ${canDownload ? `<button type="button" data-vault-download="${escapeHtml(item.id)}">Download</button>` : ""}
        ${canOpen ? `<button type="button" data-vault-open="${escapeHtml(item.id)}">Open</button>` : ""}
        <button type="button" data-vault-delete="${escapeHtml(item.id)}">Delete</button>
      </div>
    </article>`;
  }

  function renderVaultFilters() {
    const filters = document.getElementById("vault-filters");
    const options = document.getElementById("vault-brand-options");
    if (filters) {
      const pills = [
        `<button type="button" class="vault-filter${vaultBrandFilter ? "" : " active"}" data-vault-brand="">All</button>`,
        ...vaultBrands.map((entry) => {
          const active = vaultBrandFilter === entry.brand ? " active" : "";
          return `<button type="button" class="vault-filter${active}" data-vault-brand="${escapeHtml(entry.brand)}">${escapeHtml(entry.brand)} (${entry.count})</button>`;
        })
      ];
      filters.innerHTML = pills.join("");
    }
    if (options) {
      options.innerHTML = vaultBrands
        .map((entry) => `<option value="${escapeHtml(entry.brand)}"></option>`)
        .join("");
    }
  }

  function renderBrandVault() {
    renderVaultFilters();
    const list = document.getElementById("vault-list");
    const note = document.getElementById("vault-note");
    if (!list) {
      return;
    }

    if (!getToken()) {
      list.innerHTML = emptyState("Unlock the owner session to load the Brand Vault.");
      if (note) note.textContent = "Unlock the owner session, then open a brand folder to copy, download, or add assets.";
      return;
    }

    if (note && /unlock the owner session/i.test(note.textContent || "")) {
      note.textContent = "Copy captions and DM scripts, download media, or add a new brand asset from your phone.";
    }

    const visible = vaultBrandFilter
      ? vaultItems.filter((item) => item.brand === vaultBrandFilter)
      : vaultItems;
    list.innerHTML = visible.length
      ? visible.map((item) => vaultCard(item)).join("")
      : emptyState(vaultItems.length ? "No assets in this brand folder yet." : "No vault assets yet. Add a logo, caption, or script to begin.");

    list.querySelectorAll(".vault-preview-image").forEach((image) => {
      image.addEventListener("error", () => {
        const fallback = document.createElement("p");
        fallback.className = "vault-copy";
        fallback.textContent = image.getAttribute("src") || "Image preview unavailable.";
        image.replaceWith(fallback);
      });
    });
  }

  async function loadBrandVault() {
    if (!getToken()) {
      vaultItems = [];
      vaultBrands = [];
      renderBrandVault();
      return [];
    }

    const response = await fetch("/api/merchant/vault", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      vaultItems = [];
      vaultBrands = [];
      renderBrandVault();
      return [];
    }

    const data = await response.json();
    if (!response.ok) {
      const note = document.getElementById("vault-note");
      if (note) note.textContent = data.error || "Unable to load the Brand Vault.";
      return [];
    }

    vaultItems = data.items || [];
    vaultBrands = data.brands || [];
    renderBrandVault();
    return vaultItems;
  }

  async function saveVaultItem(event) {
    event.preventDefault();
    const note = document.getElementById("vault-note");
    if (!getToken()) {
      if (note) note.textContent = "Unlock the owner session before adding a vault asset.";
      return;
    }

    const brand = document.getElementById("vault-brand")?.value.trim() || "";
    const title = document.getElementById("vault-title")?.value.trim() || "";
    const assetType = document.getElementById("vault-asset-type")?.value || "image";
    const url = document.getElementById("vault-url")?.value.trim() || "";
    const content = document.getElementById("vault-content")?.value.trim() || "";
    const tags = (document.getElementById("vault-tags")?.value || "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean);

    try {
      const response = await fetch("/api/merchant/vault", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          brand,
          title,
          asset_type: assetType,
          url,
          content,
          tags
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to save the vault asset.");
      }
      document.getElementById("vault-add-form")?.reset();
      document.getElementById("vault-add-form")?.classList.add("hidden");
      if (note) note.textContent = `Saved ${data.item.title} to ${data.item.brand}.`;
      await loadBrandVault();
    } catch (error) {
      if (note) note.textContent = error.message;
    }
  }

  async function copyVaultItem(id, button) {
    const item = vaultItems.find((entry) => entry.id === id);
    const note = document.getElementById("vault-note");
    if (!item) {
      return;
    }
    const text = vaultCopyValue(item);
    try {
      await navigator.clipboard.writeText(text);
      if (button) {
        const original = button.textContent;
        button.textContent = "Copied!";
        button.classList.add("is-copied");
        window.setTimeout(() => {
          button.textContent = original;
          button.classList.remove("is-copied");
        }, 1400);
      }
      if (note) note.textContent = "Copied to clipboard.";
    } catch {
      if (note) note.textContent = text;
    }
  }

  async function downloadVaultItem(id) {
    const item = vaultItems.find((entry) => entry.id === id);
    const note = document.getElementById("vault-note");
    if (!item?.url) {
      return;
    }

    const fallbackName = item.asset_type === "video" ? `${item.id}.mp4` : `${item.id}.jpg`;
    try {
      const response = await fetch(item.url);
      if (!response.ok) {
        throw new Error("Download failed.");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fallbackName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      if (note) note.textContent = `Downloaded ${item.title}.`;
    } catch {
      const link = document.createElement("a");
      link.href = item.url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      document.body.appendChild(link);
      link.click();
      link.remove();
      if (note) note.textContent = "Opened the asset in a new tab so you can save it.";
    }
  }

  function openVaultItem(id) {
    const item = vaultItems.find((entry) => entry.id === id);
    if (item?.url) {
      window.open(item.url, "_blank", "noopener,noreferrer");
    }
  }

  async function deleteVaultItem(id) {
    const item = vaultItems.find((entry) => entry.id === id);
    const note = document.getElementById("vault-note");
    if (!item) {
      return;
    }
    if (!window.confirm(`Delete "${item.title}" from ${item.brand}?`)) {
      return;
    }

    try {
      const response = await fetch(`/api/merchant/vault/${encodeURIComponent(id)}`, {
        method: "DELETE",
        credentials: "same-origin",
        headers: authHeaders()
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to delete the vault asset.");
      }
      if (note) note.textContent = `Deleted ${item.title}.`;
      await loadBrandVault();
    } catch (error) {
      if (note) note.textContent = error.message;
    }
  }

  async function loadContentQueue() {
    if (!getToken()) {
      contentPosts = [];
      contentSummary = { total: 0, queued: 0, ready: 0, scheduled: 0, posted: 0, custom: 0 };
      renderContentQueue();
      return [];
    }

    const response = await fetch("/api/merchant/content", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      contentPosts = [];
      renderContentQueue();
      return [];
    }

    const data = await response.json();
    if (!response.ok) {
      const note = document.getElementById("content-note");
      if (note) note.textContent = data.error || "Unable to load the content queue.";
      return [];
    }

    contentPosts = data.posts || [];
    contentSummary = data.summary || contentSummary;
    socialDispatchConfigured = data.social_dispatch_configured === true;
    renderContentQueue();
    return contentPosts;
  }

  function setDispatchFeedback(message, isError = false) {
    const feedback = document.getElementById("content-dispatch-feedback");
    if (feedback) {
      feedback.textContent = message;
      feedback.classList.toggle("is-error", Boolean(isError));
    }
  }

  async function toggleContentReady(id, triggerButton) {
    if (!getToken()) {
      setDispatchFeedback("Unlock the owner session before marking posts ready.", true);
      return;
    }

    const post = contentPosts.find((item) => item.id === id);
    if (!post) {
      return;
    }

    const nextStatus = post.status === "ready" ? "queued" : "ready";
    if (triggerButton) {
      triggerButton.disabled = true;
    }

    try {
      await updateContentPost(id, { status: nextStatus });
      setDispatchFeedback(
        nextStatus === "ready"
          ? "Post marked ready."
          : "Post moved back to queued."
      );
    } catch (error) {
      setDispatchFeedback(error.message || "Unable to update ready status.", true);
      if (triggerButton && triggerButton.isConnected) {
        triggerButton.disabled = false;
      }
    }
  }

  async function loadReadyPostsForDispatch() {
    const response = await fetch("/api/merchant/content?status=ready&limit=100", {
      method: "GET",
      credentials: "same-origin",
      headers: authHeaders()
    });

    if (response.status === 401) {
      setToken("");
      contentPosts = [];
      renderContentQueue();
      throw new Error("Owner session expired. Unlock again to dispatch ready posts.");
    }

    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Unable to load ready posts.");
    }

    return data.posts || [];
  }

  async function dispatchReadyPosts() {
    const button = document.getElementById("content-dispatch-ready-btn");
    if (!getToken()) {
      setDispatchFeedback("Unlock the owner session before dispatching ready posts.", true);
      return;
    }

    if (button) {
      button.disabled = true;
      button.dataset.dispatching = "true";
    }

    try {
      const readyPosts = await loadReadyPostsForDispatch();
      const total = readyPosts.length;
      if (!total) {
        setDispatchFeedback("Tap Mark Ready on at least one post first.", true);
        return;
      }

      let dispatched = 0;
      let failed = 0;
      let lastMessage = "";
      let configured = socialDispatchConfigured;

      for (let index = 0; index < readyPosts.length; index += 1) {
        if (button) {
          button.textContent = `Dispatching ${index + 1}/${total}...`;
        }

        const post = readyPosts[index];
        const response = await fetch(`/api/merchant/content/${encodeURIComponent(post.id)}/dispatch`, {
          method: "POST",
          credentials: "same-origin",
          headers: authHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({})
        });

        if (response.status === 401) {
          setToken("");
          contentPosts = [];
          renderContentQueue();
          setDispatchFeedback("Owner session expired. Unlock again to dispatch ready posts.", true);
          return;
        }

        const data = await response.json();
        configured = data.configured === true;
        lastMessage = data.message || data.error || lastMessage;
        if (response.ok && data.success !== false) {
          dispatched += 1;
        } else {
          failed += 1;
        }
      }

      await loadContentQueue();

      if (failed && !dispatched) {
        setDispatchFeedback(lastMessage || "Unable to dispatch the ready posts.", true);
        return;
      }

      if (!configured) {
        setDispatchFeedback(
          lastMessage || `Make is not connected yet. ${dispatched} post(s) marked ready.`
        );
        return;
      }

      if (failed) {
        setDispatchFeedback(
          `Dispatched ${dispatched} ready post(s) to Make. ${failed} failed.`,
          true
        );
        return;
      }

      setDispatchFeedback(`Dispatched ${dispatched} ready post(s) to Make.`);
    } catch (error) {
      setDispatchFeedback(error.message || "Unable to dispatch ready posts.", true);
    } finally {
      if (button) {
        button.disabled = false;
        button.dataset.dispatching = "false";
        renderDispatchReadyButton();
      }
    }
  }

  async function seedUnspokenBank() {
    const note = document.getElementById("content-note");
    const button = document.getElementById("content-seed-btn");
    if (!getToken()) {
      if (note) note.textContent = "Unlock the owner session before loading the 60-post bank.";
      return;
    }
    if (button) button.disabled = true;
    try {
      const response = await fetch("/api/merchant/content/seed-unspoken", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({})
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to load the 60-post bank.");
      }
      if (note) {
        note.textContent = `Bank ready. Inserted ${data.inserted}, skipped ${data.skipped}, total ${data.total}.`;
      }
      await loadContentQueue();
    } catch (error) {
      if (note) note.textContent = error.message;
    } finally {
      if (button) button.disabled = false;
    }
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight) {
    const words = String(text || "").split(/\s+/);
    const lines = [];
    let current = "";
    for (const word of words) {
      const trial = current ? `${current} ${word}` : word;
      if (ctx.measureText(trial).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = trial;
      }
    }
    if (current) lines.push(current);
    const startY = y - ((lines.length - 1) * lineHeight) / 2;
    lines.forEach((line, index) => {
      ctx.fillText(line, x, startY + index * lineHeight);
    });
    return lines.length;
  }

  function drawQuoteCard(post) {
    const canvas = document.getElementById("content-preview-canvas");
    if (!canvas || !post) {
      return null;
    }
    const ctx = canvas.getContext("2d");
    const width = 1080;
    const height = 1440;
    canvas.width = width;
    canvas.height = height;

    ctx.fillStyle = "#0B0B0D";
    ctx.fillRect(0, 0, width, height);

    const glow = ctx.createLinearGradient(post.theme_style === "amber" ? width : 0, 0, post.theme_style === "amber" ? width - 140 : 140, 0);
    if (post.theme_style === "amber") {
      glow.addColorStop(0, "rgba(196, 132, 62, 0)");
      glow.addColorStop(1, "rgba(196, 132, 62, 0.22)");
    } else {
      glow.addColorStop(0, "rgba(198, 206, 214, 0.22)");
      glow.addColorStop(1, "rgba(198, 206, 214, 0)");
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    ctx.fillStyle = "#E8E4DC";
    ctx.font = "64px Georgia, 'Times New Roman', serif";
    ctx.textAlign = "center";
    wrapCanvasText(ctx, post.quote_text, width / 2, 640, 820, 82);

    ctx.strokeStyle = post.theme_style === "amber" ? "rgba(215, 161, 90, 0.7)" : "rgba(197, 205, 214, 0.7)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(340, 980);
    ctx.lineTo(740, 980);
    ctx.stroke();

    ctx.fillStyle = "#C8C2B8";
    ctx.font = "28px Georgia, 'Times New Roman', serif";
    ctx.fillText("FACES OF THE UNSPOKEN", width / 2, 1280);
    return canvas;
  }

  function openPreviewModal(post) {
    previewPost = post;
    const modal = document.getElementById("content-preview-modal");
    if (modal) modal.classList.remove("hidden");
    drawQuoteCard(post);
  }

  function closePreviewModal() {
    const modal = document.getElementById("content-preview-modal");
    if (modal) modal.classList.add("hidden");
    previewPost = null;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function downloadPreviewPng() {
    const canvas = drawQuoteCard(previewPost);
    const note = document.getElementById("content-preview-note");
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) {
        if (note) note.textContent = "PNG export is unavailable in this browser.";
        return;
      }
      downloadBlob(blob, "faces-of-the-unspoken-card.png");
    }, "image/png");
  }

  async function exportPreviewVideo() {
    const canvas = drawQuoteCard(previewPost);
    const note = document.getElementById("content-preview-note");
    if (!canvas) return;
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      if (note) note.textContent = "This browser cannot export video. Download the PNG instead.";
      return;
    }

    const stream = canvas.captureStream(30);
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : MediaRecorder.isTypeSupported("video/webm")
        ? "video/webm"
        : "";
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size) chunks.push(event.data);
    };
    const finished = new Promise((resolve) => {
      recorder.onstop = resolve;
    });
    recorder.start();
    if (note) note.textContent = "Recording a 6-second loop...";
    await new Promise((resolve) => setTimeout(resolve, 6000));
    recorder.stop();
    await finished;
    const blob = new Blob(chunks, { type: recorder.mimeType || "video/webm" });
    downloadBlob(blob, "faces-of-the-unspoken-loop.webm");
    if (note) note.textContent = "6-second loop exported.";
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ""));
      reader.onerror = () => reject(new Error("Unable to read the selected file."));
      reader.readAsDataURL(file);
    });
  }

  async function handleCustomFile(file) {
    const preview = document.getElementById("content-file-preview");
    const note = document.getElementById("content-file-note");
    customMediaDataUrl = "";
    customMediaKind = "quote_card";
    if (customObjectUrl) {
      URL.revokeObjectURL(customObjectUrl);
      customObjectUrl = "";
    }
    if (!file || !preview) {
      if (preview) preview.classList.add("hidden");
      return;
    }

    customObjectUrl = URL.createObjectURL(file);
    preview.classList.remove("hidden");
    if (file.type.startsWith("video/")) {
      customMediaKind = "video";
      preview.innerHTML = `<video src="${customObjectUrl}" controls playsinline></video>`;
      if (note) note.textContent = "Video stays local for preview. Paste a media URL if you want it saved with the post.";
      return;
    }

    customMediaKind = "image";
    preview.innerHTML = `<img src="${customObjectUrl}" alt="Selected custom media preview">`;
    if (file.size <= 512 * 1024) {
      customMediaDataUrl = await readFileAsDataUrl(file);
      if (note) note.textContent = "Image is small enough to store as a preview with this post.";
    } else if (note) {
      note.textContent = "Image is larger than 512KB, so only a local preview is kept. Paste a media URL to save it.";
    }
  }

  async function saveCustomPost(event) {
    event.preventDefault();
    const note = document.getElementById("content-note");
    if (!getToken()) {
      if (note) note.textContent = "Unlock the owner session before adding a custom post.";
      return;
    }

    const quote = document.getElementById("content-quote")?.value.trim() || "";
    const caption = document.getElementById("content-caption")?.value.trim() || "";
    const slot = document.getElementById("content-slot")?.value || "custom";
    const theme = document.getElementById("content-theme")?.value || (slot === "evening" ? "amber" : "silver");
    const hashtags = document.getElementById("content-hashtags")?.value.trim() || "";
    const mediaUrlField = document.getElementById("content-media-url")?.value.trim() || "";
    const platforms = [...document.querySelectorAll('#content-custom-form input[name="platform"]:checked')].map((input) => input.value);

    try {
      const response = await fetch("/api/merchant/content", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({
          quote_text: quote,
          caption,
          slot,
          theme_style: theme,
          hashtags,
          platforms,
          media_url: mediaUrlField || customMediaDataUrl,
          media_kind: mediaUrlField || customMediaDataUrl ? customMediaKind : "quote_card"
        })
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Unable to save the custom post.");
      }
      document.getElementById("content-custom-form")?.reset();
      customMediaDataUrl = "";
      customMediaKind = "quote_card";
      const preview = document.getElementById("content-file-preview");
      if (preview) {
        preview.classList.add("hidden");
        preview.innerHTML = "";
      }
      if (note) note.textContent = "Custom post saved to the queue.";
      document.getElementById("content-custom-form")?.classList.add("hidden");
      await loadContentQueue();
    } catch (error) {
      if (note) note.textContent = error.message;
    }
  }

  async function updateContentPost(id, patch) {
    const response = await fetch(`/api/merchant/content/${encodeURIComponent(id)}`, {
      method: "PATCH",
      credentials: "same-origin",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(patch)
    });
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || "Content update failed.");
    }
    await loadContentQueue();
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
      opportunities = [];
      contentPosts = [];
      vaultItems = [];
      vaultBrands = [];
      renderMissionPanels();
      renderDefenseFeed();
      renderMerchantPanel();
      renderContentQueue();
      renderBrandVault();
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

  if (merchantForm) {
    merchantForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const focus = merchantFocus ? merchantFocus.value.trim() : "";
      const budgetTier = merchantBudget ? merchantBudget.value : "$0 bootstrap";
      const goal = merchantGoal ? merchantGoal.value.trim() : "";
      if (!focus || !goal) {
        if (merchantNote) merchantNote.textContent = "Focus and goal are required.";
        return;
      }
      await generateOpportunity(focus, budgetTier, goal);
    });
  }

  document.querySelectorAll("[data-merchant-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      showMerchantTab(button.dataset.merchantTab);
    });
  });

  document.querySelectorAll("[data-content-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      contentFilter = button.dataset.contentFilter;
      document.querySelectorAll("[data-content-filter]").forEach((pill) => {
        pill.classList.toggle("active", pill.dataset.contentFilter === contentFilter);
      });
      renderContentQueue();
    });
  });

  const seedButton = document.getElementById("content-seed-btn");
  if (seedButton) {
    seedButton.addEventListener("click", seedUnspokenBank);
  }

  const dispatchReadyButton = document.getElementById("content-dispatch-ready-btn");
  if (dispatchReadyButton) {
    dispatchReadyButton.addEventListener("click", dispatchReadyPosts);
  }

  const customToggle = document.getElementById("content-custom-toggle");
  if (customToggle) {
    customToggle.addEventListener("click", () => {
      document.getElementById("content-custom-form")?.classList.toggle("hidden");
    });
  }

  const vaultAddToggle = document.getElementById("vault-add-toggle");
  if (vaultAddToggle) {
    vaultAddToggle.addEventListener("click", () => {
      document.getElementById("vault-add-form")?.classList.toggle("hidden");
    });
  }

  const vaultAddForm = document.getElementById("vault-add-form");
  if (vaultAddForm) {
    vaultAddForm.addEventListener("submit", saveVaultItem);
  }

  document.getElementById("vault-filters")?.addEventListener("click", (event) => {
    const pill = event.target.closest("[data-vault-brand]");
    if (!pill) {
      return;
    }
    vaultBrandFilter = pill.dataset.vaultBrand || "";
    renderBrandVault();
  });

  const customForm = document.getElementById("content-custom-form");
  if (customForm) {
    customForm.addEventListener("submit", saveCustomPost);
  }

  const customFile = document.getElementById("content-media-file");
  if (customFile) {
    customFile.addEventListener("change", async () => {
      await handleCustomFile(customFile.files && customFile.files[0]);
    });
  }

  const customSlot = document.getElementById("content-slot");
  if (customSlot) {
    customSlot.addEventListener("change", () => {
      const theme = document.getElementById("content-theme");
      if (!theme) return;
      if (customSlot.value === "evening") theme.value = "amber";
      if (customSlot.value === "morning") theme.value = "silver";
    });
  }

  document.getElementById("content-preview-close")?.addEventListener("click", closePreviewModal);
  document.getElementById("content-download-png")?.addEventListener("click", downloadPreviewPng);
  document.getElementById("content-export-video")?.addEventListener("click", exportPreviewVideo);

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-mission-id][data-status]");
    if (button) {
      try {
        await updateMissionStatus(button.dataset.missionId, button.dataset.status);
      } catch (error) {
        setStatus(error.message);
      }
      return;
    }

    const copyButton = event.target.closest("[data-copy-caption]");
    if (copyButton) {
      const post = contentPosts.find((item) => item.id === copyButton.dataset.copyCaption);
      const note = document.getElementById("content-note");
      if (!post) return;
      const text = [post.caption, post.hashtags].filter(Boolean).join("\n\n");
      try {
        await navigator.clipboard.writeText(text);
        if (note) note.textContent = "Caption copied.";
      } catch {
        if (note) note.textContent = text;
      }
      return;
    }

    const readyToggle = event.target.closest("[data-toggle-ready]");
    if (readyToggle) {
      await toggleContentReady(readyToggle.dataset.toggleReady, readyToggle);
      return;
    }

    const postedButton = event.target.closest("[data-mark-posted]");
    if (postedButton) {
      try {
        await updateContentPost(postedButton.dataset.markPosted, { status: "posted" });
      } catch (error) {
        const note = document.getElementById("content-note");
        if (note) note.textContent = error.message;
      }
      return;
    }

    const previewButton = event.target.closest("[data-preview-card]");
    if (previewButton) {
      const post = contentPosts.find((item) => item.id === previewButton.dataset.previewCard);
      if (post) openPreviewModal(post);
      return;
    }

    const vaultCopyButton = event.target.closest("[data-vault-copy]");
    if (vaultCopyButton) {
      await copyVaultItem(vaultCopyButton.dataset.vaultCopy, vaultCopyButton);
      return;
    }

    const vaultDownloadButton = event.target.closest("[data-vault-download]");
    if (vaultDownloadButton) {
      await downloadVaultItem(vaultDownloadButton.dataset.vaultDownload);
      return;
    }

    const vaultOpenButton = event.target.closest("[data-vault-open]");
    if (vaultOpenButton) {
      openVaultItem(vaultOpenButton.dataset.vaultOpen);
      return;
    }

    const vaultDeleteButton = event.target.closest("[data-vault-delete]");
    if (vaultDeleteButton) {
      await deleteVaultItem(vaultDeleteButton.dataset.vaultDelete);
    }
  });

  document.addEventListener("change", async (event) => {
    const select = event.target.closest("[data-opportunity-id]");
    if (select) {
      try {
        await updateOpportunityStatus(select.dataset.opportunityId, select.value);
      } catch (error) {
        if (merchantNote) merchantNote.textContent = error.message;
      }
      return;
    }

    const contentSelect = event.target.closest("[data-content-id]");
    if (contentSelect) {
      try {
        await updateContentPost(contentSelect.dataset.contentId, { status: contentSelect.value });
      } catch (error) {
        const note = document.getElementById("content-note");
        if (note) note.textContent = error.message;
      }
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
  renderMerchantPanel();
  renderContentQueue();
  renderBrandVault();
  checkRangerStatus();
  refreshPrivateData();
});
