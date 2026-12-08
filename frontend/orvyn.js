/* ORVYN AI - FRONTEND CONTROLLER */
const API_BASE = "http://127.0.0.1:8000";

let isSending = false;
let currentApproval = {
  approval_id: "4821",
  run_id: null,
};

function setAgentStatus(text, state = "offline") {
  const statusEl = document.getElementById("agent-status");
  if (!statusEl) return;

  statusEl.textContent = text;
  statusEl.dataset.state = state;
  statusEl.classList.toggle("is-online", state === "online");
  statusEl.classList.toggle("is-offline", state === "offline");
}

async function fetchWithTimeout(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function checkAgentStatus() {
  setAgentStatus("Checking :8000...", "checking");

  try {
    const healthRes = await fetchWithTimeout(`${API_BASE}/health`);
    if (!healthRes.ok) {
      throw new Error(`HTTP ${healthRes.status}`);
    }

    let label = "Port 8000";
    try {
      const modelRes = await fetchWithTimeout(`${API_BASE}/model-status`);
      if (modelRes.ok) {
        const info = await modelRes.json();
        if (info?.provider) {
          label = info.mode ? `${info.provider} · ${info.mode}` : info.provider;
        }
      }
    } catch {
      // /model-status ist optional, /health steht bereits
    }

    setAgentStatus(`Online · ${label}`, "online");
  } catch {
    setAgentStatus("Offline · Start uvicorn :8000", "offline");
  }
}

function resizeInput() {
  const input = document.getElementById("message-input");
  if (!input) return;
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 160)}px`;
}

function getActiveTools() {
  return Array.from(document.querySelectorAll("[data-dock-tool].is-active"))
    .map((btn) => btn.getAttribute("data-dock-tool"))
    .filter(Boolean);
}

function appendMessage(role, text, options = {}) {
  const box = document.getElementById("chat-messages");
  if (!box) return null;

  document.body.classList.add("chat-active");

  const item = document.createElement("div");
  item.className = `orvyn-msg orvyn-msg--${role}`;
  if (options.thinking) item.classList.add("orvyn-msg--thinking");
  if (options.isError) item.classList.add("error-message");

  const body = document.createElement("div");
  body.className = "orvyn-msg__text";
  body.textContent = text;
  item.appendChild(body);

  if (role === "agent" && !options.thinking) {
    const copyBtn = document.createElement("button");
    copyBtn.type = "button";
    copyBtn.className = "orvyn-copy-btn";
    copyBtn.textContent = "Copy";
    copyBtn.setAttribute("aria-label", "Copy response");

    copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(text);
        copyBtn.textContent = "Copied";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1400);
      } catch {
        copyBtn.textContent = "Failed";
      }
    });

    item.appendChild(copyBtn);
  }

  box.appendChild(item);
  box.scrollTop = box.scrollHeight;
  return item;
}

function getOfflineDemoReply(prompt, model) {
  const clean = prompt.toLowerCase();
  const tag = `[${model.toUpperCase()} · Demo]`;

  if (
    clean.includes("wrong") ||
    clean.includes("falsch") ||
    clean.includes("incorrect") ||
    clean.includes("damaged")
  ) {
    return `${tag} Wrong-order check triggered: Verified pick-pack log vs. order items, paused automatic reshipment, and prepared a return label + customer draft pending your approval.`;
  }
  if (clean.includes("refund")) {
    return `${tag} Scanned 14 recent refunds: 13 under $500 cleared automatically; Order #4821 ($640.00) held for your approval.`;
  }
  if (clean.includes("order")) {
    return `${tag} Found 2 delayed shipments; draft customer updates prepared without reshipping until you confirm.`;
  }
  if (clean.includes("inbox") || clean.includes("ticket")) {
    return `${tag} Triaged 9 support threads: 2 urgent billing escalations prioritized with draft replies ready.`;
  }
  if (clean.includes("weekly") || clean.includes("report")) {
    return `${tag} Weekly ops summary ready: 98.2% guardrail accuracy, 38h operator time saved, 1 exception pending review.`;
  }
  return `${tag} Prepared guarded execution plan for "${prompt}". Connect FastAPI on :8000 for live backend routing.`;
}

