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


