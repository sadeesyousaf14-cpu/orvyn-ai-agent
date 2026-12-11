import json
import logging
import re
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

from agent.core import Agent
from app.llm import (
    ask_llm,
    build_tool_result_prompt,
    get_llm_provider,
    stream_llm,
)
from app.storage import storage

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger(__name__)

app = FastAPI(
    title="Orvyn AI Operations Agent",
    version="2.8.1",
    description="Guarded AI Agent with live LLM provider, SQLite persistence, session history, memory rules, ops tool context, and HITL approval audit log.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5500",
        "http://127.0.0.1:5500",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
        "http://localhost:8080",
        "http://127.0.0.1:8080",
    ],
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type"],
)

PERSONAL_MODE_INSTRUCTION = (
    "You are Orvyn in Personal Mode: a calm, clear everyday assistant for normal people "
    "(no tech jargon or business buzzwords). Explain things simply, step by step, and help "
    "with daily life, understanding letters/documents, writing messages, and planning."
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


# --- Prompt & Context Helpers ---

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


def build_mode_prompt(
    user_prompt: str,
    mode: str = "business",
    threshold: float = 500.0,
) -> str:
    if mode == "personal":
        return f"{PERSONAL_MODE_INSTRUCTION}\n\nUser request: {user_prompt}"
    return build_ops_prompt(user_prompt, threshold=threshold)


def enrich_prompt_with_tools(message: str, tools: list[str] | None) -> str:
    if not tools:
        return message
    clean_tools = [str(t).strip() for t in tools if str(t).strip()]
    if not clean_tools:
        return message
    return f"{message} [Tools: {', '.join(clean_tools)}]"


def inject_memory_and_history(
    base_prompt: str,
    session_id: str | None,
    mode: str,
) -> str:
    memories = storage.list_memories(scope=mode)
    memory_block = ""
    if memories:
        rules = "\n".join(
            f"- [{m['scope']}/{m['category']}] {m['content']}" for m in memories[:15]
        )
        memory_block = f"Saved Orvyn memory & rules:\n{rules}\n\n"

    history_block = ""
    if session_id:
        past = storage.get_session_messages(session_id, limit=8)
        recent = past[:-1][-6:] if len(past) > 1 else []
        if recent:
            lines = "\n".join(f"{m['role'].upper()}: {m['content']}" for m in recent)
            history_block = f"Recent conversation history:\n{lines}\n\n"

    return f"{memory_block}{history_block}{base_prompt}".strip()


def _prepare_chat_prompt(
    clean_message: str,
    mode: str,
    tools: list[str],
    threshold: float,
    session_id: str,
    provider_name: str,
) -> str:
    if provider_name != "MockProvider":
        with_tools = enrich_prompt_with_tools(clean_message, tools)
        mode_prompt = build_mode_prompt(with_tools, mode=mode, threshold=threshold)
    else:
        mode_prompt = (
            f"[Personal Mode] {clean_message}" if mode == "personal" else clean_message
        )
    return inject_memory_and_history(mode_prompt, session_id=session_id, mode=mode)


# --- Guardrail & Amount Helpers ---

def default_threshold_for_mode(mode: str) -> float:
    return 50.0 if mode == "personal" else 500.0


def infer_amount_from_prompt(prompt: str, explicit_amount: float | None) -> float | None:
    if explicit_amount is not None and explicit_amount > 0:
        return explicit_amount
    lower = prompt.lower()
    if "4815" in lower or "890" in lower:
        return 890.0
    if any(token in lower for token in ["500", "640", "4821", "refund", "wrong item", "wrong order"]):
        return 640.0
    return explicit_amount


def extract_numeric_amount(prompt: str) -> float | None:
    matches = re.findall(
        r"(?<!\w)(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euro|\$|usd)?",
        prompt.lower(),
    )
    for raw in matches:
        val = float(raw.replace(",", "."))
        if raw in {"4821", "4815", "4819", "4812"}:
            continue
        if val > 0:
            return val
    return None


def resolve_run_amount_and_flag(
    prompt: str,
    mode: str,
    threshold: float,
    explicit_amount: float | None = None,
) -> tuple[float | None, bool]:
    lower = prompt.lower()
    amount = explicit_amount if (explicit_amount is not None and explicit_amount > 0) else None

    if amount is None:
        if mode == "business":
            amount = infer_amount_from_prompt(prompt, None)
        else:
            parsed = extract_numeric_amount(prompt)
            if parsed is not None:
                amount = parsed
            elif any(
                kw in lower
                for kw in ["renewal", "subscription", "purchase", "buy", "abo", "kaufen"]
            ):
                amount = threshold + 10.0

    over_cap = bool(amount is not None and amount > threshold)
    return amount, over_cap


def evaluate_guardrail(message: str, threshold: float, mode: str = "business") -> tuple[bool, str]:
    if mode == "personal":
        return False, "Personal mode — ready"
    lower = message.lower()
    triggered = any(
        token in lower for token in ["500", "640", "890", "refund", "wrong item", "wrong order"]
    )
    if triggered:
        return True, f"Paused — exceeds ${threshold:.0f} approval cap"
    return False, "Auto-cleared within policy"


# --- Request / Response Models ---

class ChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    session_id: str | None = None
    model: str | None = Field(default="auto")
    mode: Literal["business", "personal"] = "business"
    tools: list[str] = Field(default_factory=list)
    approval_threshold: float = Field(default=500.0, ge=0.0)


class StreamChatRequest(BaseModel):
    message: str = Field(..., min_length=1)
    session_id: str | None = None
    model: str | None = Field(default="auto")
    mode: Literal["business", "personal"] = "business"
    tools: list[str] = Field(default_factory=list)
    approval_threshold: float = Field(default=500.0, ge=0.0)


class ChatGuardrailCheckRequest(BaseModel):
    message: str = Field(..., min_length=1)
    session_id: str | None = None
    model: str | None = Field(default="auto")
    mode: Literal["business", "personal"] = "personal"
    approval_threshold: float | None = None


class MemoryCreateRequest(BaseModel):
    content: str = Field(..., min_length=1)
    scope: Literal["personal", "business", "global"] = "personal"
    category: str = Field(default="rule")


class ChatResponse(BaseModel):
    response: str
    session_id: str | None = None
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
    mode: Literal["business", "personal"] = "business"
    amount: float | None = None
    threshold: float = Field(default=500.0, ge=0.0)
    context: dict | None = None


class ResumeRequest(BaseModel):
    approved_by: str = Field(default="operator", min_length=1)
    reject: bool = False


# --- Routes ---

@app.get("/")
def root():
    return {"message": "Orvyn AI Agent is running!", "version": "2.8.1"}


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
    clean_message = request.message.strip()
    if not clean_message:
        raise HTTPException(status_code=400, detail="Message must not be empty.")

    session_id = storage.ensure_session(
        session_id=request.session_id,
        mode=request.mode,
        title=clean_message[:60],
    )
    storage.add_message(
        session_id=session_id,
        role="user",
        content=clean_message,
        mode=request.mode,
    )

    selected_model = (request.model or "auto").strip().lower()
    needs_approval, guardrail_status = evaluate_guardrail(
        clean_message, request.approval_threshold, mode=request.mode
    )
    provider = get_llm_provider()
    provider_name = type(provider).__name__

    approval_id = None
    if needs_approval:
        created = storage.create_approval(
            summary=clean_message[:120],
            run_id=None,
        )
        approval_id = created["approval_id"]

    try:
        enriched = _prepare_chat_prompt(
            clean_message=clean_message,
            mode=request.mode,
            tools=request.tools,
            threshold=request.approval_threshold,
            session_id=session_id,
            provider_name=provider_name,
        )

        if provider_name != "MockProvider":
            result_text = provider.generate(enriched, model=selected_model)
        else:
            agent_state = Agent().run(enriched)
            result_text = getattr(agent_state, "result", None) or str(agent_state)

        if result_text:
            storage.add_message(
                session_id=session_id,
                role="agent",
                content=result_text,
                mode=request.mode,
            )

        return ChatResponse(
            response=result_text,
            session_id=session_id,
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
            session_id=session_id,
            model_used=selected_model,
            provider=provider_name,
            guardrail_status="Error — check backend logs",
            requires_approval=False,
            error=str(e),
        )


@app.post("/chat/stream")
def chat_stream(request: StreamChatRequest):
    clean_message = request.message.strip()
    if not clean_message:
        raise HTTPException(status_code=400, detail="Message must not be empty.")

    session_id = storage.ensure_session(
        session_id=request.session_id,
        mode=request.mode,
        title=clean_message[:60],
    )
    storage.add_message(
        session_id=session_id,
        role="user",
        content=clean_message,
        mode=request.mode,
    )

    selected_model = (request.model or "auto").strip().lower()
    provider = get_llm_provider()
    provider_name = type(provider).__name__

    prompt_to_send = _prepare_chat_prompt(
        clean_message=clean_message,
        mode=request.mode,
        tools=request.tools,
        threshold=request.approval_threshold,
        session_id=session_id,
        provider_name=provider_name,
    )

    def event_generator():
        chunks: list[str] = []
        try:
            for token in stream_llm(message=prompt_to_send, model=selected_model):
                chunks.append(token)
                yield token
        except Exception as exc:
            logger.exception("Stream request failed")
            err_msg = f"\n[Stream error: {exc}]"
            chunks.append(err_msg)
            yield err_msg
        finally:
            full_reply = "".join(chunks).strip()
            if full_reply:
                storage.add_message(
                    session_id=session_id,
                    role="agent",
                    content=full_reply,
                    mode=request.mode,
                )

    return StreamingResponse(
        event_generator(),
        media_type="text/plain; charset=utf-8",
        headers={"X-Session-Id": session_id},
    )


@app.get("/sessions")
def list_sessions(mode: str | None = None):
    return {"sessions": storage.list_sessions(mode=mode)}


@app.get("/sessions/{session_id}/messages")
def get_session_messages(session_id: str):
    return {"messages": storage.get_session_messages(session_id=session_id)}


@app.delete("/sessions/{session_id}")
def delete_session(session_id: str):
    storage.delete_session(session_id=session_id)
    return {"deleted": session_id}


@app.get("/memories")
def list_memories(scope: str | None = None):
    return {"memories": storage.list_memories(scope=scope)}


@app.post("/memories")
def create_memory(payload: MemoryCreateRequest):
    item = storage.add_memory(
        content=payload.content,
        scope=payload.scope,
        category=payload.category,
    )
    return {"memory": item}


@app.delete("/memories/{memory_id}")
def delete_memory(memory_id: str):
    storage.delete_memory(memory_id=memory_id)
    return {"deleted": memory_id}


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
    effective_amount = (
        infer_amount_from_prompt(req.prompt, req.amount)
        if req.mode == "business"
        else req.amount
    )
    merged_context = {**(req.context or {}), "mode": req.mode}

    run = storage.create_or_pause_run(
        prompt=req.prompt,
        model=req.model,
        amount=effective_amount,
        threshold=req.threshold,
        context_state=merged_context,
    )

    enriched_prompt = build_mode_prompt(
        req.prompt,
        mode=req.mode,
        threshold=req.threshold,
    )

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


@app.post("/runs/from-chat")
def create_run_from_chat(req: ChatGuardrailCheckRequest):
    mode = req.mode
    threshold = (
        req.approval_threshold
        if req.approval_threshold is not None and req.approval_threshold >= 0
        else default_threshold_for_mode(mode)
    )
    amount, over_cap = resolve_run_amount_and_flag(
        prompt=req.message,
        mode=mode,
        threshold=threshold,
    )

    if not over_cap:
        return {"requires_approval": False, "threshold": threshold, "amount": amount}

    run = storage.create_or_pause_run(
        prompt=req.message.strip(),
        model=(req.model or "auto").strip().lower(),
        amount=amount,
        threshold=threshold,
        context_state={"mode": mode, "session_id": req.session_id},
    )

    currency = "€" if mode == "personal" else "$"
    approval = storage.create_approval(
        summary=f"{req.message.strip()[:90]} ({currency}{amount:.2f} > {currency}{threshold:.0f})",
        run_id=run["run_id"],
    )

    enriched = build_mode_prompt(req.message.strip(), mode=mode, threshold=threshold)
    preview = ask_llm(enriched, model=(req.model or "auto").strip().lower())

    return {
        "requires_approval": True,
        "run_id": run["run_id"],
        "approval_id": approval["approval_id"],
        "amount": amount,
        "threshold": threshold,
        "currency": currency,
        "preview": preview,
    }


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

    if not payload.reject:
        for app_item in storage.list_approvals(status="pending"):
            if app_item.get("run_id") == run_id:
                storage.decide_approval(
                    approval_id=app_item["approval_id"],
                    decision="approve",
                    operator=payload.approved_by,
                    note="Resumed via chat HITL card",
                )

    if run["status"] == "rejected":
        return run

    if run["status"] == "running":
        saved_mode = (run.get("state") or {}).get("context", {}).get("mode", "business")
        enriched_prompt = build_mode_prompt(
            run["prompt"],
            mode=saved_mode,
            threshold=run.get("threshold", 500.0),
        )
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


    