async function sendPrompt(promptText) {
  if (isSending) return;

  const input = document.getElementById("message-input");
  const modelEl = document.getElementById("model-select");
  const amountEl = document.getElementById("amount-input");
  const thresholdEl = document.getElementById("threshold-input");
  const sendBtn = document.getElementById("send-button");

  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  const selectedModel = modelEl?.value || "auto";
  const amount = amountEl ? Number(amountEl.value || 0) : 0;
  const threshold = thresholdEl ? Number(thresholdEl.value || 500) : 500;
  const activeTools = getActiveTools();

  if (input && promptText === undefined) {
    input.value = "";
    resizeInput();
  }

  appendMessage("user", text);
  const thinkingEl = appendMessage("agent", "Orvyn is running...", { thinking: true });

  isSending = true;
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/runs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: text,
        model: selectedModel,
        amount,
        threshold,
        context: { tools: activeTools },
      }),
    });

    const data = await res.json();
    thinkingEl?.remove();

    if (!res.ok) {
      const errMsg =
        typeof data?.detail === "string"
          ? data.detail
          : data?.detail
          ? JSON.stringify(data.detail)
          : data?.error || `Request failed (${res.status})`;
      appendMessage("agent", errMsg, { isError: true });
      return;
    }

    const runIdPart = data.run_id ? ` · ${data.run_id}` : "";
    const statusPart = data.status ? ` · ${data.status}` : "";
    const reply =
      data.output_text ||
      data.response ||
      data.reply ||
      data.message ||
      JSON.stringify(data);

    appendMessage("agent", `[${selectedModel.toUpperCase()}${runIdPart}${statusPart}]\n${reply}`);
    await refreshApprovals();
  } catch {
    thinkingEl?.remove();
    appendMessage("agent", getOfflineDemoReply(text, selectedModel));
  } finally {
    isSending = false;
    if (sendBtn) sendBtn.disabled = false;
    input?.focus();
  }
}

function initChatAndDock() {
  const form = document.getElementById("chat-form");
  const input = document.getElementById("message-input");
  const newChatBtn = document.getElementById("new-chat") || document.getElementById("new-chat-btn");

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    sendPrompt();
  });

  input?.addEventListener("input", resizeInput);

  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      sendPrompt();
    } else if (e.key === "Escape") {
      input.blur();
    }
  });

  newChatBtn?.addEventListener("click", () => {
    const box = document.getElementById("chat-messages");
    if (box) box.replaceChildren();
    document.body.classList.remove("chat-active");
    document.querySelectorAll(".orvyn-chip").forEach((c) => c.classList.remove("is-selected"));
    if (input) {
      input.value = "";
      resizeInput();
      input.focus();
    }
  });

  document.querySelectorAll(".orvyn-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".orvyn-chip").forEach((c) => c.classList.remove("is-selected"));
      chip.classList.add("is-selected");
      const prompt = chip.getAttribute("data-prompt") || chip.textContent.trim();
      sendPrompt(prompt);
    });
  });

  document.querySelectorAll("[data-dock-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const active = btn.classList.toggle("is-active");
      const toolName = btn.getAttribute("data-dock-tool") || btn.textContent.trim();
      appendMessage("agent", `[Tool · ${toolName}] ${active ? "enabled for next prompt." : "disabled."}`);
    });
  });
}

