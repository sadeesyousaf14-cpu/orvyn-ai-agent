(() => {
  const API_BASE = "http://127.0.0.1:8000";
  const MODE_STORAGE_KEY = "orvyn_workspace_mode";
  const SESSION_STORAGE_KEY = "orvyn_active_session_id";
  const HITL_DECISIONS_KEY = "orvyn_hitl_decisions";

  function createSessionId() {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    return `sess_${Date.now()}_${Math.random().toString(16).slice(2, 10)}`;
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  const savedMode = (() => {
    try {
      return localStorage.getItem(MODE_STORAGE_KEY) === "business" ? "business" : "personal";
    } catch {
      return "personal";
    }
  })();

  const savedSessionId = (() => {
    try {
      const existing = (localStorage.getItem(SESSION_STORAGE_KEY) || "").trim();
      if (existing) return existing;
      const fresh = createSessionId();
      localStorage.setItem(SESSION_STORAGE_KEY, fresh);
      return fresh;
    } catch {
      return createSessionId();
    }
  })();

  const state = {
    mode: savedMode, // "personal" | "business"
    sessionId: savedSessionId,
    activeTools: new Set(),
    activeStep: 0,
    activeNode: "Inbox",
    isSending: false,
    requestGeneration: 0,
  };

  function loadHitlDecisions() {
    try {
      const raw = localStorage.getItem(HITL_DECISIONS_KEY);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveHitlDecision(approvalId, statusText) {
    if (!approvalId) return;
    try {
      const current = loadHitlDecisions();
      current[String(approvalId)] = {
        statusText,
        updatedAt: Date.now(),
      };
      localStorage.setItem(HITL_DECISIONS_KEY, JSON.stringify(current));
    } catch {
      // ignore storage restrictions
    }
  }

  function persistSessionId(nextSessionId) {
    const clean = (nextSessionId || "").trim();
    if (!clean) return;
    state.sessionId = clean;
    try {
      localStorage.setItem(SESSION_STORAGE_KEY, clean);
    } catch {
      // ignore storage restrictions
    }
  }

  function getModeThreshold() {
    return state.mode === "personal" ? 50 : 500;
  }

  function extractAmountFromPrompt(prompt) {
    const match = String(prompt || "").match(/(?:\$|€)?\s*(\d+(?:[.,]\d{1,2})?)\s*(?:\$|€|eur|usd)?/i);
    if (!match) return null;
    const num = Number(match[1].replace(",", "."));
    return Number.isFinite(num) ? num : null;
  }

  const stepData = {
    business: [
      {
        badge: "Step 01 · Rule Setup",
        title: "“Auto-approve refunds under $100, pause & notify me above $500.”",
        rows: [
          ["Trigger", "Refund or wrong-order report"],
          ["Threshold", "> $500.00 requires sign-off"],
          ["Channel", "Mobile + Web Inbox"],
        ],
      },
      {
        badge: "Step 02 · Scoped Access",
        title: "Read orders and draft replies while holding external sends.",
        rows: [
          ["Permissions", "Read-only order & ticket lookup"],
          ["Draft mode", "External replies staged for review"],
          ["Scope", "Revocable per integration"],
        ],
      },
      {
        badge: "Step 03 · One-Tap Sign-Off",
        title: "Review context once, approve or decline, log everything.",
        rows: [
          ["Pause state", "Holds execution until decision"],
          ["Audit log", "Timestamped actor & payload"],
          ["Fallback", "Safe non-destructive hold"],
        ],
      },
    ],
    personal: [
      {
        badge: "Step 01 · Personal Rules",
        title: "“Draft replies quietly, pause anything over 50 € or external commitments.”",
        rows: [
          ["Trigger", "Spend limit, invite, or message draft"],
          ["Threshold", "> 50 € or external send needs approval"],
          ["Focus", "Fewer interruptions during deep blocks"],
        ],
      },
      {
        badge: "Step 02 · Calm Context",
        title: "Pulls only what matters today without feed noise.",
        rows: [
          ["Daily view", "Top priorities & open commitments"],
          ["Drafts", "Prepared clearly, never auto-sent"],
          ["Privacy", "Personal boundaries stay intact"],
        ],
      },
      {
        badge: "Step 03 · Clean Sign-Off",
        title: "Approve or drop in one tap and stay in control.",
        rows: [
          ["Pause state", "Stops accidental commitments"],
          ["History", "Clear record of decisions"],
          ["Pace", "Built for steady daily execution"],
        ],
      },
    ],
  };

  const nodeScopes = {
    business: {
      Inbox: "<strong>Inbox:</strong> Read threads · Draft replies · Never sends external emails without approval.",
      Orders: "<strong>Orders:</strong> Read order & shipment status · Stages updates until approved.",
      Billing: "<strong>Billing:</strong> Checks refund eligibility · Pauses payouts above your cap.",
      CRM: "<strong>CRM:</strong> Reads customer context · Logs verified summaries only.",
      Webhooks: "<strong>Webhooks:</strong> Signed outbound payloads · Held behind threshold rules.",
      Docs: "<strong>Docs:</strong> Reads SOPs & return policies to ground every draft.",
    },
    personal: {
      Inbox: "<strong>Inbox:</strong> Sorts messages & drafts replies · Never sends without your go-ahead.",
      Orders: "<strong>Orders:</strong> Tracks personal deliveries & returns · Flags delays early.",
      Billing: "<strong>Billing:</strong> Watches subscriptions & spend limits · Alerts before charges.",
      CRM: "<strong>Contacts:</strong> Keeps follow-ups calm & organized · No automated outreach.",
      Webhooks: "<strong>Automations:</strong> Runs personal routines · Pauses on sensitive actions.",
      Docs: "<strong>Notes:</strong> Uses your personal notes & plans to keep priorities aligned.",
    },
  };

  const hitlPresets = {
    business: {
      policy: "Refund amount ($640.00) exceeds your $500.00 automatic approval threshold.",
      evidence: "Carrier damage scan and order history attached automatically.",
      threshold: "Threshold > $500",
      title: "Refund $640.00 for Order #4821?",
    },
    personal: {
      policy: "Annual software renewal (149,00 €) exceeds your 50,00 € personal auto-cap.",
      evidence: "Renewal date in 3 days and last 6 months of usage attached.",
      threshold: "Threshold > 50 €",
      title: "Approve 149,00 € renewal for Cloud Suite?",
    },
  };

  // DOM Elements
  const modeButtons = document.querySelectorAll(".orvyn-mode-btn");
  const heroInner = document.getElementById("orvynHeroCopy");
  const heroBadgeTag = document.getElementById("heroBadgeTag");
  const heroBadgeSub = document.getElementById("heroBadgeSub");
  const heroTitle = document.getElementById("heroTitle");
  const heroSubtitle = document.getElementById("heroSubtitle");
  const messageInput = document.getElementById("message-input");
  const sendButton = document.getElementById("send-button");
  const chips = document.querySelectorAll(".orvyn-chip");
  const chatForm = document.getElementById("chat-form");
  const chatMessages = document.getElementById("chat-messages");
  const newChatBtn = document.getElementById("new-chat-btn");
  const modelSelect = document.getElementById("model-select");
  const statusEl = document.getElementById("agent-status");
  const approvalButtons = document.querySelectorAll("[data-approval]");

  const businessPricingGrid = document.getElementById("businessPricingGrid");
  const personalPricingGrid = document.getElementById("personalPricingGrid");
  const businessBillingToggle = document.getElementById("businessBillingToggle");
  const billingToggle = document.getElementById("billing-toggle");
  const pricingBadge = document.getElementById("pricingBadge");
  const pricingTitle = document.getElementById("pricingTitle");
  const darkCtaTitle = document.getElementById("darkCtaTitle");
  const darkCtaDesc = document.getElementById("darkCtaDesc");

  const modal = document.getElementById("orvynModal");
  const modalTitle = document.getElementById("orvynModalTitle");
  const modalDesc = document.getElementById("orvynModalDesc");
  const modalEmailLabel = document.getElementById("modalEmailLabel");
  const modalCapLabel = document.getElementById("modalCapLabel");
  const modalForm = document.getElementById("orvynModalForm");
  const modalFeedback = document.getElementById("orvynModalFeedback");

  // Formatting & Chat Helpers
  function scrollChatToBottom() {
    if (!chatMessages) return;
    const prevBehavior = chatMessages.style.scrollBehavior;
    chatMessages.style.scrollBehavior = "auto";
    chatMessages.scrollTop = chatMessages.scrollHeight;
    requestAnimationFrame(() => {
      chatMessages.scrollTop = chatMessages.scrollHeight;
      chatMessages.style.scrollBehavior = prevBehavior;
    });
  }

  function extractCleanReply(data) {
    if (typeof data === "string") return data.trim();
    if (!data || typeof data !== "object") return "";
    const text = data.response ?? data.reply ?? data.message ?? data.text ?? "";
    return typeof text === "string" ? text.trim() : "";
  }

  function formatAgentText(raw) {
    const escaped = escapeHtml(raw);
    return escaped
      .replace(/^#{1,6}\s*/gm, "")
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*\*+/g, "")
      .replace(/\+\+/g, "")
      .replace(/^\s*[\*\-]\s+/gm, "• ")
      .replace(/\s+\+\s+/g, " ")
      .replace(/\n/g, "<br>");
  }

  function appendMessage(role, text) {
    if (!chatMessages || !text) return;
    const item = document.createElement("div");
    item.className = `orvyn-msg orvyn-msg--${role}`;
    item.style.overflowWrap = "anywhere";
    item.style.wordBreak = "break-word";

    if (role === "agent") {
      item.innerHTML = formatAgentText(text);
    } else {
      item.textContent = text;
    }

    chatMessages.appendChild(item);
    scrollChatToBottom();
  }

  function createAgentBubble(initialText = "Thinking...") {
    if (!chatMessages) return null;
    const item = document.createElement("div");
    item.className = "orvyn-msg orvyn-msg--agent";
    item.style.overflowWrap = "anywhere";
    item.style.wordBreak = "break-word";
    item.innerHTML = formatAgentText(initialText);
    chatMessages.appendChild(item);
    scrollChatToBottom();
    return item;
  }

  function setBubbleText(bubble, text) {
    if (!bubble || !chatMessages) return;
    bubble.innerHTML = formatAgentText(text);
    scrollChatToBottom();
  }

  function setSending(active) {
    state.isSending = active;
    if (sendButton) {
      sendButton.disabled = active;
      sendButton.style.opacity = active ? "0.55" : "1";
    }
  }

  // HITL Approval Card Helpers
  function appendApprovalCard({ runId, approvalId, prompt, amount, threshold, currency = "€" }) {
    if (!chatMessages || !runId || !approvalId) return;

    const card = document.createElement("div");
    card.className = "orvyn-msg orvyn-msg--agent orvyn-hitl-card";
    card.style.border = "1px solid rgba(15, 23, 42, 0.14)";
    card.style.borderRadius = "14px";
    card.style.padding = "12px 14px";
    card.style.marginTop = "8px";
    card.style.background = "#ffffff";
    card.style.textAlign = "left";
    card.style.maxWidth = "100%";

    const formattedAmount = typeof amount === "number" ? amount.toFixed(2) : escapeHtml(amount ?? "");
    card.innerHTML = `
      <div style="font-size:12px;opacity:0.75;margin-bottom:4px;text-align:left;">
        Guardrail Pause · Approval #${escapeHtml(approvalId)} (${escapeHtml(currency)}${formattedAmount} &gt; ${escapeHtml(currency)}${escapeHtml(threshold)})
      </div>
      <div style="font-weight:600;margin-bottom:8px;text-align:left;">
        Sign-off required for: "${escapeHtml(prompt || "")}"
      </div>
      <div class="orvyn-hitl-actions" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
        <button type="button" data-hitl-action="approve">Approve</button>
        <button type="button" data-hitl-action="decline">Decline</button>
        <span data-hitl-status style="font-size:12px;opacity:0.8;"></span>
      </div>
    `;

    const approveBtn = card.querySelector('[data-hitl-action="approve"]');
    const declineBtn = card.querySelector('[data-hitl-action="decline"]');
    const statusLabel = card.querySelector('[data-hitl-status]');
    let isLocked = false;

    [approveBtn, declineBtn].forEach((btn) => {
      if (!btn) return;
      btn.style.setProperty("padding", "5px 12px", "important");
      btn.style.setProperty("min-height", "0", "important");
      btn.style.setProperty("height", "auto", "important");
      btn.style.setProperty("width", "auto", "important");
      btn.style.setProperty("max-width", "fit-content", "important");
      btn.style.setProperty("flex", "0 0 auto", "important");
      btn.style.setProperty("border-radius", "8px", "important");
      btn.style.setProperty("font-size", "0.78rem", "important");
      btn.style.setProperty("line-height", "1.15", "important");
      btn.style.setProperty("font-weight", "600", "important");
      btn.style.setProperty("cursor", "pointer", "important");
    });

    const lockCardButtons = (text) => {
      isLocked = true;
      if (approveBtn) approveBtn.disabled = true;
      if (declineBtn) declineBtn.disabled = true;
      if (statusLabel && text) statusLabel.textContent = text;
    };

    const existingDecision = loadHitlDecisions()[String(approvalId)];
    if (existingDecision && existingDecision.statusText) {
      lockCardButtons(existingDecision.statusText);
    }

    const handleDecision = async (decision) => {
      if (isLocked) return;
      lockCardButtons("Updating...");

      const isReject = decision === "decline";
      const actor = state.mode === "personal" ? "Personal Owner" : "Operations Lead";

      try {
        await fetch(`${API_BASE}/approvals/${encodeURIComponent(approvalId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            operator: actor,
            note: "Decided in Orvyn chat thread",
          }),
        });

        const resumeRes = await fetch(`${API_BASE}/runs/${encodeURIComponent(runId)}/resume`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            approved_by: actor,
            reject: isReject,
          }),
        });

        const resumeData = resumeRes.ok ? await resumeRes.json() : null;

        if (isReject) {
          const msg = "Declined & blocked in audit log.";
          saveHitlDecision(approvalId, msg);
          lockCardButtons(msg);
          appendMessage("agent", `Action declined for Approval #${approvalId}. No external execution occurred.`);
        } else {
          const msg = "Approved & executed.";
          saveHitlDecision(approvalId, msg);
          lockCardButtons(msg);
          if (resumeData && resumeData.output_text) {
            appendMessage("agent", resumeData.output_text);
          } else {
            appendMessage("agent", `Approved #${approvalId} — run ${runId} completed.`);
          }
        }
      } catch {
        isLocked = false;
        if (approveBtn) approveBtn.disabled = false;
        if (declineBtn) declineBtn.disabled = false;
        if (statusLabel) statusLabel.textContent = "Error syncing decision.";
      }
    };

    approveBtn?.addEventListener("click", () => handleDecision("approve"));
    declineBtn?.addEventListener("click", () => handleDecision("decline"));

    chatMessages.appendChild(card);
    scrollChatToBottom();
    requestAnimationFrame(() => {
      card.scrollIntoView({ block: "nearest", behavior: "smooth" });
      chatMessages.scrollTop = chatMessages.scrollHeight;
    });
  }

  async function maybeAttachHitlCard(prompt, myGen) {
    const threshold = getModeThreshold();
    const currency = state.mode === "personal" ? "€" : "$";
    const parsedAmount = extractAmountFromPrompt(prompt);

    try {
      const res = await fetch(`${API_BASE}/runs/from-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: prompt,
          session_id: state.sessionId,
          mode: state.mode,
          model: modelSelect ? modelSelect.value : "auto",
          approval_threshold: threshold,
        }),
      });
      if (myGen !== state.requestGeneration) return;
      if (res.ok) {
        const data = await res.json();
        if (myGen !== state.requestGeneration) return;
        if (data && data.requires_approval) {
          appendApprovalCard({
            runId: data.run_id || `run_${Date.now()}`,
            approvalId: data.approval_id || `apr_${Date.now()}`,
            prompt,
            amount: data.amount ?? parsedAmount ?? threshold + 1,
            threshold: data.threshold ?? threshold,
            currency: data.currency || currency,
          });
          return;
        }
      }
    } catch {
      // Fallback greift unten bei überschrittenem Betrag
    }

    if (myGen !== state.requestGeneration) return;
    if (parsedAmount !== null && parsedAmount > threshold) {
      appendApprovalCard({
        runId: `run_local_${Date.now()}`,
        approvalId: `apr_local_${Date.now()}`,
        prompt,
        amount: parsedAmount,
        threshold,
        currency,
      });
    }
  }

  async function loadSessionHistory() {
    if (!chatMessages || !state.sessionId) return;
    try {
      const res = await fetch(`${API_BASE}/sessions/${encodeURIComponent(state.sessionId)}/messages`);
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.messages) ? data.messages : [];
      if (!list.length) return;
      chatMessages.innerHTML = "";
      list.forEach((msg) => {
        const role = msg.role === "user" ? "user" : "agent";
        appendMessage(role, msg.content || "");
      });
    } catch {
      // Backend offline or empty session: keep clean UI
    }
  }

  async function syncStaticApprovalState() {
    const feedback = document.getElementById("orvynApprovalFeedback");
    if (!feedback || !approvalButtons.length) return;
    try {
      const res = await fetch(`${API_BASE}/approvals`);
      if (!res.ok) return;
      const data = await res.json();
      const list = Array.isArray(data.approvals) ? data.approvals : [];
      const item = list.find((entry) => String(entry.approval_id) === "4821");
      if (item && item.status && item.status !== "pending") {
        const who = item.operator || "Operations Lead";
        const when = item.decided_at ? ` (${item.decided_at})` : "";
        feedback.textContent =
          item.status === "approved"
            ? `Approved: Approval #4821 logged on backend by ${who}${when}.`
            : `Declined: Approval #4821 blocked on backend by ${who}${when}.`;
      }
    } catch {
      // Backend offline: leave clean state
    }
  }

  // UI Renderers
  function renderStepPreview() {
    const list = stepData[state.mode] || stepData.personal;
    const current = list[state.activeStep] || list[0];
    const badge = document.getElementById("stepPreviewBadge");
    const title = document.getElementById("stepPreviewTitle");
    const rows = document.getElementById("stepPreviewRows");

    if (badge) badge.textContent = current.badge;
    if (title) title.textContent = current.title;
    if (rows) {
      rows.innerHTML = current.rows
        .map(([k, v]) => `<div class="orvyn-preview-row"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");
    }
  }

  function renderNodeScope() {
    const bar = document.getElementById("orvynHubScopeBar");
    if (!bar) return;
    const map = nodeScopes[state.mode] || nodeScopes.personal;
    bar.innerHTML = map[state.activeNode] || map.Inbox;
  }

  function renderHitlPreset() {
    const preset = hitlPresets[state.mode] || hitlPresets.personal;
    const policy = document.getElementById("hitlPolicyText");
    const evidence = document.getElementById("hitlEvidenceText");
    const threshold = document.getElementById("hitlThresholdTag");
    const title = document.getElementById("hitlPromptTitle");
    const feedback = document.getElementById("orvynApprovalFeedback");

    if (policy) policy.textContent = preset.policy;
    if (evidence) evidence.textContent = preset.evidence;
    if (threshold) threshold.textContent = preset.threshold;
    if (title) title.textContent = preset.title;
    if (feedback) feedback.textContent = "";
  }

  function applyWorkspaceMode(nextMode, options = { clearInput: false }) {
    const mode = nextMode === "business" ? "business" : "personal";
    const isPersonal = mode === "personal";

    state.mode = mode;
    document.body.dataset.workspaceMode = mode;

    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
    } catch {
      // ignore storage restrictions
    }

    modeButtons.forEach((btn) => {
      const active = btn.dataset.mode === mode;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    if (heroInner) {
      heroBadgeTag.textContent = isPersonal ? heroInner.dataset.personalBadge : heroInner.dataset.businessBadge;
      heroBadgeSub.textContent = isPersonal ? heroInner.dataset.personalBadgeSub : heroInner.dataset.businessBadgeSub;
      heroTitle.textContent = isPersonal ? heroInner.dataset.personalTitle : heroInner.dataset.businessTitle;
      heroSubtitle.textContent = isPersonal ? heroInner.dataset.personalSubtitle : heroInner.dataset.businessSubtitle;
    }

    if (messageInput) {
      if (options.clearInput) {
        messageInput.value = "";
      }
      messageInput.placeholder = isPersonal
        ? messageInput.dataset.personalPlaceholder
        : messageInput.dataset.businessPlaceholder;
    }

    chips.forEach((chip) => {
      const label = isPersonal ? chip.dataset.personalLabel : chip.dataset.businessLabel;
      const prompt = isPersonal ? chip.dataset.personalPrompt : chip.dataset.businessPrompt;
      if (label) chip.textContent = label;
      if (prompt) chip.dataset.prompt = prompt;
    });

    document.querySelectorAll("[data-business-only]").forEach((el) => {
      el.hidden = isPersonal;
    });

    document.querySelectorAll("[data-personal-only]").forEach((el) => {
      el.hidden = !isPersonal;
    });

    if (personalPricingGrid) personalPricingGrid.hidden = !isPersonal;
    if (businessPricingGrid) businessPricingGrid.hidden = isPersonal;
    if (businessBillingToggle) businessBillingToggle.hidden = isPersonal;

    if (pricingBadge) {
      pricingBadge.textContent = isPersonal ? "Personal pricing" : "Business pricing";
    }
    if (pricingTitle) {
      pricingTitle.textContent = isPersonal
        ? "Simple personal plans. Only what fits your everyday life."
        : "Start free. Scale when your workflows do.";
    }

    if (darkCtaTitle) {
      darkCtaTitle.textContent = isPersonal
        ? "Ready for a calmer, more intentional day?"
        : "Ready to hand off your first queue?";
    }
    if (darkCtaDesc) {
      darkCtaDesc.textContent = isPersonal
        ? "Set your personal limits once and keep control over every message and spend."
        : "Set your approval rules in two minutes and keep full control over every high-stakes action.";
    }

    if (modalEmailLabel) modalEmailLabel.textContent = isPersonal ? "Email" : "Work email";
    if (modalCapLabel) {
      modalCapLabel.textContent = isPersonal ? "Default approval cap (€)" : "Default approval cap ($)";
    }

    renderStepPreview();
    renderNodeScope();
    renderHitlPreset();
  }

  // Event Listeners
  modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.mode !== state.mode) {
        applyWorkspaceMode(btn.dataset.mode, { clearInput: true });
      }
    });
  });

  chips.forEach((chip) => {
    chip.addEventListener("click", () => {
      if (!messageInput) return;
      messageInput.value = chip.dataset.prompt || "";
      messageInput.focus();
    });
  });

  document.querySelectorAll(".orvyn-tool-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tool = btn.dataset.dockTool;
      if (!tool) return;
      if (state.activeTools.has(tool)) {
        state.activeTools.delete(tool);
        btn.classList.remove("is-active");
      } else {
        state.activeTools.add(tool);
        btn.classList.add("is-active");
      }
    });
  });

  const stepItems = document.querySelectorAll(".orvyn-step");
  stepItems.forEach((item, idx) => {
    item.addEventListener("click", () => {
      stepItems.forEach((s) => s.classList.remove("is-active"));
      item.classList.add("is-active");
      state.activeStep = idx;
      renderStepPreview();
    });
  });

  const hubNodes = document.querySelectorAll(".orvyn-hub-node");
  hubNodes.forEach((node) => {
    const selectNode = () => {
      hubNodes.forEach((n) => n.classList.remove("is-selected"));
      node.classList.add("is-selected");
      state.activeNode = node.textContent.trim();
      renderNodeScope();
    };
    node.addEventListener("click", selectNode);
    node.addEventListener("mouseenter", selectNode);
  });

  approvalButtons.forEach((btn) => {
    btn.addEventListener("click", async () => {
      const feedback = document.getElementById("orvynApprovalFeedback");
      const decision = btn.dataset.approval === "approve" ? "approve" : "decline";
      const operator = state.mode === "personal" ? "Personal Owner" : "Operations Lead";

      approvalButtons.forEach((b) => {
        b.disabled = true;
      });
      if (feedback) feedback.textContent = "Logging decision to backend...";

      try {
        const res = await fetch(`${API_BASE}/approvals/4821`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            operator,
            note: `Clicked in ${state.mode} HITL showcase`,
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        if (feedback) {
          feedback.textContent =
            data.audit_message ||
            (decision === "approve"
              ? "Approved and logged to audit trail."
              : "Declined. Action blocked and logged.");
        }
      } catch {
        if (feedback) {
          feedback.textContent =
            decision === "approve"
              ? "Approved and logged to audit trail (local demo)."
              : "Declined. Action blocked and logged (local demo).";
        }
      } finally {
        approvalButtons.forEach((b) => {
          b.disabled = false;
        });
      }
    });
  });

  if (billingToggle) {
    billingToggle.addEventListener("change", () => {
      const yearly = billingToggle.checked;
      businessPricingGrid?.querySelectorAll(".orvyn-price-card__amount").forEach((el) => {
        el.textContent = yearly ? el.dataset.yearly : el.dataset.monthly;
      });
      businessPricingGrid?.querySelectorAll("[data-billing-label]").forEach((el) => {
        el.textContent = yearly ? "billed yearly (-20%)" : "billed monthly";
      });
    });
  }

  document.querySelectorAll(".orvyn-faq__question").forEach((btn) => {
    btn.addEventListener("click", () => {
      const expanded = btn.getAttribute("aria-expanded") === "true";
      const answer = btn.nextElementSibling;
      const icon = btn.querySelector(".orvyn-faq__icon");
      btn.setAttribute("aria-expanded", String(!expanded));
      if (answer) answer.hidden = expanded;
      if (icon) icon.textContent = expanded ? "+" : "−";
    });
  });

  const navToggle = document.getElementById("orvynNavToggle");
  const mobileMenu = document.getElementById("orvynMobileMenu");
  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", () => {
      const open = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!open));
      mobileMenu.hidden = open;
    });
  }

  function openModal(kind, selectedPlan) {
    if (!modal) return;
    const isPersonal = state.mode === "personal";
    if (kind === "login") {
      modalTitle.textContent = "Log in to Orvyn";
      modalDesc.textContent = isPersonal
        ? "Access your personal routines, drafts, and approval log."
        : "Access your guarded operations workspace and approval inbox.";
    } else {
      modalTitle.textContent = selectedPlan
        ? `Start with ${selectedPlan}`
        : isPersonal
          ? "Start with Orvyn Personal"
          : "Get started with Orvyn";
      modalDesc.textContent = isPersonal
        ? "Set your personal guardrails and start with 0 € Free or upgrade anytime."
        : "Connect your workspace rules and test guarded agent workflows in minutes.";
    }
    if (modalFeedback) modalFeedback.textContent = "";
    modal.hidden = false;
  }

  function closeModal() {
    if (modal) modal.hidden = true;
  }

  document.querySelectorAll("[data-open-modal]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openModal(el.dataset.openModal, el.dataset.plan || "");
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });

  if (modalForm) {
    modalForm.addEventListener("submit", (e) => {
      e.preventDefault();
      if (modalFeedback) {
        modalFeedback.textContent = `Workspace initialized in ${state.mode.toUpperCase()} mode.`;
      }
    });
  }

  // Enter submits chat (Shift+Enter inserts newline)
  if (messageInput && chatForm) {
    messageInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        chatForm.requestSubmit();
      }
    });
  }

  // Chat submit with /chat/stream + /chat fallback + SQLite session persistence + HITL card
  if (chatForm && messageInput) {
    chatForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (state.isSending) return;

      const prompt = messageInput.value.trim();
      if (!prompt) return;

      state.requestGeneration += 1;
      const myGen = state.requestGeneration;

      appendMessage("user", prompt);
      messageInput.value = "";
      setSending(true);

      const agentBubble = createAgentBubble("Thinking...");
      let streamedText = "";

      const bodyPayload = JSON.stringify({
        message: prompt,
        session_id: state.sessionId,
        mode: state.mode,
        model: modelSelect ? modelSelect.value : "auto",
        tools: Array.from(state.activeTools),
      });

      try {
        const res = await fetch(`${API_BASE}/chat/stream`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: bodyPayload,
        });

        const headerSessionId = res.headers.get("X-Session-Id");
        if (headerSessionId) persistSessionId(headerSessionId);

        if (!res.ok || !res.body) {
          throw new Error("Stream endpoint unavailable");
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder("utf-8");

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (myGen !== state.requestGeneration) return;
          streamedText += decoder.decode(value, { stream: true });
          setBubbleText(agentBubble, streamedText || "Thinking...");
        }

        if (myGen !== state.requestGeneration) return;
        streamedText += decoder.decode();
        setBubbleText(agentBubble, streamedText.trim() || "No response returned.");
      } catch {
        if (myGen !== state.requestGeneration) return;
        try {
          const fallbackRes = await fetch(`${API_BASE}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: bodyPayload,
          });
          if (!fallbackRes.ok) throw new Error("HTTP error");
          const data = await fallbackRes.json();
          if (myGen !== state.requestGeneration) return;
          if (data && data.session_id) persistSessionId(data.session_id);
          const cleanReply = extractCleanReply(data);
          setBubbleText(agentBubble, cleanReply || "No response returned.");
        } catch {
          if (myGen !== state.requestGeneration) return;
          setBubbleText(
            agentBubble,
            `[${state.mode.toUpperCase()} · ${modelSelect ? modelSelect.value : "auto"}] Staged guarded plan for "${prompt}" — waiting for your sign-off before external execution.`
          );
        }
      } finally {
        if (myGen === state.requestGeneration) {
          await maybeAttachHitlCard(prompt, myGen);
          setSending(false);
        }
      }
    });
  }

  if (newChatBtn && chatMessages) {
    newChatBtn.addEventListener("click", () => {
      state.requestGeneration += 1;
      setSending(false);
      persistSessionId(createSessionId());
      chatMessages.innerHTML = "";
    });
  }

  // Backend health check
  async function checkBackend() {
    if (!statusEl) return;
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (!res.ok) throw new Error();
      statusEl.dataset.state = "online";
      statusEl.textContent = "Online :8000";
    } catch {
      statusEl.dataset.state = "offline";
      statusEl.textContent = "Demo mode (:8000 offline)";
    }
  }

  // Init
  checkBackend();
  applyWorkspaceMode(state.mode);
  loadSessionHistory();
  syncStaticApprovalState();
})();

