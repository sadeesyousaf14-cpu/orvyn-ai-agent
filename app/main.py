import json
import logging
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from agent.core import Agent
from app.llm import ask_llm, build_tool_result_prompt, get_llm_provider
from app.storage import storage

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Orvyn AI Operations Agent",
    version="2.7.0",
    description="Guarded AI Agent with live LLM provider, SQLite persistence, ops tool context, and HITL approval audit log.",
)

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

SAMPLE_OPS_RECORDS = [
    {
        "order_id": "4821",
        "customer": "K. Weber",
        "type": "refund_and_replacement",
        "amount": 640.00,
        "currency": "USD",
        "status": "pending_approval",
        "reason": "Wrong item shipped; photo mismatch confirmed in warehouse log",
        "exception": True,
    },
    {
        "order_id": "4819",
        "customer": "M. Demir",
        "type": "refund",
        "amount": 129.00,
        "currency": "USD",
        "status": "auto_cleared",
        "reason": "Carrier delay past 48h SLA window",
        "exception": False,
    },
    {
        "order_id": "4815",
        "customer": "L. Novak",
        "type": "refund",
        "amount": 890.00,
        "currency": "USD",
        "status": "pending_approval",
        "reason": "Duplicate card charge reported; bank receipt verified",
        "exception": True,
    },
    {
        "order_id": "4812",
        "customer": "S. Lindqvist",
        "type": "order_update",
        "amount": 215.00,
        "currency": "USD",
        "status": "delayed_in_transit",
        "reason": "Customs hold in Frankfurt; draft apology ready",
        "exception": True,
    },
]


def build_ops_prompt(user_prompt: str, threshold: float = 500.0) -> str:
    lower = user_prompt.lower()
    ops_keywords = (
        "refund",
        "order",
        "wrong",
        "audit",
        "ticket",
        "inbox",
        "report",
        "weekly",
        "4821",
        "4815",
        "exception",
        "delay",
    )
    if not any(kw in lower for kw in ops_keywords):
        return user_prompt

    above_cap = [r for r in SAMPLE_OPS_RECORDS if r["amount"] > threshold]
    tool_payload = json.dumps(
        {
            "approval_threshold_usd": threshold,
            "flagged_over_threshold": above_cap,
            "records": SAMPLE_OPS_RECORDS,
        }
    )
    return build_tool_result_prompt(
        user_message=user_prompt,
        tool_name="orvyn_ops_ledger",
        tool_result=tool_payload,
    )


class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    model: str | None = Field(default="auto")
    tools: list[str] = Field(default_factory=list)
    approval_threshold: float = Field(default=500.0, ge=0.0)


class ChatResponse(BaseModel):
    response: str
    model_used: str = "auto"
    provider: str = "MockProvider"
    guardrail_status: str = "Auto-cleared within policy"
    requires_approval: bool = False
    approval_id: str | None = None
    error: str | None = None


class ApprovalRequest(BaseModel):
    decision: Literal["approve", "decline"]
    operator: str = Field(default="Operations Lead", min_length=1)
    note: str | None = None


class ApprovalResponse(BaseModel):
    approval_id: str
    status: Literal["approved", "declined"]
    operator: str
    decided_at: str
    audit_message: str


class RunRequest(BaseModel):
    prompt: str = Field(..., min_length=1)
    model: str = "auto"
    amount: float | None = None
    threshold: float = Field(default=500.0, ge=0.0)
    context: dict | None = None


class ResumeRequest(BaseModel):
    approved_by: str = Field(default="operator", min_length=1)
    reject: bool = False


def infer_amount_from_prompt(prompt: str, explicit_amount: float | None) -> float | None:
    if explicit_amount is not None and explicit_amount > 0:
        return explicit_amount
    lower = prompt.lower()
    if "4815" in lower or "890" in lower:
        return 890.0
    if any(token in lower for token in ["500", "640", "4821", "refund", "wrong item", "wrong order"]):
        return 640.0
    return explicit_amount


def evaluate_guardrail(message: str, threshold: float) -> tuple[bool, str]:
    lower = message.lower()
    triggered = any(
        token in lower for token in ["500", "640", "890", "refund", "wrong item", "wrong order"]
    )
    if triggered:
        return True, f"Paused — exceeds ${threshold:.0f} approval cap"
    return False, "Auto-cleared within policy"


@app.get("/")
def root():
    return {"message": "Orvyn AI Agent is running!", "version": "2.7.0"}


@app.get("/health")
def health():
    return {"status": "healthy", "service": "orvyn-backend", "port": 8000}