function initStepsAndHub() {
  const stepStates = [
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
      badge: "Step 02 · App Scopes",
      title: "“Read order history & support threads; draft replies without sending.”",
      rows: [
        ["Orders & Billing", "Read + Guarded Refund/Reship"],
        ["Support Inbox", "Read + Draft Reply"],
        ["CRM Accounts", "Read Tier & Notes"],
      ],
    },
    {
      badge: "Step 03 · Final Call",
      title: "“Order #4821 ($640.00) paused — awaiting your one-tap approval.”",
      rows: [
        ["Context", "Mismatch or item photo verified"],
        ["Draft Reply", "Ready to send on approval"],
        ["Audit Trail", "Logged with timestamp"],
      ],
    },
  ];

  document.querySelectorAll(".orvyn-step").forEach((stepEl, idx) => {
    if (idx === 0) stepEl.classList.add("is-active");
    stepEl.addEventListener("click", () => {
      document.querySelectorAll(".orvyn-step").forEach((el) => el.classList.remove("is-active"));
      stepEl.classList.add("is-active");

      const data = stepStates[idx];
      const badge = document.getElementById("stepPreviewBadge");
      const title = document.getElementById("stepPreviewTitle");
      const rows = document.getElementById("stepPreviewRows");
      if (!data || !badge || !title || !rows) return;

      badge.textContent = data.badge;
      title.textContent = data.title;
      rows.innerHTML = data.rows
        .map(([k, v]) => `<div class="orvyn-preview-row"><span>${k}</span><strong>${v}</strong></div>`)
        .join("");
    });
  });

  const hubScopeDetails = {
    Inbox: "Read threads · Draft replies · Never sends external emails without approval.",
    Orders: "Checks order items, wrong-item reports & shipping delays before reship.",
    Billing: "Inspects refund eligibility · Pauses refunds above your threshold.",
    CRM: "Read customer tier & prior notes · Logs clean summaries after action.",
    Webhooks: "Signed JSON payloads · Triggers internal backend routes with guardrails.",
    Docs: "Read runbooks & policy limits · Grounded context without editing source files.",
  };

  document.querySelectorAll(".orvyn-hub-node").forEach((node) => {
    const label = node.textContent.trim();
    const updateScope = () => {
      document.querySelectorAll(".orvyn-hub-node").forEach((el) => el.classList.remove("is-selected"));
      node.classList.add("is-selected");
      const bar = document.getElementById("orvynHubScopeBar");
      if (bar && hubScopeDetails[label]) {
        bar.innerHTML = `<strong>${label}:</strong> ${hubScopeDetails[label]}`;
      }
    };
    node.addEventListener("mouseenter", updateScope);
    node.addEventListener("click", updateScope);
  });
}

async function refreshApprovals() {
  const titleEl = document.querySelector(".orvyn-approval-float__title");
  const tagEl = document.querySelector(".orvyn-approval-float__tag");
  const logEl = document.querySelector(".orvyn-approval-float__log");

  try {
    const res = await fetchWithTimeout(`${API_BASE}/approvals`);
    if (!res.ok) return;

    const payload = await res.json();
    const items = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.approvals)
      ? payload.approvals
      : [];

    const pending =
      items.find((item) => {
        const st = String(item?.status || "").toLowerCase();
        return st === "pending" || st === "pending_approval" || !item?.decided_at;
      }) || null;

    if (pending) {
      const approvalId = String(pending.approval_id ?? pending.id ?? "4821");
      const runId = pending.run_id ?? null;
      currentApproval = { approval_id: approvalId, run_id: runId };

      if (tagEl) tagEl.textContent = `Approval #${approvalId}`;
      if (titleEl) {
        titleEl.textContent =
          pending.summary ||
          pending.reason ||
          pending.prompt ||
          `Approve Run ${runId || approvalId}?`;
      }
      if (logEl) {
        logEl.textContent = `Pending approval · Run: ${runId || "n/a"}`;
      }
    } else if (logEl) {
      logEl.textContent = "Audit trail: No pending approvals in queue";
    }
  } catch {
    // Fallback bleibt bestehen, wenn Backend nicht erreichbar ist
  }
}

