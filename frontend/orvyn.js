
/* ORVYN AI - FRONTEND CONTROLLER */
/* VisionArc - Phase 2, Step 6 */

const API_URL = "http://127.0.0.1:8000";

const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const sendButton = document.getElementById("send-button");
const chatMessages = document.getElementById("chat-messages");
const statusText = document.getElementById("agent-status");
const newChatButton = document.getElementById("new-chat");
const modeText = document.querySelector(".input-footer .gold");

let isProcessing = false;
let currentMode = "Demo Mode";
let currentProvider = "Unknown";

// Update agent status
function updateStatus(text, state = "normal") {
  statusText.textContent = text;
  statusText.dataset.state = state;
}

// Update mode label
function updateMode(text) {
  modeText.textContent = `Auto Agent · ${text}`;
}

// Scroll to newest message
function scrollToNewest() {
  requestAnimationFrame(() => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });
}

// Resize message input
function resizeInput() {
  messageInput.style.height = "auto";

  const newHeight = Math.min(
    messageInput.scrollHeight,
    150
  );

  messageInput.style.height = `${newHeight}px`;
}

// Add a chat message
function addMessage(text, sender, isError = false) {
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

// Manage processing state
function setProcessing(processing) {
  isProcessing = processing;

  sendButton.disabled = processing;
  newChatButton.disabled = processing;
  messageInput.disabled = processing;

  chatMessages.setAttribute(
    "aria-busy",
    String(processing)
  );
}

// Check API and model status
async function checkHealth() {
  try {
    const healthResponse = await fetch(
      `${API_URL}/health`
    );

    if (!healthResponse.ok) {
      throw new Error("API health check failed");
    }

    const modelResponse = await fetch(
      `${API_URL}/model-status`
    );

    if (!modelResponse.ok) {
      throw new Error("Model status request failed");
    }

    const data = await modelResponse.json();

    currentProvider = data.provider || "Unknown";

    currentMode = data.mode === "demo"
      ? "Demo Mode"
      : "Configured";

    if (!isProcessing) {
      updateMode(currentMode);

      updateStatus(
        `Provider: ${currentProvider} · ${currentMode}`,
        "success"
      );
    }

  } catch (error) {
    console.error("Status check failed:", error);

    if (!isProcessing) {
      updateStatus(
        "API or model status unavailable",
        "error"
      );
    }
  }
}

// Send a message to ORVYN
async function sendMessage() {
  const message = messageInput.value.trim();

  if (!message || isProcessing) {
    return;
  }

  addMessage(message, "user");

  messageInput.value = "";
  resizeInput();

  setProcessing(true);

  updateStatus("Agent processing...", "processing");
  updateMode("Processing...");

  const loadingMessage = addMessage(
    "ORVYN is processing",
    "assistant"
  );

  loadingMessage.classList.add("loading-message");

  try {
    const response = await fetch(`${API_URL}/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ message })
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();

    loadingMessage.remove();

    if (data.error) {
      addMessage(
        data.response || "ORVYN could not complete the task.",
        "assistant",
        true
      );

      updateStatus("Agent error", "error");

    } else {
      addMessage(
        data.response || "No response received.",
        "assistant"
      );

      updateStatus(
        `Task completed · ${currentProvider} · ${currentMode}`,
        "success"
      );
    }

  } catch (error) {
    console.error("Chat request failed:", error);

    loadingMessage.remove();

    addMessage(
      "Request failed. Check your backend connection.",
      "assistant",
      true
    );

    updateStatus("Connection error", "error");

  } finally {
    setProcessing(false);

    updateMode(currentMode);

    messageInput.focus();
    scrollToNewest();
  }
}

// Submit chat
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage();
});

// Resize textarea while typing
messageInput.addEventListener("input", resizeInput);

// Enter sends message
// Shift + Enter creates new line
messageInput.addEventListener("keydown", (event) => {
  if (
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing
  ) {
    event.preventDefault();
    chatForm.requestSubmit();
  }
});

// Start new chat
newChatButton.addEventListener("click", () => {
  if (isProcessing) {
    return;
  }

  chatMessages.replaceChildren();

  document.body.classList.remove("chat-active");

  messageInput.value = "";
  resizeInput();

  updateStatus(
    `Provider: ${currentProvider} · ${currentMode}`,
    "success"
  );

  updateMode(currentMode);

  messageInput.focus();
});

// Initialize application
resizeInput();
checkHealth();


