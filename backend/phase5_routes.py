"""Phase 5 routes: Simulated Rings pipeline routed through the SAME backend DB, checks,
review queue, and PyNaCl Ed25519 signing pipeline.
"""

from __future__ import annotations

import hashlib
import json
import math
import secrets
from typing import Any

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from db import append_audit, get_conn, utc_now_iso
from rings_adapter import default_rings_adapter
from signing import get_issuer_info, sign_payload

router = APIRouter(prefix="/api/rings", tags=["phase5"])

ALLOWED_PERSONAS = {"genuine", "padded", "scripted", "borderline"}


def _ensure_user(conn, user_id: str) -> None:
    if not conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone():
        conn.execute(
            "INSERT INTO users (id, display_handle, created_at) VALUES (?, ?, ?)",
            (user_id, user_id, utc_now_iso()),
        )


def _has_consent(conn, user_id: str) -> bool:
    row = conn.execute(
        "SELECT granted, revoked_at FROM consents WHERE user_id = ? AND source = 'rings'",
        (user_id,),
    ).fetchone()
    return bool(row and row["granted"] == 1 and row["revoked_at"] is None)


def _gap_cv(events: list[dict[str, Any]]) -> float:
    offsets = [e["offset_s"] for e in events]
    if len(offsets) < 3:
        return 1.0
    gaps = [max(0.1, offsets[i] - offsets[i - 1]) for i in range(1, len(offsets))]
    mean = sum(gaps) / len(gaps)
    if mean == 0:
        return 0.0
    var = sum((g - mean) ** 2 for g in gaps) / len(gaps)
    return round(math.sqrt(var) / mean, 2)


def _verify_chain(events: list[dict[str, Any]]) -> bool:
    prev = "0000genesis"
    for ev in events:
        if ev.get("prev_hash") != prev:
            return False
        prev = ev.get("event_hash", "")
    return True


class RingsRunRequest(BaseModel):
    user_id: str
    persona: str = "genuine"


@router.get("/permission-spec")
def get_permission_spec():
    return {
        "app_name": "SkillProof Agent",
        "source_app": "Rings Desktop",
        "is_simulated": default_rings_adapter.is_simulated,
        "banner": default_rings_adapter.source_label,
        "data_requested": [
            "Files touched (private paths & .env files filtered out)",
            "Commands run & test exit outcomes",
            "Event timestamps & hash chain",
            "AI-agent actions approved by the user",
        ],
        "personas": [
            {"key": "genuine", "label": "Genuine"},
            {"key": "padded", "label": "Padded"},
            {"key": "scripted", "label": "Scripted"},
            {"key": "borderline", "label": "Borderline"},
        ],
    }


