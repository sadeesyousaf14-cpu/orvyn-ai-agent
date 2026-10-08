import os

from dotenv import load_dotenv

from openai import OpenAI

from app.llm_interface import LLMProvider
from app.gemini_provider import GeminiProvider
from app.mock_provider import MockProvider


load_dotenv()


# OpenAI-Konfiguration
api_key = os.getenv("OPENAI_API_KEY")

if not api_key or api_key == "DEIN_API_KEY_HIER":
    client = None
else:
    client = OpenAI(api_key=api_key)


MODEL = os.getenv("OPENAI_MODEL", "gpt-5-mini")


def get_llm_provider() -> LLMProvider:

    gemini_key = os.getenv("GEMINI_API_KEY")

    if gemini_key and gemini_key != "DEIN_API_KEY_HIER":
        return GeminiProvider()

    return MockProvider()


def ask_llm(message: str) -> str:

    provider = get_llm_provider()

    return provider.generate(message)


def ask_with_rag(
    question: str,
    context: list[str]
) -> str:

    context_text = "\n\n".join(context)

    prompt = f"""
Answer the user's question using the provided context.

Rules:

- Use the context as the main source of information.
- Do not invent facts that are not supported by the context.
- If the context does not contain enough information, say so clearly.

Context:

{context_text}

Question:

{question}
"""

    return ask_llm(prompt)


def build_tool_result_prompt(
    user_message: str,
    tool_name: str,
    tool_result: str
) -> str:

    return f"""
The user asked:

{user_message}

A tool was used:

Tool:

{tool_name}

Tool result:

{tool_result}

Use the tool result to answer the user's original question.

Do not invent information.
"""