async function resumeRunIfNeeded(runId) {
  if (!runId) return null;
  try {
    const res = await fetch(`${API_BASE}/runs/${encodeURIComponent(runId)}/resume`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

function initHitlApproval() {
  const approvalCard = document.querySelector(".orvyn-approval-float");
  let logEl = approvalCard?.querySelector(".orvyn-approval-float__log");

  if (approvalCard && !logEl) {
    logEl = document.createElement("div");
    logEl.className = "orvyn-approval-float__log";
    logEl.textContent = "Audit trail: Waiting for operator decision";
    approvalCard.appendChild(logEl);
  }

  document.querySelectorAll("[data-approval]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const decision = btn.getAttribute("data-approval");
      if (!decision) return;

      const group = btn.closest(".orvyn-approval-float__actions") || document;
      const buttons = Array.from(group.querySelectorAll("[data-approval]"));
      buttons.forEach((b) => {
        b.classList.remove("is-chosen");
        b.disabled = true;
      });
      btn.classList.add("is-chosen");

      const approved = decision === "approve";
      const feedback = document.getElementById("orvynApprovalFeedback");
      const targetId = currentApproval.approval_id || "4821";
      const targetRunId = currentApproval.run_id;

      try {
        const res = await fetch(`${API_BASE}/approvals/${encodeURIComponent(targetId)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            decision,
            operator: "Operations Lead",
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();

        const msg =
          data.audit_message ||
          data.message ||
          (approved
            ? `Approved #${targetId} for Order #4821 ($640.00).`
            : `Declined #${targetId} for Order #4821 ($640.00).`);

        if (feedback) {
          feedback.textContent = msg;
          feedback.classList.toggle("is-approved", approved);
          feedback.classList.toggle("is-declined", !approved);
        }
        if (logEl) {
          const decidedAt = data.decided_at || new Date().toISOString();
          const st = String(data.status || decision).toUpperCase();
          logEl.textContent = `Server log: ${st} · #${data.approval_id ?? targetId} · ${decidedAt}`;
        }
        appendMessage("agent", `[HITL · Server] ${msg}`);

        if (approved && targetRunId) {
          const resumed = await resumeRunIfNeeded(targetRunId);
          if (resumed?.output_text || resumed?.status) {
            appendMessage(
              "agent",
              `[Run Resumed · ${targetRunId} · ${resumed.status || "updated"}]\n${
                resumed.output_text || JSON.stringify(resumed)
              }`
            );
          }
        }

        await refreshApprovals();
      } catch {
        const fallbackText = approved
          ? `Approved locally (backend offline): #${targetId} logged.`
          : `Declined locally (backend offline): #${targetId} blocked.`;
        if (feedback) {
          feedback.textContent = fallbackText;
          feedback.classList.toggle("is-approved", approved);
          feedback.classList.toggle("is-declined", !approved);
        }
        if (logEl) {
          logEl.textContent = `Local log: ${decision.toUpperCase()} · #${targetId}`;
        }
        appendMessage("agent", `[HITL] ${fallbackText}`);
      } finally {
        buttons.forEach((b) => {
          b.disabled = false;
        });
      }
    });
  });
}

function initPricingAndFaq() {
  const toggle = document.getElementById("billing-toggle");
  const priceEls = document.querySelectorAll("[data-monthly][data-yearly]");
  const periodEls = document.querySelectorAll("[data-billing-label]");

  if (toggle && priceEls.length) {
    const updatePrices = () => {
      const isYearly = Boolean(toggle.checked);
      priceEls.forEach((el) => {
        const val = isYearly ? el.getAttribute("data-yearly") : el.getAttribute("data-monthly");
        if (val) el.textContent = val;
      });
      periodEls.forEach((el) => {
        el.textContent = isYearly ? "billed yearly (-20%)" : "billed monthly";
      });
    };
    toggle.addEventListener("change", updatePrices);
    updatePrices();
  }

  document.querySelectorAll(".orvyn-faq__question").forEach((btn) => {
    btn.addEventListener("click", () => {
      const answer = btn.nextElementSibling;
      const icon = btn.querySelector(".orvyn-faq__icon");
      const expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!expanded));
      if (answer) answer.hidden = expanded;
      if (icon) icon.textContent = expanded ? "+" : "−";
    });
  });
}

