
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

// Update agent status
function updateStatus(text, state = "normal") {
  statusText.textContent = text;
  statusText.dataset.state = state;
}

// Update current mode
function updateMode(text) {
  modeText.textContent = `Auto Agent · ${text}`;
}

// Scroll to the newest message
function scrollToNewest() {
  requestAnimationFrame(() => {
    chatMessages.scrollTop = chatMessages.scrollHeight;
  });
}

// Automatically resize the input field
function resizeInput() {
  messageInput.style.height = "auto";

  const newHeight = Math.min(
    messageInput.scrollHeight,
    150
  );

  messageInput.style.height = `${newHeight}px`;
}

// Add a message to the workspace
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

// Check backend connection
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

// Send message to ORVYN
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

      updateStatus("Task completed · Demo mode", "success");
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

    updateMode("Demo Mode");

    messageInput.focus();
    scrollToNewest();
  }
}

// Submit the chat form
chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage();
});

// Automatically resize while typing
messageInput.addEventListener("input", resizeInput);

// Enter sends, Shift + Enter adds a line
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

// Reset visible conversation
newChatButton.addEventListener("click", () => {
  if (isProcessing) {
    return;
  }

  chatMessages.replaceChildren();

  document.body.classList.remove("chat-active");

  messageInput.value = "";
  resizeInput();

  updateStatus("Ready · Demo mode", "success");
  updateMode("Demo Mode");

  messageInput.focus();
});

// Initialize
resizeInput();
checkHealth();
