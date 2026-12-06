/* ORVYN AI - FRONTEND CONTROLLER */
/* Phase 1 - Step 10 */

const API_URL = "http://127.0.0.1:8000";

const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const chatMessages = document.getElementById("chat-messages");
const statusText = document.getElementById("agent-status");
const newChatButton = document.getElementById("new-chat");
const modeText = document.querySelector(".input-footer .gold");

let isProcessing = false;

function updateStatus(text, state = "normal") {
  if (!statusText) return;
  statusText.textContent = text;
  statusText.dataset.state = state;
}

function updateMode(text) {
  if (!modeText) return;
  modeText.textContent = `Auto Agent · ${text}`;
}

function scrollToNewest() {
  if (!chatMessages) return;
  requestAnimationFrame(() => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });
}

function resizeInput() {
  if (!messageInput) return;
  messageInput.style.height = "auto";
  const newHeight = Math.min(messageInput.scrollHeight, 150);
  messageInput.style.height = `${newHeight}px`;
}

function addMessage(text, sender, isError = false) {
  if (!chatMessages) return null;

  const message = document.createElement("div");
  message.classList.add("message", sender);

  if (isError) {
    message.classList.add("error-message");
    message.setAttribute("role", "alert");
  }

  message.textContent = text;
  chatMessages.appendChild(message);
  document.body.classList.add("chat-active");
  scrollToNewest();

  return message;
}

function setProcessing(processing) {
  isProcessing = processing;

  if (sendButton) sendButton.disabled = processing;
  if (newChatButton) newChatButton.disabled = processing;
  if (messageInput) messageInput.disabled = processing;

  if (chatMessages) {
    chatMessages.setAttribute("aria-busy", String(processing));
  }
}

async function checkHealth() {
  try {
    const response = await fetch(`${API_URL}/health`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    if (!isProcessing) {
      updateStatus("API connected · Demo mode", "success");
    }
  } catch (error) {
    console.error("Health check failed:", error);
    if (!isProcessing) {
      updateStatus("API offline", "error");
    }
  }
}

async function sendMessage() {
  if (!messageInput || isProcessing) return;

  const message = messageInput.value.trim();
  if (!message) return;

  addMessage(message, "user");

  messageInput.value = "";
  resizeInput();

  setProcessing(true);
  updateStatus("Agent processing...", "processing");
  updateMode("Processing...");

  const loadingMessage = addMessage("ORVYN is processing", "assistant");
  loadingMessage?.classList.add("loading-message");

  try {
    const response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ message }),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    loadingMessage?.remove();

    if (data.error) {
      addMessage(
        data.response || "ORVYN could not complete the task.",
        "assistant",
        true
      );
      updateStatus("Agent error", "error");
    } else {
      addMessage(data.response || "No response received.", "assistant");
      updateStatus("Task completed · Demo mode", "success");
    }
  } catch (error) {
    console.error("Chat request failed:", error);
    loadingMessage?.remove();
    addMessage(
      "Request failed. Check your backend connection.",
      "assistant",
      true
    );
    updateStatus("Connection error", "error");
  } finally {
    setProcessing(false);
    updateMode("Demo Mode");
    messageInput.focus();
    scrollToNewest();
  }
}

chatForm?.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage();
});

messageInput?.addEventListener("input", resizeInput);

messageInput?.addEventListener("keydown", (event) => {
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();
    chatForm?.requestSubmit();
  }
});

newChatButton?.addEventListener("click", () => {
  if (isProcessing) return;

  chatMessages?.replaceChildren();
  document.body.classList.remove("chat-active");

  if (messageInput) {
    messageInput.value = "";
    resizeInput();
    messageInput.focus();
  }

  updateStatus("Ready · Demo mode", "success");
  updateMode("Demo Mode");
});

resizeInput();
checkHealth();

// Populate input when clicking quick prompt chips
document.querySelectorAll(".orvyn-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const sample = chip.getAttribute("data-prompt") || chip.textContent.trim();
    if (!messageInput) return;
    messageInput.value = sample;
    resizeInput();
    messageInput.focus();
  });
});

// Handle demo approval card buttons
document.querySelectorAll("[data-approval]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const feedback = document.getElementById("orvynApprovalFeedback");
    if (!feedback) return;
    const isApprove = btn.getAttribute("data-approval") === "approve";
    feedback.textContent = isApprove
      ? "Approved: Refund of $640.00 queued for Order #4821."
      : "Declined: Action held back for manual review.";
  });
});

