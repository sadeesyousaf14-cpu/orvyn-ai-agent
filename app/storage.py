from __future__ import annotations

from datetime import datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any, Literal
import uuid

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "orvyn.db"


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class OrvynStorage:
    """SQLite-Persistenz für Chats, Memory/Regeln, Runs, Approvals und Audit-Logs."""

    def __init__(self, db_path: str | Path | None = None):
        self.db_path = Path(db_path) if db_path else DEFAULT_DB_PATH
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._init_db()
        self._seed_default_approval()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_db(self) -> None:
        with self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS chat_sessions (
                    session_id TEXT PRIMARY KEY,
                    title TEXT NOT NULL,
                    mode TEXT NOT NULL DEFAULT 'personal',
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS chat_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    session_id TEXT NOT NULL,
                    role TEXT NOT NULL,
                    content TEXT NOT NULL,
                    mode TEXT NOT NULL DEFAULT 'personal',
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (session_id) REFERENCES chat_sessions(session_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS memories (
                    memory_id TEXT PRIMARY KEY,
                    scope TEXT NOT NULL DEFAULT 'personal',
                    category TEXT NOT NULL DEFAULT 'rule',
                    content TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS workflow_runs (
                    run_id TEXT PRIMARY KEY,
                    status TEXT NOT NULL,
                    prompt TEXT NOT NULL,
                    model TEXT NOT NULL DEFAULT 'auto',
                    amount REAL,
                    threshold REAL NOT NULL DEFAULT 500.0,
                    requires_approval INTEGER NOT NULL DEFAULT 0,
                    approved_by TEXT,
                    state_json TEXT NOT NULL,
                    output_text TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS approvals (
                    approval_id TEXT PRIMARY KEY,
                    run_id TEXT,
                    summary TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'pending',
                    operator TEXT,
                    decided_at TEXT,
                    note TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    FOREIGN KEY (run_id) REFERENCES workflow_runs(run_id)
                );

                CREATE TABLE IF NOT EXISTS audit_logs (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    run_id TEXT NOT NULL,
                    event_type TEXT NOT NULL,
                    actor TEXT NOT NULL DEFAULT 'system',
                    detail_json TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (run_id) REFERENCES workflow_runs(run_id)
                );

                CREATE INDEX IF NOT EXISTS idx_messages_session_id
                    ON chat_messages(session_id, id);
                CREATE INDEX IF NOT EXISTS idx_memories_scope
                    ON memories(scope);
                CREATE INDEX IF NOT EXISTS idx_runs_status
                    ON workflow_runs(status);
                CREATE INDEX IF NOT EXISTS idx_approvals_status
                    ON approvals(status);
                CREATE INDEX IF NOT EXISTS idx_audit_run_id
                    ON audit_logs(run_id);
                """
            )

    def _seed_default_approval(self) -> None:
        if self.get_approval("4821") is None:
            self.create_approval(
                approval_id="4821",
                summary="Refund & replacement review for Order #4821 ($640.00)",
                run_id=None,
            )

    # --- Chat Sessions & History ---

    def ensure_session(
        self,
        session_id: str | None,
        mode: str = "personal",
        title: str = "New chat",
    ) -> str:
        sid = (session_id or "").strip() or str(uuid.uuid4())
        now = _utc_now()
        clean_mode = mode if mode in {"personal", "business"} else "personal"
        clean_title = (title or "New chat").strip()[:80] or "New chat"

        with self._connect() as conn:
            row = conn.execute(
                "SELECT session_id FROM chat_sessions WHERE session_id = ?",
                (sid,),
            ).fetchone()
            if not row:
                conn.execute(
                    """
                    INSERT INTO chat_sessions (session_id, title, mode, created_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (sid, clean_title, clean_mode, now, now),
                )
        return sid

    def add_message(
        self,
        session_id: str,
        role: str,
        content: str,
        mode: str = "personal",
    ) -> dict[str, Any]:
        now = _utc_now()
        clean_mode = mode if mode in {"personal", "business"} else "personal"
        clean_content = content.strip()
        sid = self.ensure_session(
            session_id=session_id,
            mode=clean_mode,
            title=clean_content[:60] if role == "user" else "New chat",
        )

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO chat_messages (session_id, role, content, mode, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (sid, role, clean_content, clean_mode, now),
            )
            if role == "user" and clean_content:
                conn.execute(
                    """
                    UPDATE chat_sessions
                    SET title = CASE WHEN title = 'New chat' THEN ? ELSE title END,
                        mode = ?,
                        updated_at = ?
                    WHERE session_id = ?
                    """,
                    (clean_content[:60], clean_mode, now, sid),
                )
            else:
                conn.execute(
                    "UPDATE chat_sessions SET updated_at = ? WHERE session_id = ?",
                    (now, sid),
                )

        return {
            "session_id": sid,
            "role": role,
            "content": clean_content,
            "mode": clean_mode,
            "created_at": now,
        }

    def list_sessions(
        self,
        mode: str | None = None,
        limit: int = 30,
    ) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if mode in {"personal", "business"}:
                rows = conn.execute(
                    """
                    SELECT session_id, title, mode, created_at, updated_at
                    FROM chat_sessions
                    WHERE mode = ?
                    ORDER BY updated_at DESC
                    LIMIT ?
                    """,
                    (mode, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT session_id, title, mode, created_at, updated_at
                    FROM chat_sessions
                    ORDER BY updated_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
        return [dict(r) for r in rows]

    def get_session_messages(
        self,
        session_id: str,
        limit: int = 100,
    ) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                """
                SELECT id, session_id, role, content, mode, created_at
                FROM chat_messages
                WHERE session_id = ?
                ORDER BY id ASC
                LIMIT ?
                """,
                (session_id, limit),
            ).fetchall()
        return [dict(r) for r in rows]

    def delete_session(self, session_id: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM chat_sessions WHERE session_id = ?",
                (session_id,),
            )

    # --- Persistent Memory & Rules ---

    def add_memory(
        self,
        content: str,
        scope: str = "personal",
        category: str = "rule",
    ) -> dict[str, Any]:
        mid = str(uuid.uuid4())[:8]
        now = _utc_now()
        clean_scope = scope if scope in {"personal", "business", "global"} else "personal"
        clean_category = (category or "rule").strip() or "rule"
        clean_content = content.strip()

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO memories (memory_id, scope, category, content, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (mid, clean_scope, clean_category, clean_content, now),
            )

        return {
            "memory_id": mid,
            "scope": clean_scope,
            "category": clean_category,
            "content": clean_content,
            "created_at": now,
        }

    def list_memories(self, scope: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if scope in {"personal", "business", "global"}:
                rows = conn.execute(
                    """
                    SELECT memory_id, scope, category, content, created_at
                    FROM memories
                    WHERE scope IN (?, 'global')
                    ORDER BY created_at DESC
                    """,
                    (scope,),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT memory_id, scope, category, content, created_at
                    FROM memories
                    ORDER BY created_at DESC
                    """
                ).fetchall()
        return [dict(r) for r in rows]

    def delete_memory(self, memory_id: str) -> None:
        with self._connect() as conn:
            conn.execute(
                "DELETE FROM memories WHERE memory_id = ?",
                (memory_id,),
            )

    # --- Audit & Approvals ---

    def ensure_audit_run(self, run_id: str, prompt_label: str = "system_event") -> str:
        """Stellt sicher, dass für Foreign-Key-Integrität in audit_logs ein Run-Eintrag existiert."""
        if self.get_run(run_id) is None:
            now = _utc_now()
            with self._connect() as conn:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO workflow_runs (
                        run_id, status, prompt, model, amount, threshold,
                        requires_approval, approved_by, state_json, output_text,
                        created_at, updated_at
                    )
                    VALUES (?, 'completed', ?, 'system', NULL, 500.0, 0, NULL, ?, NULL, ?, ?)
                    """,
                    (
                        run_id,
                        prompt_label,
                        json.dumps({"step": "system_anchor"}, ensure_ascii=False),
                        now,
                        now,
                    ),
                )
        return run_id

    def next_approval_id(self) -> str:
        with self._connect() as conn:
            rows = conn.execute("SELECT approval_id FROM approvals").fetchall()
        numeric_ids = [
            int(r["approval_id"]) for r in rows if str(r["approval_id"]).isdigit()
        ]
        base = max(numeric_ids) if numeric_ids else 4821
        return str(base + 1)

    def create_approval(
        self,
        summary: str,
        approval_id: str | None = None,
        run_id: str | None = None,
    ) -> dict[str, Any]:
        aid = approval_id or self.next_approval_id()
        now = _utc_now()
        with self._connect() as conn:
            conn.execute(
                """
                INSERT OR IGNORE INTO approvals (
                    approval_id, run_id, summary, status, operator,
                    decided_at, note, created_at, updated_at
                )
                VALUES (?, ?, ?, 'pending', NULL, NULL, NULL, ?, ?)
                """,
                (aid, run_id, summary, now, now),
            )
        return self.get_approval(aid)  # type: ignore[return-value]

    def get_approval(self, approval_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM approvals WHERE approval_id = ?",
                (approval_id,),
            ).fetchone()
            if not row:
                return None
            return self._row_to_approval_dict(row)

    def list_approvals(self, status: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if status:
                rows = conn.execute(
                    """
                    SELECT * FROM approvals
                    WHERE status = ?
                    ORDER BY created_at DESC
                    """,
                    (status,),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM approvals
                    ORDER BY created_at DESC
                    """
                ).fetchall()
            return [self._row_to_approval_dict(r) for r in rows]

    def decide_approval(
        self,
        approval_id: str,
        decision: Literal["approve", "decline"],
        operator: str = "Operations Lead",
        note: str | None = None,
    ) -> dict[str, Any]:
        existing = self.get_approval(approval_id)
        if not existing:
            raise KeyError(f"Approval #{approval_id} not found")

        decided_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")
        status: Literal["approved", "declined"] = (
            "approved" if decision == "approve" else "declined"
        )
        now = _utc_now()

        with self._connect() as conn:
            conn.execute(
                """
                UPDATE approvals
                SET status = ?,
                    operator = ?,
                    decided_at = ?,
                    note = ?,
                    updated_at = ?
                WHERE approval_id = ?
                """,
                (status, operator, decided_at, note, now, approval_id),
            )

        target_run_id = existing.get("run_id") or self.ensure_audit_run(
            f"approval_{approval_id}", f"Approval #{approval_id}"
        )
        self.append_audit(
            run_id=target_run_id,
            event_type=f"approval_{status}",
            detail={
                "approval_id": approval_id,
                "decided_at": decided_at,
                "note": note,
            },
            actor=operator,
        )
        return self.get_approval(approval_id)  # type: ignore[return-value]

    def append_audit(
        self,
        run_id: str,
        event_type: str,
        detail: dict[str, Any] | None = None,
        actor: str = "system",
    ) -> None:
        self.ensure_audit_run(run_id)
        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO audit_logs (run_id, event_type, actor, detail_json, created_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    run_id,
                    event_type,
                    actor,
                    json.dumps(detail or {}, ensure_ascii=False),
                    _utc_now(),
                ),
            )

    # --- Workflow Runs ---

    def create_or_pause_run(
        self,
        prompt: str,
        model: str = "auto",
        amount: float | None = None,
        threshold: float = 500.0,
        context_state: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Startet einen Run oder pausiert ihn bei Überschreitung des Schwellenwerts."""
        run_id = f"run_{uuid.uuid4().hex[:12]}"
        now = _utc_now()
        needs_approval = bool(amount is not None and amount > threshold)
        status = "pending_approval" if needs_approval else "running"

        state = {
            "step": "awaiting_approval" if needs_approval else "ready_for_llm",
            "context": context_state or {},
        }

        with self._connect() as conn:
            conn.execute(
                """
                INSERT INTO workflow_runs (
                    run_id, status, prompt, model, amount, threshold,
                    requires_approval, approved_by, state_json, output_text,
                    created_at, updated_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, ?)
                """,
                (
                    run_id,
                    status,
                    prompt,
                    model,
                    amount,
                    threshold,
                    1 if needs_approval else 0,
                    json.dumps(state, ensure_ascii=False),
                    now,
                    now,
                ),
            )

        self.append_audit(
            run_id=run_id,
            event_type="run_paused" if needs_approval else "run_started",
            detail={
                "status": status,
                "amount": amount,
                "threshold": threshold,
                "model": model,
            },
            actor="guardrail",
        )
        return self.get_run(run_id)  # type: ignore[return-value]

    def complete_run(
        self,
        run_id: str,
        output_text: str,
        extra_state: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """Markiert einen laufenden Run als abgeschlossen und speichert das Ergebnis."""
        now = _utc_now()
        run = self.get_run(run_id)
        if not run:
            raise KeyError(f"Unknown run_id: {run_id}")

        state = dict(run["state"])
        state["step"] = "completed"
        if extra_state:
            state.update(extra_state)

        with self._connect() as conn:
            conn.execute(
                """
                UPDATE workflow_runs
                SET status = 'completed',
                    output_text = ?,
                    state_json = ?,
                    updated_at = ?
                WHERE run_id = ?
                """,
                (
                    output_text,
                    json.dumps(state, ensure_ascii=False),
                    now,
                    run_id,
                ),
            )

        self.append_audit(
            run_id=run_id,
            event_type="run_completed",
            detail={"output_length": len(output_text)},
            actor="orvyn",
        )
        return self.get_run(run_id)  # type: ignore[return-value]

    def resume_run(
        self,
        run_id: str,
        approved_by: str = "operator",
        reject: bool = False,
    ) -> dict[str, Any]:
        """Gibt einen pausierten Run frei (oder lehnt ihn ab) und setzt ihn auf 'running'/'rejected'."""
        now = _utc_now()
        run = self.get_run(run_id)
        if not run:
            raise KeyError(f"Unknown run_id: {run_id}")

        if run["status"] != "pending_approval":
            return run

        new_status = "rejected" if reject else "running"
        state = dict(run["state"])
        state["step"] = "rejected" if reject else "resumed_for_llm"

        with self._connect() as conn:
            conn.execute(
                """
                UPDATE workflow_runs
                SET status = ?,
                    approved_by = ?,
                    state_json = ?,
                    updated_at = ?
                WHERE run_id = ?
                """,
                (
                    new_status,
                    approved_by,
                    json.dumps(state, ensure_ascii=False),
                    now,
                    run_id,
                ),
            )

        self.append_audit(
            run_id=run_id,
            event_type="run_rejected" if reject else "run_resumed",
            detail={"approved_by": approved_by, "status": new_status},
            actor=approved_by,
        )
        return self.get_run(run_id)  # type: ignore[return-value]

    def get_run(self, run_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM workflow_runs WHERE run_id = ?",
                (run_id,),
            ).fetchone()
            if not row:
                return None
            return self._row_to_run_dict(row)

    def list_runs(self, status: str | None = None, limit: int = 50) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if status:
                rows = conn.execute(
                    """
                    SELECT * FROM workflow_runs
                    WHERE status = ?
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    (status, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM workflow_runs
                    ORDER BY created_at DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()
            return [self._row_to_run_dict(r) for r in rows]

    def get_audit_logs(self, run_id: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if run_id:
                rows = conn.execute(
                    """
                    SELECT * FROM audit_logs
                    WHERE run_id = ?
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (run_id, limit),
                ).fetchall()
            else:
                rows = conn.execute(
                    """
                    SELECT * FROM audit_logs
                    ORDER BY id DESC
                    LIMIT ?
                    """,
                    (limit,),
                ).fetchall()

            return [
                {
                    "id": r["id"],
                    "run_id": r["run_id"],
                    "event_type": r["event_type"],
                    "actor": r["actor"],
                    "detail": json.loads(r["detail_json"]),
                    "created_at": r["created_at"],
                }
                for r in rows
            ]

    @staticmethod
    def _row_to_run_dict(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "run_id": row["run_id"],
            "status": row["status"],
            "prompt": row["prompt"],
            "model": row["model"],
            "amount": row["amount"],
            "threshold": row["threshold"],
            "requires_approval": bool(row["requires_approval"]),
            "approved_by": row["approved_by"],
            "state": json.loads(row["state_json"]),
            "output_text": row["output_text"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }

    @staticmethod
    def _row_to_approval_dict(row: sqlite3.Row) -> dict[str, Any]:
        return {
            "approval_id": row["approval_id"],
            "run_id": row["run_id"],
            "summary": row["summary"],
            "status": row["status"],
            "operator": row["operator"],
            "decided_at": row["decided_at"],
            "note": row["note"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }


storage = OrvynStorage()

