"""Phase 4 routes:
- Live coding challenge with server-timestamped edit & paste telemetry (SHA-256 hash chain)
- Isolated Docker sandbox test runner (--network none, read-only mount, memory/CPU caps; NEVER executes on host!)
- Explain-your-code questions generated from user's real stored files
- Persistent SQLite Review Queue (reviews table + audit_log)
"""

from __future__ import annotations

import hashlib
import json
import secrets
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from db import append_audit, get_conn, utc_now_iso

router = APIRouter(prefix="/api", tags=["phase4"])

TASK_CATALOG: dict[str, dict[str, Any]] = {
    "python": {
        "skill": "Python",
        "title": "Normalize & sum valid invoice items",
        "time_limit_seconds": 600,
        "instructions": (
            "Write `sum_valid_items(items)` that takes a list of dicts with `price` and `qty`. "
            "Ignore items with negative price or qty <= 0, and return the total rounded to 2 decimals."
        ),
        "starter_code": (
            "def sum_valid_items(items):\n"
            "    # Write your solution here\n"
            "    total = 0.0\n"
            "    return round(total, 2)\n"
        ),
        "runner_code": (
            "import json, sys\n"
            "from solution import sum_valid_items\n"
            "cases = [\n"
            "    ([{'price': 10.5, 'qty': 2}, {'price': 5, 'qty': 1}], 26.0),\n"
            "    ([{'price': -3, 'qty': 4}, {'price': 12.25, 'qty': 2}], 24.5),\n"
            "    ([{'price': 8, 'qty': 0}, {'price': 0, 'qty': 5}], 0.0),\n"
            "    ([], 0.0),\n"
            "]\n"
            "passed = 0\n"
            "results = []\n"
            "for idx, (inp, expected) in enumerate(cases, 1):\n"
            "    try:\n"
            "        got = sum_valid_items(inp)\n"
            "        ok = abs(float(got) - expected) < 1e-6\n"
            "        if ok: passed += 1\n"
            "        results.append({'case': idx, 'passed': ok, 'got': got, 'expected': expected})\n"
            "    except Exception as exc:\n"
            "        results.append({'case': idx, 'passed': False, 'error': str(exc)})\n"
            "print(json.dumps({'passed': passed, 'total': len(cases), 'cases': results}))\n"
        ),
    },
    "sql": {
        "skill": "SQL",
        "title": "Deduplicate & normalize email records",
        "time_limit_seconds": 600,
        "instructions": (
            "Write `dedupe_emails(rows)` returning a sorted list of unique lowercased email strings "
            "that contain '@' and '.'."
        ),
        "starter_code": (
            "def dedupe_emails(rows):\n"
            "    # Return sorted list of unique valid emails\n"
            "    return []\n"
        ),
        "runner_code": (
            "import json\n"
            "from solution import dedupe_emails\n"
            "cases = [\n"
            "    (['A@B.com', 'a@b.com', 'bad', 'c@d.org'], ['a@b.com', 'c@d.org']),\n"
            "    (['  X@Y.IO '], ['x@y.io']),\n"
            "    ([], []),\n"
            "]\n"
            "passed = 0\n"
            "results = []\n"
            "for idx, (inp, expected) in enumerate(cases, 1):\n"
            "    try:\n"
            "        got = dedupe_emails(inp)\n"
            "        ok = list(got) == expected\n"
            "        if ok: passed += 1\n"
            "        results.append({'case': idx, 'passed': ok, 'got': got, 'expected': expected})\n"
            "    except Exception as exc:\n"
            "        results.append({'case': idx, 'passed': False, 'error': str(exc)})\n"
            "print(json.dumps({'passed': passed, 'total': len(cases), 'cases': results}))\n"
        ),
    },
}


def _ensure_user(conn, user_id: str) -> None:
    if not conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone():
        conn.execute(
            "INSERT INTO users (id, display_handle, created_at) VALUES (?, ?, ?)",
            (user_id, user_id, utc_now_iso()),
        )


def _has_consent(conn, user_id: str, source: str) -> bool:
    row = conn.execute(
        "SELECT granted, revoked_at FROM consents WHERE user_id = ? AND source = ?",
        (user_id, source),
    ).fetchone()
    return bool(row and row["granted"] == 1 and row["revoked_at"] is None)


