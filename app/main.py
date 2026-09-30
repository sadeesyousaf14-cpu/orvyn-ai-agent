from fastapi import FastAPI
from pydantic import BaseModel
from app.llm import ask_with_rag


app = FastAPI(
    title="Manus AI Agent",
    version="1.0.0"
)


class ChatRequest(BaseModel):
    message: str


@app.get("/")
def root():
    return {
        "message": "Manus AI Agent is running!"
    }


@app.get("/health")
def health():
    return {
        "status": "healthy"
    }


@app.post("/chat")
def chat(request: ChatRequest):
    from rag.qdrant import get_relevant_context

    context = get_relevant_context(request.message)
    answer = ask_with_rag(request.message, context)

    return {
        "response": answer
    }