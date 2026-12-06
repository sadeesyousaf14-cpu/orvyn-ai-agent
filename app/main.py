import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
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

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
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


# ORVYN AI - Model status endpoint

@app.get("/model-status")
def model_status():
    from app.llm import get_llm_provider

    provider = get_llm_provider()
    provider_name = type(provider).__name__

    return {
        "provider": provider_name,
        "mode": (
            "demo"
            if provider_name == "MockProvider"
            else "configured"
        )
    }
        
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


class ChatRequest(BaseModel):
    message: str = Field(
        ...,
        min_length=1,
        description="Message sent to the AI agent."
    )
    model: str | None = Field(
        default="auto",
        description="Selected model mode from frontend."
    )

@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    logger.info("Received chat request (model=%s)", request.model)
    try:
        agent = Agent()
        state = agent.run(request.message)
        logger.info("Agent completed successfully")
        return ChatResponse(response=state.result)
    except Exception as e:
        logger.exception("Agent request failed")
        return ChatResponse(
            response="An error occurred while processing your request.",
            error=str(e)
        )