def _hash_event(prev_hash: str, payload: dict[str, Any]) -> str:
    raw = prev_hash + "|" + json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _run_in_docker_sandbox(solution_code: str, runner_code: str) -> dict[str, Any]:
    """Run Python tests strictly inside an isolated Docker container with --network none.

    NEVER executes submitted code directly on the host machine.
    """
    docker_bin = shutil.which("docker")
    if not docker_bin:
        return {
            "status": "Not checked",
            "reason": "Docker CLI not found. Submitted code is never executed on the host server.",
            "passed": None,
            "total": None,
            "cases": [],
        }

    # Quick check whether Docker daemon is reachable
    try:
        info = subprocess.run(
            [docker_bin, "info"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        if info.returncode != 0:
            return {
                "status": "Not checked",
                "reason": "Docker daemon is not running — start Docker Desktop to run sandboxed tests. Submitted code was NOT executed on the host server.",
                "passed": None,
                "total": None,
                "cases": [],
            }
    except Exception:
        return {
            "status": "Not checked",
            "reason": "Docker daemon check timed out. Submitted code was NOT executed on the host server.",
            "passed": None,
            "total": None,
            "cases": [],
        }

    with tempfile.TemporaryDirectory(prefix="sp_sandbox_") as tmpdir:
        tmp = Path(tmpdir)
        (tmp / "solution.py").write_text(solution_code, encoding="utf-8")
        (tmp / "runner.py").write_text(runner_code, encoding="utf-8")

        try:
            proc = subprocess.run(
                [
                    docker_bin,
                    "run",
                    "--rm",
                    "--network",
                    "none",
                    "--cpus=0.5",
                    "--memory=128m",
                    "--pids-limit=64",
                    "--read-only",
                    "-v",
                    f"{tmpdir}:/work:ro",
                    "python:3.12-alpine",
                    "python",
                    "-I",
                    "/work/runner.py",
                ],
                capture_output=True,
                text=True,
                timeout=15,
            )
        except subprocess.TimeoutExpired:
            return {
                "status": "Warning",
                "reason": "Sandbox test execution timed out (15s limit).",
                "passed": 0,
                "total": None,
                "cases": [],
            }
        except Exception as exc:
            return {
                "status": "Not checked",
                "reason": f"Could not launch isolated Docker container: {exc}",
                "passed": None,
                "total": None,
                "cases": [],
            }

        if proc.returncode != 0:
            return {
                "status": "Not checked",
                "reason": f"Docker sandbox returned exit {proc.returncode}: {(proc.stderr or '').strip()[:240]}",
                "passed": None,
                "total": None,
                "cases": [],
            }

        try:
            parsed = json.loads(proc.stdout.strip().splitlines()[-1])
            passed = int(parsed["passed"])
            total = int(parsed["total"])
            return {
                "status": "Pass" if passed == total else "Warning",
                "reason": f"Isolated Docker (--network none) ran {passed}/{total} test(s).",
                "passed": passed,
                "total": total,
                "cases": parsed.get("cases", []),
            }
        except Exception:
            return {
                "status": "Not checked",
                "reason": "Sandbox output could not be parsed cleanly.",
                "passed": None,
                "total": None,
                "cases": [],
            }


class StartChallengeRequest(BaseModel):
    user_id: str
    skill: str = "python"


class ChallengeEventRequest(BaseModel):
    user_id: str
    challenge_id: str
    event_type: str  # "edit" | "paste"
    char_count: int = 0
    snippet_len: int = 0


class SubmitChallengeRequest(BaseModel):
    user_id: str
    challenge_id: str
    code: str
    answers: list[dict[str, str]] = Field(default_factory=list)


class CreateReviewRequest(BaseModel):
    user_id: str
    target_type: str
    target_id: str
    reason: str


class DecideReviewRequest(BaseModel):
    decision: str  # "approved" | "rejected"
    note: str


@router.get("/challenge/tasks")
def list_challenge_tasks():
    return {
        "tasks": [
            {
                "key": k,
                "skill": v["skill"],
                "title": v["title"],
                "time_limit_seconds": v["time_limit_seconds"],
                "instructions": v["instructions"],
                "starter_code": v["starter_code"],
            }
            for k, v in TASK_CATALOG.items()
        ]
    }


@router.post("/challenge/start")
def start_challenge(req: StartChallengeRequest):
    task_key = req.skill.strip().lower()
    if task_key not in TASK_CATALOG:
        task_key = "python"
    task = TASK_CATALOG[task_key]

    with get_conn() as conn:
        _ensure_user(conn, req.user_id)
        if not _has_consent(conn, req.user_id, "challenge"):
            raise HTTPException(
                status_code=403,
                detail="Live coding challenge consent is required first.",
            )
        now = utc_now_iso()
        cid = f"chl-{secrets.token_hex(5)}"
        init_payload = {
            "task_key": task_key,
            "skill": task["skill"],
            "title": task["title"],
            "started_at": now,
            "events": [],
        }
        ev_hash = _hash_event("0000genesis", init_payload)
        conn.execute(
            """
            INSERT INTO evidence (id, user_id, source_type, title, payload_json, event_hash, prev_hash, is_simulated, created_at)
            VALUES (?, ?, 'challenge', ?, ?, ?, '0000genesis', 0, ?)
            """,
            (cid, req.user_id, task["title"], json.dumps(init_payload), ev_hash, now),
        )
        append_audit(conn, req.user_id, "challenge_started", cid, {"task_key": task_key})

    return {
        "challenge_id": cid,
        "started_at": now,
        "task": {
            "key": task_key,
            "skill": task["skill"],
            "title": task["title"],
            "time_limit_seconds": task["time_limit_seconds"],
            "instructions": task["instructions"],
            "starter_code": task["starter_code"],
        },
    }


@router.post("/challenge/event")
def record_challenge_event(req: ChallengeEventRequest):
    if req.event_type not in {"edit", "paste"}:
        raise HTTPException(status_code=400, detail="event_type must be 'edit' or 'paste'.")

    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id, payload_json, event_hash FROM evidence WHERE id = ? AND source_type = 'challenge'",
            (req.challenge_id,),
        ).fetchone()
        if not row or row["user_id"] != req.user_id:
            raise HTTPException(status_code=404, detail="Challenge session not found.")

        payload = json.loads(row["payload_json"])
        events: list[dict[str, Any]] = payload.get("events", [])
        if len(events) >= 300:
            return {"ok": True, "capped": True, "event_count": len(events)}

        entry = {
            "seq": len(events) + 1,
            "type": req.event_type,
            "char_count": req.char_count,
            "snippet_len": req.snippet_len,
            "server_ts": now,
        }
        events.append(entry)
        payload["events"] = events
        new_hash = _hash_event(row["event_hash"], entry)
        conn.execute(
            "UPDATE evidence SET payload_json = ?, event_hash = ?, prev_hash = ? WHERE id = ?",
            (json.dumps(payload), new_hash, row["event_hash"], req.challenge_id),
        )
    return {"ok": True, "event": entry, "event_hash": new_hash[:16]}


@router.post("/challenge/submit")
def submit_challenge(req: SubmitChallengeRequest):
    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute(
            "SELECT user_id, payload_json FROM evidence WHERE id = ? AND source_type = 'challenge'",
            (req.challenge_id,),
        ).fetchone()
        if not row or row["user_id"] != req.user_id:
            raise HTTPException(status_code=404, detail="Challenge session not found.")
        payload = json.loads(row["payload_json"])

    task = TASK_CATALOG.get(payload.get("task_key", "python"), TASK_CATALOG["python"])
    sandbox_result = _run_in_docker_sandbox(req.code, task["runner_code"])

    events: list[dict[str, Any]] = payload.get("events", [])
    paste_events = [e for e in events if e.get("type") == "paste"]
    large_pastes = [e for e in paste_events if int(e.get("snippet_len", 0)) >= 80]

    payload["submitted_at"] = now
    payload["code_length"] = len(req.code)
    payload["paste_count"] = len(paste_events)
    payload["large_paste_count"] = len(large_pastes)
    payload["sandbox"] = sandbox_result
    payload["explain_answers"] = req.answers

    with get_conn() as conn:
        conn.execute(
            "UPDATE evidence SET payload_json = ? WHERE id = ?",
            (json.dumps(payload), req.challenge_id),
        )
        conn.execute(
            """
            INSERT INTO checks (id, user_id, evidence_id, claim_text, check_name, status, explanation, links_json, created_at)
            VALUES (?, ?, ?, ?, 'Live challenge sandbox', ?, ?, '[]', ?)
            """,
            (
                f"chk-{secrets.token_hex(5)}",
                req.user_id,
                req.challenge_id,
                task["skill"],
                sandbox_result["status"],
                sandbox_result["reason"],
                now,
            ),
        )
        # Route large pastes or explain answers to Review Queue automatically
        review_id = None
        if large_pastes or req.answers:
            review_id = f"rev-{secrets.token_hex(4)}"
            reason = (
                f"Large paste detected ({len(large_pastes)}x) during live challenge — human review needed."
                if large_pastes
                else "Explain-your-code answers submitted for reviewer judgement."
            )
            conn.execute(
                """
                INSERT INTO reviews (id, user_id, target_type, target_id, reason, status, created_at)
                VALUES (?, ?, 'challenge', ?, ?, 'pending', ?)
                """,
                (review_id, req.user_id, req.challenge_id, reason, now),
            )
        append_audit(
            conn,
            req.user_id,
            "challenge_submitted",
            req.challenge_id,
            {"sandbox_status": sandbox_result["status"], "large_pastes": len(large_pastes), "review_id": review_id},
        )

    return {
        "challenge_id": req.challenge_id,
        "submitted_at": now,
        "telemetry": {
            "total_events": len(events),
            "paste_count": len(paste_events),
            "large_paste_count": len(large_pastes),
        },
        "sandbox": sandbox_result,
        "review_id": review_id,
    }


@router.get("/explain-questions")
def get_explain_questions(user_id: str = Query(..., min_length=2)):
    """Generate Explain-your-code questions directly from the user's real stored files."""
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, source_type, title, payload_json FROM evidence WHERE user_id = ? AND source_type IN ('github', 'zip') ORDER BY created_at DESC LIMIT 3",
            (user_id,),
        ).fetchall()

    questions: list[dict[str, str]] = []
    for r in rows:
        payload = json.loads(r["payload_json"])
        cc = payload.get("code_contents", {})
        if not isinstance(cc, dict):
            continue
        for fname in list(cc.keys())[:2]:
            questions.append(
                {
                    "id": f"eq-{len(questions) + 1}",
                    "source": r["title"],
                    "file": fname,
                    "prompt": f'In "{fname}" (from {r["title"]}), explain the main logic and one edge case you handled.',
                }
            )
            if len(questions) >= 3:
                break
        if len(questions) >= 3:
            break

    return {"user_id": user_id, "questions": questions}


