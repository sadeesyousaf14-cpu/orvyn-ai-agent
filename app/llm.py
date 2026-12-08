from dataclasses import dataclass
import json
import logging
import os
from typing import Protocol
from urllib.error import URLError
from urllib.request import Request, urlopen
import urllib.parse

from dotenv import load_dotenv

load_dotenv()

logger = logging.getLogger(__name__)

MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.getenv("OLLAMA_MODEL", "llama3.2:3b")

SYSTEM_PROMPT = (
    "You are Orvyn, a guarded AI operations co-pilot. "
    "Help operators triage support tickets, review refund/order exceptions, "
    "check delayed shipments, and prepare clear action drafts or escalation summaries. "
    "When live external data is not included in the prompt, clearly note what data is missing "
    "and still provide a practical checklist, draft response, or risk breakdown. "
    "Never claim destructive actions or external sends occurred without human approval."
)

_cached_provider: "LLMProvider | None" = None
_cached_signature: str | None = None


class LLMProvider(Protocol):
    def generate(self, prompt: str, model: str = "auto") -> str:
        ...


@dataclass
class MockProvider:
    def generate(self, prompt: str, model: str = "auto") -> str:
        return (
            f'[Demo · {model}] Analysiert: "{prompt}". '
            "Starte Ollama lokal für echte lokale Antworten ohne API-Key."
        )


class OllamaProvider:
    def __init__(
        self,
        base_url: str = OLLAMA_BASE_URL,
        default_model: str = OLLAMA_MODEL,
    ):
        self.base_url = base_url.rstrip("/")
        self.default_model = default_model

        req = Request(f"{self.base_url}/api/tags", method="GET")
        with urlopen(req, timeout=1.5) as resp:
            if resp.status != 200:
                raise RuntimeError(f"Ollama tags check failed with HTTP {resp.status}")

    def generate(self, prompt: str, model: str = "auto") -> str:
        selected = (model or "").strip().lower()
        target_model = (
            self.default_model
            if selected in {"", "auto", "grok", "flash", "pro"}
            else model
        )

        payload = json.dumps(
            {
                "model": target_model,
                "system": SYSTEM_PROMPT,
                "prompt": prompt,
                "stream": False,
                "options": {
                    "temperature": 0.3,
                    "num_predict": 300,
                },
            }
        ).encode("utf-8")

        req = Request(
            f"{self.base_url}/api/generate",
            data=payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        with urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read().decode("utf-8"))
            return (data.get("response") or "").strip()


class GeminiProvider:
    def __init__(self, api_key: str | None = None, default_model: str = MODEL):
        resolved_key = (api_key or os.getenv("GEMINI_API_KEY") or "").strip()
        if not resolved_key or resolved_key == "DEIN_API_KEY_HIER":
            raise ValueError("Missing GEMINI_API_KEY")
        self.api_key = resolved_key
        self.default_model = (default_model or "gemini-2.5-flash").strip()

    def _resolve_model(self, model: str) -> str:
        selected = (model or "").strip().lower()
        if selected in {"pro", "reasoning", "deep"}:
            return "gemini-2.5-pro"
        if selected in {"flash", "fast"}:
            return "gemini-2.5-flash"
        if selected in {"", "auto"}:
            return self.default_model
        return model.strip()

    def generate(self, prompt: str, model: str = "auto") -> str:
        target_model = self._resolve_model(model)
        query = urllib.parse.urlencode({"key": self.api_key})
        url = (
            f"https://generativelanguage.googleapis.com/v1beta/models/"
            f"{target_model}:generateContent?{query}"
        )

        payload: dict = {
            "contents": [
                {
                    "role": "user",
                    "parts": [{"text": prompt}],
                }
            ],
            "systemInstruction": {
                "parts": [{"text": SYSTEM_PROMPT}],
            },
        }

        req = Request(
            url,
            data=json.dumps(payload).encode("utf-8"),
            headers={"Content-Type": "application/json"},
            method="POST",
        )

        try:
            with urlopen(req, timeout=30) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            body = exc.read().decode("utf-8", errors="replace")
            raise RuntimeError(f"Gemini API HTTP {exc.code}: {body}") from exc
        except URLError as exc:
            raise RuntimeError(f"Gemini API connection error: {exc.reason}") from exc

        candidates = data.get("candidates") or []
        if not candidates:
            raise RuntimeError(f"Gemini API returned no candidates: {data}")

        parts = ((candidates[0].get("content") or {}).get("parts")) or []
        text = "".join(
            part.get("text", "") for part in parts if isinstance(part, dict)
        ).strip()
        if not text:
            raise RuntimeError("Gemini API returned an empty response")
        return text


def get_llm_provider() -> LLMProvider:
    global _cached_provider, _cached_signature

    gemini_key = (os.getenv("GEMINI_API_KEY") or "").strip()
    use_ollama = (os.getenv("USE_OLLAMA", "1") or "").strip().lower() in {
        "1",
        "true",
        "yes",
        "on",
    }
    ollama_model = (os.getenv("OLLAMA_MODEL") or "llama3.2:3b").strip()
    signature = f"gem:{bool(gemini_key)}|ollama:{use_ollama}:{ollama_model}"

    if _cached_provider is not None and _cached_signature == signature:
        return _cached_provider

    if gemini_key and gemini_key != "DEIN_API_KEY_HIER":
        try:
            _cached_provider = GeminiProvider(api_key=gemini_key)
            _cached_signature = signature
            return _cached_provider
        except Exception as exc:
            logger.warning("GeminiProvider fehlgeschlagen: %s", exc)

    if use_ollama:
        try:
            _cached_provider = OllamaProvider(default_model=ollama_model)
            _cached_signature = signature
            return _cached_provider
        except (URLError, TimeoutError, Exception) as exc:
            logger.info("Ollama nicht aktiv, nutze MockProvider: %s", exc)

    _cached_provider = MockProvider()
    _cached_signature = signature
    return _cached_provider


def ask_llm(message: str, model: str = "auto") -> str:
    provider = get_llm_provider()
    return provider.generate(message, model=model)


def ask_with_rag(question: str, context: list[str], model: str = "auto") -> str:
    context_text = "\n\n".join(context).strip() or "No context provided."

    prompt = f"""Answer the user's question using the provided context.

Rules:
- Use the context as the main source of information.
- Do not invent facts that are not supported by the context.
- If the context does not contain enough information, say so clearly.

Context:
{context_text}

Question:
{question}""".strip()

    return ask_llm(prompt, model=model)


def build_tool_result_prompt(
    user_message: str,
    tool_name: str,
    tool_result: str,
) -> str:
    return f"""The user asked:
{user_message}

A tool was used:
Tool: {tool_name}
Tool result:
{tool_result}

Use the tool result to answer the user's original question.
Do not invent information.""".strip()

