import os

from dotenv import load_dotenv
from openai import OpenAI


load_dotenv()

api_key = os.getenv("OPENAI_API_KEY")

if not api_key or api_key == "DEIN_API_KEY_HIER":
    client = None
else:
    client = OpenAI(api_key=api_key)


MODEL = os.getenv("OPENAI_MODEL", "gpt-5-mini")


def ask_llm(message: str) -> str:
    if client is None:
        return "LLM is not connected yet. Please add an API key later."

    response = client.responses.create(
        model=MODEL,
        input=message,
    )

    return response.output_text


def ask_with_rag(question: str, context: list[str]) -> str:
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

    