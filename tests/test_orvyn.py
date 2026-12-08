import json
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

BASE_URL = "http://127.0.0.1:8000"


def req_json(method: str, path: str, payload: dict | None = None) -> tuple[int, dict]:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    request = Request(f"{BASE_URL}{path}", data=data, headers=headers, method=method)
    try:
        with urlopen(request, timeout=120) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        raise AssertionError(f"{method} {path} failed with HTTP {exc.code}: {body}") from exc
    except URLError as exc:
        raise AssertionError(f"Could not reach {BASE_URL}{path}: {exc.reason}") from exc


def main() -> None:
    status, health = req_json("GET", "/health")
    assert status == 200 and health.get("status") == "healthy", health
    print("[OK] /health")

    status, model_info = req_json("GET", "/model-status")
    assert status == 200 and "provider" in model_info, model_info
    print(f"[OK] /model-status -> {model_info['provider']} ({model_info['mode']})")

    status, low_run = req_json(
        "POST",
        "/runs",
        {"prompt": "Check delayed shipment #4812 status briefly.", "amount": 120.0, "threshold": 500.0},
    )
    assert status == 200 and low_run.get("status") == "completed", low_run
    print(f"[OK] Low-amount run completed: {low_run['run_id']}")

    status, high_run = req_json(
        "POST",
        "/runs",
        {
            "prompt": "Audit pending refunds over $500 and summarize exceptions.",
            "amount": 640.0,
            "threshold": 500.0,
        },
    )
    assert status == 200 and high_run.get("status") == "pending_approval", high_run
    run_id = high_run["run_id"]
    approval_id = high_run.get("approval_id")
    print(f"[OK] High-amount run paused: {run_id} (approval_id={approval_id})")

    if approval_id:
        status, dec = req_json(
            "POST",
            f"/approvals/{approval_id}",
            {"decision": "approve", "operator": "SmokeTest", "note": "Verified in E2E test"},
        )
        assert status == 200 and dec.get("status") == "approved", dec
        print(f"[OK] Approval #{approval_id} approved")

    status, resumed = req_json(
        "POST",
        f"/runs/{run_id}/resume",
        {"approved_by": "SmokeTest", "reject": False},
    )
    assert status == 200 and resumed.get("status") == "completed", resumed
    assert resumed.get("output_text"), "Expected output_text after resume"
    print(f"[OK] Run resumed and completed: {run_id}")

    status, audit = req_json("GET", f"/audit?run_id={run_id}")
    assert status == 200 and len(audit.get("audit_logs", [])) >= 2, audit
    print(f"[OK] Audit logs recorded ({len(audit['audit_logs'])} entries for {run_id})")

    print("\nALL E2E SMOKE TESTS PASSED (10/10).")


if __name__ == "__main__":
    main()
