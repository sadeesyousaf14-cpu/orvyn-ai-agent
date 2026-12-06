/* ORVYN AI - FRONTEND CONTROLLER */
const API_BASE = "http://127.0.0.1:8000";

let isSending = false;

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

async function sendPrompt(promptText) {
  if (isSending) return;

  const input = document.getElementById("message-input");
  const modelEl = document.getElementById("model-select");
  const sendBtn = document.getElementById("send-button");

  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  const selectedModel = modelEl?.value || "auto";
  if (input && promptText === undefined) {
    input.value = "";
    resizeInput();
  }

  appendMessage("user", text);
  const thinkingEl = appendMessage("agent", "Orvyn is thinking...", { thinking: true });

  isSending = true;
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetchWithTimeout(`${API_BASE}/chat`, 15000);
    // POST-Request ausführen
  } catch {
    // Fallback unten
  }

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, model: selectedModel }),
    });
    const data = await res.json();
    thinkingEl?.remove();

    if (!res.ok || data.error) {
      appendMessage("agent", data.error || data.response || "Request failed.", { isError: true });
    } else {
      const reply = data.response || data.reply || data.message || JSON.stringify(data);
      appendMessage("agent", `[${selectedModel.toUpperCase()}] ${reply}`);
    }
  } catch {
    thinkingEl?.remove();
    appendMessage("agent", "Kein Kontakt zu http://127.0.0.1:8000/chat – läuft uvicorn?", {
      isError: true,
    });
  } finally {
    isSending = false;
    if (sendBtn) sendBtn.disabled = false;
    input?.focus();
  }
}

