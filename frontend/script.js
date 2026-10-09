const chatForm = document.getElementById("chat-form");
const messageInput = document.getElementById("message-input");
const chatMessages = document.getElementById("chat-messages");
const sendButton = document.getElementById("send-button");
const statusText = document.getElementById("status");

const API_URL = "http://localhost:8000/chat";

function addMessage(text, sender) {
    const message = document.createElement("div");
    message.classList.add("message", sender);
    message.textContent = text;

    chatMessages.appendChild(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

chatForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const message = messageInput.value.trim();

    if (!message) return;

    addMessage(message, "user");
    messageInput.value = "";
    sendButton.disabled = true;
    statusText.textContent = "Agent denkt nach...";

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ message })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.detail || `HTTP-Fehler ${response.status}`);
        }

        addMessage(
            data.response || "Der Agent hat keine Antwort geliefert.",
            "assistant"
        );

        statusText.textContent = data.error
            ? "Der Agent hat einen Fehler gemeldet."
            : "Antwort erhalten";
    } catch (error) {
        console.error("Chat-Fehler:", error);

        addMessage(
            "Verbindung fehlgeschlagen. Prüfe, ob das Backend läuft.",
            "assistant"
        );

        statusText.textContent = "Verbindungsfehler";
    } finally {
        sendButton.disabled = false;
        messageInput.focus();
    }
});