@router.post("/run")
def run_rings_pipeline(req: RingsRunRequest):
    persona = req.persona.strip().lower()
    if persona not in ALLOWED_PERSONAS:
        raise HTTPException(status_code=400, detail="Unknown persona.")

    with get_conn() as conn:
        _ensure_user(conn, req.user_id)
        if not _has_consent(conn, req.user_id):
            raise HTTPException(
                status_code=403,
                detail="Rings permission was not granted. Click Allow in the permission window first.",
            )

    # 1. Fetch raw events from pluggable adapter
    raw_events = default_rings_adapter.fetch_raw_events(persona)

    # 2. Filter out private / sensitive entries
    filtered_out: list[dict[str, Any]] = []
    kept_events: list[dict[str, Any]] = []
    for ev in raw_events:
        det = ev.get("detail", "").lower()
        if ev.get("kind") == "private" or ".env" in det or "personal\\" in det:
            filtered_out.append(ev)
        else:
            kept_events.append(ev)

    # 3. Deterministic checks (same rule philosophy as real evidence)
    chain_ok = _verify_chain(raw_events)
    cv = _gap_cv(kept_events)
    idle_count = sum(1 for e in kept_events if e.get("kind") == "idle")
    idle_ratio = idle_count / max(1, len(kept_events))
    has_pass_cmd = any(e.get("kind") == "command" and e.get("outcome") == "pass" for e in kept_events)
    max_sim = max((float(e.get("similarity", 0)) for e in kept_events), default=0.0)
    has_paste = any(e.get("kind") == "paste" for e in kept_events)
    has_edit_after_paste = False
    if has_paste:
        first_paste = next(i for i, e in enumerate(kept_events) if e.get("kind") == "paste")
        has_edit_after_paste = any(
            e.get("kind") in {"file", "command"} for e in kept_events[first_paste + 1 :]
        )

    checks = [
        {
            "check_name": "Event hash chain",
            "status": "Pass" if chain_ok else "Warning",
            "explanation": (
                "All event hashes link cleanly to the previous event."
                if chain_ok
                else "Broken hash chain detected — one or more event links do not match."
            ),
        },
        {
            "check_name": "Timing variance",
            "status": "Warning" if cv < 0.16 else "Pass",
            "explanation": f"Inter-event gap variation CV = {cv} (threshold >= 0.16).",
        },
        {
            "check_name": "Session padding",
            "status": "Warning" if idle_ratio >= 0.3 else "Pass",
            "explanation": f"{idle_count}/{len(kept_events)} filtered events were idle gaps.",
        },
        {
            "check_name": "Similarity & paste review",
            "status": (
                "Warning"
                if max_sim >= 0.8 or (has_paste and has_edit_after_paste)
                else "Pass"
            ),
            "explanation": (
                f"High similarity ({int(max_sim * 100)}%) detected — requires human review."
                if max_sim >= 0.8
                else (
                    "Large paste followed by real edits and tests — sent to human review."
                    if has_paste and has_edit_after_paste
                    else "No concerning paste or similarity signals."
                )
            ),
        },
        {
            "check_name": "Passing test output",
            "status": "Pass" if has_pass_cmd else "Warning",
            "explanation": (
                "Verified passing test command recorded."
                if has_pass_cmd
                else "No passing test command found in the session."
            ),
        },
    ]

    # Strict rule-based verdict (never calls anyone a cheater from one signal!)
    serious = not chain_ok or max_sim >= 0.8
    warnings = [c["check_name"] for c in checks if c["status"] == "Warning"]
    if serious:
        verdict = "Suspicious"
    elif warnings:
        verdict = "Needs review"
    elif has_pass_cmd:
        verdict = "Strong evidence"
    else:
        verdict = "Not enough evidence"

    # 4. Store evidence, checks, review (if unsure/serious), AND sign real PyNaCl card!
    now = utc_now_iso()
    ev_id = f"ev-rng-{secrets.token_hex(4)}"
    card_id = f"SP-RNG-{secrets.token_hex(3).upper()}"
    issuer = get_issuer_info()

    ev_hash = hashlib.sha256(json.dumps(kept_events, sort_keys=True).encode("utf-8")).hexdigest()
    payload: dict[str, Any] = {
        "card_id": card_id,
        "issued_at": now,
        "signer_name": issuer["issuer_name"],
        "signer_key_id": issuer["signer_key_id"],
        "verdict": verdict,
        "skills": ["Python APIs", "Testing"] if persona == "genuine" else ["Session Activity (Simulated)"],
        "claims": [],
        "evidence": [
            {
                "title": c["check_name"],
                "status": c["status"],
                "source": "Simulated Rings adapter",
                "note": c["explanation"],
            }
            for c in checks
        ],
        "summary_en": f"Simulated Rings ({persona}) session processed through the backend pipeline: {verdict}.",
        "summary_hi": f"सिम्युलेटेड Rings ({persona}) सत्र को बैकएंड पाइपलाइन द्वारा जांचा गया: {verdict}।",
        "hidden_commitments": {},
        "limits_en": "Simulated Rings data. A signature proves integrity and signer only, not skill or authorship.",
        "limits_hi": "यह सिम्युलेटेड Rings डेटा है। डिजिटल हस्ताक्षर केवल अखंडता सिद्ध करता है।",
        "is_simulated": True,
    }
    sig_hex, pub_hex, key_id, digest = sign_payload(payload)

    review_id = None
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO evidence (id, user_id, source_type, title, payload_json, event_hash, prev_hash, is_simulated, created_at)
            VALUES (?, ?, 'rings', ?, ?, ?, '0000genesis', 1, ?)
            """,
            (
                ev_id,
                req.user_id,
                f"Rings ({persona}) [Simulated]",
                json.dumps({"persona": persona, "kept": kept_events, "filtered_out": filtered_out}),
                ev_hash,
                now,
            ),
        )
        for c in checks:
            conn.execute(
                """
                INSERT INTO checks (id, user_id, evidence_id, claim_text, check_name, status, explanation, links_json, created_at)
                VALUES (?, ?, ?, NULL, ?, ?, ?, '[]', ?)
                """,
                (f"chk-{secrets.token_hex(5)}", req.user_id, ev_id, c["check_name"], c["status"], c["explanation"], now),
            )
        if verdict in {"Needs review", "Suspicious"}:
            review_id = f"rev-{secrets.token_hex(4)}"
            conn.execute(
                """
                INSERT INTO reviews (id, user_id, target_type, target_id, reason, status, created_at)
                VALUES (?, ?, 'rings_simulated', ?, ?, 'pending', ?)
                """,
                (
                    review_id,
                    req.user_id,
                    ev_id,
                    f"[Simulated Rings · {persona}] {verdict}: {', '.join(warnings)}",
                    now,
                ),
            )
        conn.execute(
            """
            INSERT INTO cards (
                card_id, user_id, signer_name, signer_key_id, public_key_hex,
                payload_json, payload_sha256, signature_hex, private_salts_json,
                verdict, is_simulated, issued_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, '{}', ?, 1, ?)
            """,
            (
                card_id,
                req.user_id,
                issuer["issuer_name"],
                key_id,
                pub_hex,
                json.dumps(payload, sort_keys=True),
                digest,
                sig_hex,
                verdict,
                now,
            ),
        )
        append_audit(
            conn,
            req.user_id,
            "rings_simulated_run",
            card_id,
            {"persona": persona, "verdict": verdict, "review_id": review_id},
        )

    return {
        "is_simulated": True,
        "banner": default_rings_adapter.source_label,
        "persona": persona,
        "raw_events": raw_events,
        "filtered_out": filtered_out,
        "kept_events": kept_events,
        "checks": checks,
        "verdict": verdict,
        "review_id": review_id,
        "card_id": card_id,
        "signer_key_id": key_id,
        "payload_sha256": digest,
    }