@router.get("/reviews")
def list_reviews(status: str | None = Query(default=None)):
    with get_conn() as conn:
        if status:
            rows = conn.execute(
                "SELECT * FROM reviews WHERE status = ? ORDER BY created_at DESC LIMIT 50",
                (status,),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM reviews ORDER BY created_at DESC LIMIT 50"
            ).fetchall()
    return {"reviews": [dict(r) for r in rows]}


@router.post("/reviews")
def create_review(req: CreateReviewRequest):
    now = utc_now_iso()
    rid = f"rev-{secrets.token_hex(4)}"
    with get_conn() as conn:
        _ensure_user(conn, req.user_id)
        conn.execute(
            """
            INSERT INTO reviews (id, user_id, target_type, target_id, reason, status, created_at)
            VALUES (?, ?, ?, ?, ?, 'pending', ?)
            """,
            (rid, req.user_id, req.target_type, req.target_id, req.reason.strip(), now),
        )
        append_audit(conn, req.user_id, "review_queued", rid, {"target_id": req.target_id})
    return {"id": rid, "status": "pending", "created_at": now}


@router.post("/reviews/{review_id}/decide")
def decide_review(review_id: str, req: DecideReviewRequest):
    if req.decision not in {"approved", "rejected"}:
        raise HTTPException(status_code=400, detail="decision must be 'approved' or 'rejected'.")
    note = req.note.strip()
    if not note:
        raise HTTPException(status_code=400, detail="Reviewer note is required.")

    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute("SELECT id FROM reviews WHERE id = ?", (review_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Review item not found.")
        conn.execute(
            "UPDATE reviews SET status = ?, decision_note = ?, decided_at = ? WHERE id = ?",
            (req.decision, note, now, review_id),
        )
        append_audit(
            conn,
            actor="reviewer",
            action=f"review_{req.decision}",
            target_id=review_id,
            details={"note": note},
        )
    return {"ok": True, "id": review_id, "status": req.decision, "note": note, "decided_at": now}