function initNavigation() {
  const navToggle = document.getElementById("orvynNavToggle");
  const mobileMenu = document.getElementById("orvynMobileMenu");

  if (navToggle && mobileMenu) {
    navToggle.addEventListener("click", () => {
      const isOpen = navToggle.getAttribute("aria-expanded") === "true";
      navToggle.setAttribute("aria-expanded", String(!isOpen));
      mobileMenu.hidden = isOpen;
    });

    mobileMenu.querySelectorAll("a").forEach((link) => {
      link.addEventListener("click", () => {
        navToggle.setAttribute("aria-expanded", "false");
        mobileMenu.hidden = true;
      });
    });
  }

  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    const hash = link.getAttribute("href");
    if (!hash || hash === "#" || link.hasAttribute("data-open-modal")) return;

    link.addEventListener("click", (e) => {
      const target = document.querySelector(hash);
      if (!target) return;

      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", hash);

      if (hash === "#top") {
        setTimeout(() => {
          document.getElementById("message-input")?.focus();
        }, 350);
      }
    });
  });

  const links = Array.from(document.querySelectorAll('.orvyn-nav__link[href^="#"], .orvyn-nav__links a[href^="#"]'));
  if (!links.length || !("IntersectionObserver" in window)) return;

  const sections = links
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  if (!sections.length) return;

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        links.forEach((link) => {
          link.classList.toggle("is-active", link.getAttribute("href") === id);
        });
      });
    },
    { rootMargin: "-25% 0px -60% 0px", threshold: 0.05 }
  );

  sections.forEach((sec) => observer.observe(sec));
}

function initModalAndExtras() {
  const modal = document.getElementById("orvynModal");
  const titleEl = document.getElementById("orvynModalTitle");
  const form = document.getElementById("orvynModalForm");
  const feedback = document.getElementById("orvynModalFeedback");

  const openModal = (mode) => {
    if (!modal) return;
    if (titleEl) {
      titleEl.textContent = mode === "login" ? "Log in to Orvyn" : "Get started with Orvyn";
    }
    if (feedback) feedback.textContent = "";
    modal.hidden = false;
  };

  const closeModal = () => {
    if (modal) modal.hidden = true;
  };

  document.querySelectorAll("[data-open-modal]").forEach((el) => {
    el.addEventListener("click", (e) => {
      e.preventDefault();
      openModal(el.getAttribute("data-open-modal") || "signup");
    });
  });

  document.querySelectorAll("[data-close-modal]").forEach((el) => {
    el.addEventListener("click", closeModal);
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modal && !modal.hidden) closeModal();
  });

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    if (feedback) {
      feedback.textContent = "Workspace rule saved locally. Ready to hand off tasks.";
    }
  });

  const voiceBtn = document.querySelector('[data-dock-tool="Voice"]');
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (voiceBtn && SpeechRec) {
    voiceBtn.addEventListener("click", () => {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      voiceBtn.classList.add("is-listening");
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || "";
        const input = document.getElementById("message-input");
        if (input && transcript) {
          input.value = transcript;
          resizeInput();
          input.focus();
        }
      };
      rec.onend = () => voiceBtn.classList.remove("is-listening");
      rec.onerror = () => voiceBtn.classList.remove("is-listening");
      rec.start();
    });
  }
}

function initHeroStageZoom() {
  const hero = document.querySelector(".orvyn-hero");
  const dock = document.querySelector(".orvyn-dock");
  const input = document.getElementById("message-input");
  if (!hero || !dock) return;

  const engage = () => hero.classList.add("is-engaged");
  const release = () => {
    if (document.activeElement !== input && !(input && input.value.trim().length > 0)) {
      hero.classList.remove("is-engaged");
    }
  };

  dock.addEventListener("mouseenter", engage);
  dock.addEventListener("mouseleave", release);
  input?.addEventListener("focus", engage);
  input?.addEventListener("input", engage);
  input?.addEventListener("blur", release);
}

document.addEventListener("DOMContentLoaded", () => {
  resizeInput();
  initChatAndDock();
  initStepsAndHub();
  initHitlApproval();
  initPricingAndFaq();
  initNavigation();
  initModalAndExtras();
  initHeroStageZoom();
  checkAgentStatus();
  refreshApprovals();
});