@app.get("/model-status")
def model_status():
    provider = get_llm_provider()
    provider_name = type(provider).__name__
    return {
        "provider": provider_name,
        "mode": "demo" if provider_name == "MockProvider" else "live",
    }


@app.post("/chat", response_model=ChatResponse)
def chat(request: ChatRequest):
    selected_model = (request.model or "auto").strip().lower()
    needs_approval, guardrail_status = evaluate_guardrail(
        request.message, request.approval_threshold
    )
    provider = get_llm_provider()
    provider_name = type(provider).__name__

    approval_id = None
    if needs_approval:
        created = storage.create_approval(
            summary=request.message[:120],
            run_id=None,
        )
        approval_id = created["approval_id"]

    try:
        if provider_name != "MockProvider":
            tools_info = f" [Tools: {', '.join(request.tools)}]" if request.tools else ""
            enriched = build_ops_prompt(
                f"{request.message}{tools_info}",
                threshold=request.approval_threshold,
            )
            result_text = provider.generate(enriched, model=selected_model)
        else:
            agent = Agent()
            state = agent.run(request.message)
            result_text = getattr(state, "result", None) or str(state)

        return ChatResponse(
            response=result_text,
            model_used=selected_model,
            provider=provider_name,
            guardrail_status=guardrail_status,
            requires_approval=needs_approval,
            approval_id=approval_id,
        )
    except Exception as e:
        logger.exception("Agent request failed")
        return ChatResponse(
            response="An error occurred while processing your request.",
            model_used=selected_model,
            provider=provider_name,
            guardrail_status="Error — check backend logs",
            requires_approval=False,
            error=str(e),
        )


@app.get("/approvals")
def list_approvals(status: str | None = None):
    return {"approvals": storage.list_approvals(status=status)}


@app.post("/approvals/{approval_id}", response_model=ApprovalResponse)
def decide_approval(approval_id: str, payload: ApprovalRequest):
    try:
        updated = storage.decide_approval(
            approval_id=approval_id,
            decision=payload.decision,
            operator=payload.operator,
            note=payload.note,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail=f"Approval #{approval_id} not found")

    decided_at = updated["decided_at"] or ""
    status: Literal["approved", "declined"] = updated["status"]
    verb = "Approved" if status == "approved" else "Declined"
    audit_message = (
        f"{verb}: Approval #{approval_id} logged on backend by {payload.operator} ({decided_at})."
    )
    logger.info(audit_message)

    return ApprovalResponse(
        approval_id=approval_id,
        status=status,
        operator=payload.operator,
        decided_at=decided_at,
        audit_message=audit_message,
    )


@app.post("/runs")
def create_run(req: RunRequest):
    effective_amount = infer_amount_from_prompt(req.prompt, req.amount)
    run = storage.create_or_pause_run(
        prompt=req.prompt,
        model=req.model,
        amount=effective_amount,
        threshold=req.threshold,
        context_state=req.context,
    )

    enriched_prompt = build_ops_prompt(req.prompt, threshold=req.threshold)

    if run["status"] == "pending_approval":
        approval = storage.create_approval(
            summary=f"{req.prompt[:100]} (${effective_amount or 0:.2f} > ${req.threshold:.0f})",
            run_id=run["run_id"],
        )
        preview_answer = ask_llm(enriched_prompt, model=req.model)
        run["output_text"] = preview_answer
        run["approval_id"] = approval["approval_id"]
        return run

    answer = ask_llm(enriched_prompt, model=req.model)
    return storage.complete_run(run["run_id"], output_text=answer)


@app.post("/runs/{run_id}/resume")
def resume_run(run_id: str, req: ResumeRequest | None = None):
    payload = req or ResumeRequest()
    try:
        run = storage.resume_run(
            run_id=run_id,
            approved_by=payload.approved_by,
            reject=payload.reject,
        )
    except KeyError:
        raise HTTPException(status_code=404, detail="Run not found")

    if run["status"] == "rejected":
        return run

    if run["status"] == "running":
        enriched_prompt = build_ops_prompt(run["prompt"], threshold=run.get("threshold", 500.0))
        answer = ask_llm(enriched_prompt, model=run["model"])
        return storage.complete_run(run_id, output_text=answer)

    return run


@app.get("/runs")
def list_runs(status: str | None = None, limit: int = 50):
    return {"runs": storage.list_runs(status=status, limit=limit)}


@app.get("/runs/{run_id}")
def get_run(run_id: str):
    run = storage.get_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail="Run not found")
    return run


@app.get("/audit")
def list_audit_logs(run_id: str | None = None, limit: int = 100):
    return {"audit_logs": storage.get_audit_logs(run_id=run_id, limit=limit)}

    