const API_BASE = "http://127.0.0.1:8000";

const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const chatMessages = document.getElementById("chat-messages");
const agentStatus = document.getElementById("agent-status");
const newChatBtn = document.getElementById("new-chat");

function setStatus(text, state = "normal") {
  if (!agentStatus) return;
  agentStatus.textContent = text;
  agentStatus.dataset.state = state;
}

function resizeInput() {
  if (!messageInput) return;
  messageInput.style.height = "auto";
  messageInput.style.height = Math.min(messageInput.scrollHeight, 160) + "px";
}

function appendMessage(role, text, isError = false) {
  if (!chatMessages) return;
  document.body.classList.add("chat-active");
  const div = document.createElement("div");
  div.className = `message ${role}${isError ? " error-message" : ""}`;
  div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function checkHealth() {
  try {
    const res = await fetch(`${API_BASE}/health`);
    if (!res.ok) throw new Error("Health check failed");
    const statusRes = await fetch(`${API_BASE}/model-status`);
    if (statusRes.ok) {
      const data = await statusRes.json();
      setStatus(`API connected · ${data.mode}`, "success");
    } else {
      setStatus("API connected", "success");
    }
  } catch {
    setStatus("Backend offline (start port 8000)", "error");
  }
}

async function sendMessage(text) {
  const trimmed = text.trim();
  if (!trimmed) return;

  appendMessage("user", trimmed);
  if (messageInput) {
    messageInput.value = "";
    resizeInput();
  }
  if (sendButton) sendButton.disabled = true;
  setStatus("Agent running...", "normal");

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: trimmed }),
    });
    const data = await res.json();
    if (!res.ok || data.error) {
      appendMessage("assistant", data.error || data.response || "Request failed.", true);
      setStatus("Error", "error");
    } else {
      appendMessage("assistant", data.response);
      setStatus("API connected", "success");
    }
  } catch {
    appendMessage("assistant", "Could not reach backend on http://127.0.0.1:8000.", true);
    setStatus("Backend offline", "error");
  } finally {
    if (sendButton) sendButton.disabled = false;
  }
}

if (chatForm) {
  chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    if (messageInput) sendMessage(messageInput.value);
  });
}

if (messageInput) {
  messageInput.addEventListener("input", resizeInput);
  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      chatForm?.requestSubmit();
    }
  });
}

if (newChatBtn) {
  newChatBtn.addEventListener("click", () => {
    if (chatMessages) chatMessages.innerHTML = "";
    document.body.classList.remove("chat-active");
  });
}

document.querySelectorAll(".orvyn-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const prompt = chip.getAttribute("data-prompt") || chip.textContent.trim();
    if (!messageInput) return;
    messageInput.value = prompt;
    resizeInput();
    messageInput.focus();
  });
});

checkHealth();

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

// Focus prompt input when clicking CTA links pointing to #top
document.querySelectorAll('a[href="#top"]').forEach((link) => {
  link.addEventListener("click", () => {
    setTimeout(() => {
      messageInput?.focus();
    }, 350);
  });
});

const navLinks = Array.from(document.querySelectorAll('.orvyn-nav__links a[href^="#"]'));
const trackedSections = navLinks
  .map((link) => document.querySelector(link.getAttribute("href")))
  .filter(Boolean);

if (trackedSections.length && "IntersectionObserver" in window) {
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = `#${entry.target.id}`;
        navLinks.forEach((link) => {
          link.style.fontWeight = link.getAttribute("href") === id ? "600" : "";
        });
      });
    },
    { rootMargin: "-25% 0px -60% 0px" }
  );

  trackedSections.forEach((sec) => observer.observe(sec));
}

// Escape clears active input focus cleanly
if (messageInput) {
  messageInput.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      messageInput.blur();
    }
  });
}

// Wrap sendMessage if present to show a temporary working bubble
if (typeof sendMessage === "function") {
  const baseSendMessage = sendMessage;
  sendMessage = async function (text) {
    const trimmed = (text || "").trim();
    if (!trimmed || !chatMessages) return baseSendMessage(text);

    document.body.classList.add("chat-active");
    const typingEl = document.createElement("div");
    typingEl.className = "message assistant typing";
    typingEl.textContent = "Agent is working...";
    chatMessages.appendChild(typingEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;

    try {
      await baseSendMessage(text);
    } finally {
      typingEl.remove();
    }
  };
}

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

if (chatMessages && "MutationObserver" in window) {
  const msgObserver = new MutationObserver(() => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });
  msgObserver.observe(chatMessages, { childList: true });
}