function initChatAndDock() {
  const form = document.getElementById("chat-form");
  const input = document.getElementById("message-input");
  const newChatBtn = document.getElementById("new-chat-btn") || document.getElementById("new-chat");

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
        ["Trigger", "Refund request created"],
        ["Threshold", "> $500.00 requires sign-off"],
        ["Channel", "Mobile + Web Inbox"],
      ],
    },
    {
      badge: "Step 02 · App Scopes",
      title: "“Read order history & support threads; draft replies without sending.”",
      rows: [
        ["Orders & Billing", "Read + Guarded Refund"],
        ["Support Inbox", "Read + Draft Reply"],
        ["CRM Accounts", "Read Tier & Notes"],
      ],
    },
    {
      badge: "Step 03 · Final Call",
      title: "“Order #4821 ($640.00) paused — awaiting your one-tap approval.”",
      rows: [
        ["Context", "Damaged item photo verified"],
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
    Orders: "Lookup order status & shipping delays · Flags exceptions before reship.",
    Billing: "Inspect refund eligibility · Pauses refunds above your threshold.",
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

function initHitlApproval() {
  document.querySelectorAll("[data-approval]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.closest(".orvyn-approval-float__actions") || document;
      group.querySelectorAll("[data-approval]").forEach((b) => b.classList.remove("is-chosen"));
      btn.classList.add("is-chosen");

      const approved = btn.getAttribute("data-approval") === "approve";
      const logLine = approved
        ? "Approved: Refund of $640.00 for Order #4821 executed & logged."
        : "Declined: Refund of $640.00 for Order #4821 blocked & logged.";

      const feedback = document.getElementById("orvynApprovalFeedback");
      if (feedback) feedback.textContent = logLine;
      appendMessage("agent", `[HITL] ${logLine}`);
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

  document.querySelectorAll('a[href="#top"]').forEach((link) => {
    link.addEventListener("click", () => {
      setTimeout(() => {
        document.getElementById("message-input")?.focus();
      }, 350);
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

document.addEventListener("DOMContentLoaded", () => {
  resizeInput();
  initChatAndDock();
  initStepsAndHub();
  initHitlApproval();
  initPricingAndFaq();
  initNavigation();
  checkAgentStatus();
});

/* ORVYN AI - FRONTEND CONTROLLER */
const API_BASE = "http://127.0.0.1:8000";

let isSending = false;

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

async function sendPrompt(promptText) {
  if (isSending) return;

  const input = document.getElementById("message-input");
  const modelEl = document.getElementById("model-select");
  const sendBtn = document.getElementById("send-button");

  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  const selectedModel = modelEl?.value || "auto";
  if (input && promptText === undefined) {
    input.value = "";
    resizeInput();
  }

  appendMessage("user", text);
  const thinkingEl = appendMessage("agent", "Orvyn is thinking...", { thinking: true });

  isSending = true;
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, model: selectedModel }),
    });
    const data = await res.json();
    thinkingEl?.remove();

    if (!res.ok || data.error) {
      appendMessage("agent", data.error || data.response || "Request failed.", { isError: true });
    } else {
      const reply = data.response || data.reply || data.message || JSON.stringify(data);
      appendMessage("agent", `[${selectedModel.toUpperCase()}] ${reply}`);
    }
  } catch {
    thinkingEl?.remove();
    appendMessage("agent", "Kein Kontakt zu http://127.0.0.1:8000/chat – läuft uvicorn?", {
      isError: true,
    });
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
        ["Trigger", "Refund request created"],
        ["Threshold", "> $500.00 requires sign-off"],
        ["Channel", "Mobile + Web Inbox"],
      ],
    },
    {
      badge: "Step 02 · App Scopes",
      title: "“Read order history & support threads; draft replies without sending.”",
      rows: [
        ["Orders & Billing", "Read + Guarded Refund"],
        ["Support Inbox", "Read + Draft Reply"],
        ["CRM Accounts", "Read Tier & Notes"],
      ],
    },
    {
      badge: "Step 03 · Final Call",
      title: "“Order #4821 ($640.00) paused — awaiting your one-tap approval.”",
      rows: [
        ["Context", "Damaged item photo verified"],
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
    Orders: "Lookup order status & shipping delays · Flags exceptions before reship.",
    Billing: "Inspect refund eligibility · Pauses refunds above your threshold.",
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

function initHitlApproval() {
  document.querySelectorAll("[data-approval]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.closest(".orvyn-approval-float__actions") || document;
      group.querySelectorAll("[data-approval]").forEach((b) => b.classList.remove("is-chosen"));
      btn.classList.add("is-chosen");

      const approved = btn.getAttribute("data-approval") === "approve";
      const logLine = approved
        ? "Approved: Refund of $640.00 for Order #4821 executed & logged."
        : "Declined: Refund of $640.00 for Order #4821 blocked & logged.";

      const feedback = document.getElementById("orvynApprovalFeedback");
      if (feedback) {
        feedback.textContent = logLine;
        feedback.classList.toggle("is-approved", approved);
        feedback.classList.toggle("is-declined", !approved);
      }
      appendMessage("agent", `[HITL] ${logLine}`);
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

  document.querySelectorAll('a[href="#top"]').forEach((link) => {
    link.addEventListener("click", () => {
      setTimeout(() => {
        document.getElementById("message-input")?.focus();
      }, 350);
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

document.addEventListener("DOMContentLoaded", () => {
  resizeInput();
  initChatAndDock();
  initStepsAndHub();
  initHitlApproval();
  initPricingAndFaq();
  initNavigation();
  checkAgentStatus();
});

function getOfflineDemoReply(prompt, model) {
  const clean = prompt.toLowerCase();
  if (clean.includes("refund")) {
    return `[${model.toUpperCase()} · Demo] Scanned 14 recent refunds: 13 under $500 cleared automatically; Order #4821 ($640.00) held for your approval.`;
  }
  if (clean.includes("order")) {
    return `[${model.toUpperCase()} · Demo] Found 2 delayed shipments; draft customer updates prepared without reshipping until you confirm.`;
  }
  if (clean.includes("inbox") || clean.includes("ticket")) {
    return `[${model.toUpperCase()} · Demo] Triaged 9 support threads: 2 urgent billing escalations prioritized with draft replies ready.`;
  }
  if (clean.includes("weekly") || clean.includes("report")) {
    return `[${model.toUpperCase()} · Demo] Weekly ops summary ready: 98.2% guardrail accuracy, 38h operator time saved, 1 exception pending review.`;
  }
  return `[${model.toUpperCase()} · Demo] Prepared guarded execution plan for "${prompt}". Connect FastAPI on :8000 for live backend routing.`;
}

} catch {
    thinkingEl?.remove();
    appendMessage("agent", getOfflineDemoReply(text, selectedModel));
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

  // Voice button support via Web Speech API if available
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

  // Timestamped audit note on HITL decision
  const approvalCard = document.querySelector(".orvyn-approval-float");
  if (approvalCard && !approvalCard.querySelector(".orvyn-approval-float__log")) {
    const logEl = document.createElement("div");
    logEl.className = "orvyn-approval-float__log";
    logEl.textContent = "Audit trail: Waiting for operator decision";
    approvalCard.appendChild(logEl);

    approvalCard.querySelectorAll("[data-approval]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const actionLabel = btn.getAttribute("data-approval") === "approve" ? "APPROVED" : "DECLINED";
        logEl.textContent = `Audit trail: ${actionLabel} · Order #4821 · ${timeStr}`;
      });
    });
  }
}




/* ORVYN AI - FRONTEND CONTROLLER */
const API_BASE = "http://127.0.0.1:8000";

let isSending = false;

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
  if (clean.includes("refund")) {
    return `[${model.toUpperCase()} · Demo] Scanned 14 recent refunds: 13 under $500 cleared automatically; Order #4821 ($640.00) held for your approval.`;
  }
  if (clean.includes("order")) {
    return `[${model.toUpperCase()} · Demo] Found 2 delayed shipments; draft customer updates prepared without reshipping until you confirm.`;
  }
  if (clean.includes("inbox") || clean.includes("ticket")) {
    return `[${model.toUpperCase()} · Demo] Triaged 9 support threads: 2 urgent billing escalations prioritized with draft replies ready.`;
  }
  if (clean.includes("weekly") || clean.includes("report")) {
    return `[${model.toUpperCase()} · Demo] Weekly ops summary ready: 98.2% guardrail accuracy, 38h operator time saved, 1 exception pending review.`;
  }
  return `[${model.toUpperCase()} · Demo] Prepared guarded execution plan for "${prompt}". Connect FastAPI on :8000 for live backend routing.`;
}

async function sendPrompt(promptText) {
  if (isSending) return;

  const input = document.getElementById("message-input");
  const modelEl = document.getElementById("model-select");
  const sendBtn = document.getElementById("send-button");

  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  const selectedModel = modelEl?.value || "auto";
  if (input && promptText === undefined) {
    input.value = "";
    resizeInput();
  }

  appendMessage("user", text);
  const thinkingEl = appendMessage("agent", "Orvyn is thinking...", { thinking: true });

  isSending = true;
  if (sendBtn) sendBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, model: selectedModel }),
    });
    const data = await res.json();
    thinkingEl?.remove();

    if (!res.ok || data.error) {
      appendMessage("agent", data.error || data.response || "Request failed.", { isError: true });
    } else {
      const reply = data.response || data.reply || data.message || JSON.stringify(data);
      appendMessage("agent", `[${selectedModel.toUpperCase()}] ${reply}`);
    }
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
        ["Trigger", "Refund request created"],
        ["Threshold", "> $500.00 requires sign-off"],
        ["Channel", "Mobile + Web Inbox"],
      ],
    },
    {
      badge: "Step 02 · App Scopes",
      title: "“Read order history & support threads; draft replies without sending.”",
      rows: [
        ["Orders & Billing", "Read + Guarded Refund"],
        ["Support Inbox", "Read + Draft Reply"],
        ["CRM Accounts", "Read Tier & Notes"],
      ],
    },
    {
      badge: "Step 03 · Final Call",
      title: "“Order #4821 ($640.00) paused — awaiting your one-tap approval.”",
      rows: [
        ["Context", "Damaged item photo verified"],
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
    Orders: "Lookup order status & shipping delays · Flags exceptions before reship.",
    Billing: "Inspect refund eligibility · Pauses refunds above your threshold.",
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

function initHitlApproval() {
  document.querySelectorAll("[data-approval]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const group = btn.closest(".orvyn-approval-float__actions") || document;
      group.querySelectorAll("[data-approval]").forEach((b) => b.classList.remove("is-chosen"));
      btn.classList.add("is-chosen");

      const approved = btn.getAttribute("data-approval") === "approve";
      const logLine = approved
        ? "Approved: Refund of $640.00 for Order #4821 executed & logged."
        : "Declined: Refund of $640.00 for Order #4821 blocked & logged.";

      const feedback = document.getElementById("orvynApprovalFeedback");
      if (feedback) {
        feedback.textContent = logLine;
        feedback.classList.toggle("is-approved", approved);
        feedback.classList.toggle("is-declined", !approved);
      }
      appendMessage("agent", `[HITL] ${logLine}`);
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

  document.querySelectorAll('a[href="#top"]').forEach((link) => {
    link.addEventListener("click", () => {
      setTimeout(() => {
        document.getElementById("message-input")?.focus();
      }, 350);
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

  const approvalCard = document.querySelector(".orvyn-approval-float");
  if (approvalCard && !approvalCard.querySelector(".orvyn-approval-float__log")) {
    const logEl = document.createElement("div");
    logEl.className = "orvyn-approval-float__log";
    logEl.textContent = "Audit trail: Waiting for operator decision";
    approvalCard.appendChild(logEl);

    approvalCard.querySelectorAll("[data-approval]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const timeStr = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const actionLabel = btn.getAttribute("data-approval") === "approve" ? "APPROVED" : "DECLINED";
        logEl.textContent = `Audit trail: ${actionLabel} · Order #4821 · ${timeStr}`;
      });
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  resizeInput();
  initChatAndDock();
  initStepsAndHub();
  initHitlApproval();
  initPricingAndFaq();
  initNavigation();
  initModalAndExtras();
  checkAgentStatus();
});

