import logging

from fastapi import FastAPI
from pydantic import BaseModel, Field

from agent.core import Agent


logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s"
)

logger = logging.getLogger(__name__)


app = FastAPI(
    title="Manus AI Agent",
    version="1.0.0",
    description="AI Agent with planning, tools, RAG and memory."
)


class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        description="Message sent to the AI agent."
    )


class ChatResponse(BaseModel):
    response: str
    error: str | None = None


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


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):

    logger.info("Received chat request")

    try:
        agent = Agent()

        state = agent.run(
            request.message
        )

        logger.info("Agent completed successfully")

        return ChatResponse(
            response=state.result
        )

    except Exception as e:
        logger.exception("Agent request failed")

        return ChatResponse(
            response="An error occurred while processing your request.",
            error=str(e)
        )

        
          