document.querySelectorAll("[data-approval]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const feedback = document.getElementById("orvynApprovalFeedback");
    if (!feedback) return;
    const isApprove = btn.getAttribute("data-approval") === "approve";
    feedback.textContent = isApprove
      ? "Approved: Refund of $640.00 for Order #4821 queued and audit entry recorded."
      : "Declined: Refund of $640.00 for Order #4821 held; no payout executed.";
  });
});

document.querySelectorAll(".orvyn-faq__question").forEach((questionBtn) => {
  questionBtn.addEventListener("click", () => {
    const expanded = questionBtn.getAttribute("aria-expanded") === "true";
    const answer = questionBtn.nextElementSibling;
    const icon = questionBtn.querySelector(".orvyn-faq__icon");
    questionBtn.setAttribute("aria-expanded", String(!expanded));
    if (answer) answer.hidden = expanded;
    if (icon) icon.textContent = expanded ? "+" : "−";
  });
});

const API_BASE = "http://127.0.0.1:8000";

async function checkAgentStatus() {
  const statusEl = document.getElementById("agent-status");
  if (!statusEl) return;
  try {
    const res = await fetch(`${API_BASE}/`, { method: "GET" });
    if (!res.ok) throw new Error("Server error");
    statusEl.textContent = "Online · Port 8000";
    statusEl.classList.add("is-online");
  } catch {
    statusEl.textContent = "Offline · Start uvicorn :8000";
    statusEl.classList.remove("is-online");
  }
}

function appendMessage(role, text) {
  const box = document.getElementById("chat-messages");
  if (!box) return;
  const item = document.createElement("div");
  item.className = `orvyn-msg orvyn-msg--${role}`;
  item.textContent = text;
  box.appendChild(item);
  box.scrollTop = box.scrollHeight;
}

async function sendPrompt(promptText) {
  const input = document.getElementById("message-input");
  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  if (input) input.value = "";
  appendMessage("user", text);

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text })
    });
    const data = await res.json();
    appendMessage("agent", data.response || data.reply || data.message || JSON.stringify(data));
  } catch (err) {
    appendMessage("agent", "Verbindung zu http://127.0.0.1:8000/chat fehlgeschlagen – läuft uvicorn?");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  checkAgentStatus();

  const form = document.getElementById("chat-form");
  const input = document.getElementById("message-input");
  const newChatBtn = document.getElementById("new-chat-btn");

  form?.addEventListener("submit", (e) => {
    e.preventDefault();
    sendPrompt();
  });

  input?.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendPrompt();
    }
  });

  document.querySelectorAll(".orvyn-chip").forEach((chip) => {
    chip.addEventListener("click", () => {
      const prompt = chip.getAttribute("data-prompt") || chip.textContent.trim();
      sendPrompt(prompt);
    });
  });

  newChatBtn?.addEventListener("click", () => {
    const box = document.getElementById("chat-messages");
    if (box) box.innerHTML = "";
  });

  document.querySelectorAll("[data-approval]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const approved = btn.getAttribute("data-approval") === "approve";
      const logLine = approved
        ? "Approved: Refund of $640.00 for Order #4821 executed & logged."
        : "Declined: Refund of $640.00 for Order #4821 blocked & logged.";
      const feedback = document.getElementById("orvynApprovalFeedback");
      if (feedback) feedback.textContent = logLine;
      appendMessage("agent", `[HITL] ${logLine}`);
    });
  });
});

function createThinkingBubble() {
  const box = document.getElementById("chat-messages");
  if (!box) return null;
  const el = document.createElement("div");
  el.className = "orvyn-msg orvyn-msg--agent orvyn-msg--thinking";
  el.textContent = "Orvyn is thinking...";
  box.appendChild(el);
  box.scrollTop = box.scrollHeight;
  return el;
}

async function sendPrompt(promptText) {
  const input = document.getElementById("message-input");
  const modelEl = document.getElementById("model-select");
  const text = (promptText ?? input?.value ?? "").trim();
  if (!text) return;

  const selectedModel = modelEl?.value || "auto";
  if (input) input.value = "";
  appendMessage("user", text);

  const thinkingEl = createThinkingBubble();

  try {
    const res = await fetch(`${API_BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: text, model: selectedModel })
    });
    const data = await res.json();
    thinkingEl?.remove();
    const reply = data.response || data.reply || data.message || JSON.stringify(data);
    appendMessage("agent", `[${selectedModel.toUpperCase()}] ${reply}`);
  } catch {
    thinkingEl?.remove();
    appendMessage("agent", "Kein Kontakt zu http://127.0.0.1:8000/chat – bitte Backend prüfen.");
  }
}

async function checkAgentStatus() {
  const statusEl = document.getElementById("agent-status");
  if (!statusEl) return;

  try {
    const [healthRes, modelRes] = await Promise.all([
      fetch(`${API_BASE}/health`),
      fetch(`${API_BASE}/model-status`)
    ]);

    if (!healthRes.ok) throw new Error("Health check failed");

    let badge = "Online · Port 8000";
    if (modelRes.ok) {
      const info = await modelRes.json();
      badge = `Online · ${info.provider} (${info.mode})`;
    }

    statusEl.textContent = badge;
    statusEl.classList.add("is-online");
  } catch {
    statusEl.textContent = "Offline · Start uvicorn :8000";
    statusEl.classList.remove("is-online");
  }
}

document.querySelectorAll(".orvyn-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".orvyn-chip").forEach((c) => c.classList.remove("is-selected"));
    chip.classList.add("is-selected");
    const prompt = chip.getAttribute("data-prompt") || chip.textContent.trim();
    sendPrompt(prompt);
  });
});

newChatBtn?.addEventListener("click", () => {
  const box = document.getElementById("chat-messages");
  if (box) box.innerHTML = "";
  document.querySelectorAll(".orvyn-chip").forEach((c) => c.classList.remove("is-selected"));
});

function initPricingToggle() {
  const toggle = document.getElementById("billing-toggle");
  const priceEls = document.querySelectorAll("[data-monthly][data-yearly]");
  const periodEls = document.querySelectorAll("[data-billing-label]");
  if (!toggle || !priceEls.length) return;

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

function initFaqAccordion() {
  document.querySelectorAll(".orvyn-faq__question").forEach((btn) => {
    btn.addEventListener("click", () => {
      const answer = btn.nextElementSibling;
      const expanded = btn.getAttribute("aria-expanded") === "true";
      btn.setAttribute("aria-expanded", String(!expanded));
      if (answer) answer.hidden = expanded;
    });
  });
}

function initDockToolButtons() {
  document.querySelectorAll("[data-dock-tool]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const active = btn.classList.toggle("is-active");
      const toolName = btn.getAttribute("data-dock-tool") || btn.textContent.trim();
      appendMessage(
        "agent",
        `[Tool · ${toolName}] ${active ? "enabled for next prompt." : "disabled."}`
      );
    });
  });
}

function initActiveNavObserver() {
  const links = Array.from(document.querySelectorAll('.orvyn-nav__link[href^="#"]'));
  if (!links.length) return;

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
  const statusEl = document.getElementById("agent-status");
  if (!statusEl) return;

  statusEl.textContent = "Checking :8000...";

  try {
    const healthRes = await fetchWithTimeout(`${API_BASE}/health`);
    if (!healthRes.ok) {
      throw new Error(`Health status ${healthRes.status}`);
    }

    let modelLabel = "Port 8000";
    try {
      const modelRes = await fetchWithTimeout(`${API_BASE}/model-status`);
      if (modelRes.ok) {
        const info = await modelRes.json();
        if (info?.provider) {
          modelLabel = info.mode ? `${info.provider} · ${info.mode}` : info.provider;
        }
      }
    } catch {
      // /model-status optional: Health steht bereits
    }

    statusEl.textContent = `Online · ${modelLabel}`;
    statusEl.classList.add("is-online");
    statusEl.classList.remove("is-offline");
  } catch {
    statusEl.textContent = "Offline · Start uvicorn :8000";
    statusEl.classList.remove("is-online");
    statusEl.classList.add("is-offline");
  }
}

function appendMessage(role, text) {
  const box = document.getElementById("chat-messages");
  if (!box) return;

  const item = document.createElement("div");
  item.className = `orvyn-msg orvyn-msg--${role}`;

  const content = document.createElement("div");
  content.className = "orvyn-msg__text";
  content.textContent = text;
  item.appendChild(content);

  if (role === "agent" && !item.classList.contains("orvyn-msg--thinking")) {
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
}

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

