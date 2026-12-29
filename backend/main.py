"""SkillProof FastAPI backend — Phase 1: Database, PyNaCl Signing, Check a Card."""

from __future__ import annotations

import json
import os
import secrets
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

load_dotenv(Path(__file__).resolve().parent / ".env")

from db import append_audit, get_conn, init_db, utc_now_iso  # noqa: E402
from signing import (  # noqa: E402
    compute_commitment,
    get_issuer_info,
    random_salt_hex,
    sign_payload,
    verify_commitment,
    verify_signature,
)

LIMITS_EN = (
    "A digital signature proves only that the record has not changed since signing "
    "and who signed it. It does not prove skill mastery, unaided authorship, or that "
    "an employer will not forward revealed fields."
)
LIMITS_HI = (
    "डिजिटल हस्ताक्षर केवल यह सिद्ध करता है कि रिकॉर्ड हस्ताक्षर के बाद बदला नहीं गया है "
    "और इसे किसने हस्ताक्षरित किया है। यह कौशल या स्वामित्व (अकेले कार्य करने) का प्रमाण नहीं है।"
)

HIDDEN_PII_FIELDS = ("name", "college", "email", "phone")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    # Validate signing key loads cleanly on startup
    get_issuer_info()
    yield


app = FastAPI(
    title="SkillProof API",
    version="0.1.0",
    lifespan=lifespan,
)

allowed_origins = [
    o.strip()
    for o in os.getenv("ALLOWED_ORIGINS", "http://localhost:5175,http://127.0.0.1:5175").split(",")
    if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


from phase2_routes import router as phase2_router  # noqa: E402
from phase3_routes import router as phase3_router  # noqa: E402
from phase4_routes import router as phase4_router  # noqa: E402
from phase5_routes import router as phase5_router  # noqa: E402

app.include_router(phase2_router)
app.include_router(phase3_router)
app.include_router(phase4_router)
app.include_router(phase5_router)


class EvidenceItem(BaseModel):
    title: str
    status: str = "Pass"
    source: str
    url: str | None = None
    note: str = ""


class CreateCardRequest(BaseModel):
    user_handle: str = "candidate"
    name: str | None = None
    college: str | None = None
    email: str | None = None
    phone: str | None = None
    skills: list[str] = Field(default_factory=list)
    claims: list[dict[str, Any]] = Field(default_factory=list)
    evidence: list[EvidenceItem] = Field(default_factory=list)
    verdict: str = "Not enough evidence"
    summary_en: str = ""
    summary_hi: str = ""
    is_simulated: bool = False


class CreateShareLinkRequest(BaseModel):
    card_id: str
    employer_name: str
    disclosed_fields: list[str] = Field(default_factory=list)


class VerifyCardRequest(BaseModel):
    card_id: str | None = None
    share_token: str | None = None
    qr_input: str | None = None
    card_bundle: dict[str, Any] | None = None


def _parse_qr_or_id(raw: str) -> tuple[str | None, str | None]:
    """Extract card_id and optional share_token from a QR URL or bare card ID."""
    text = raw.strip()
    if not text:
        return None, None
    if text.startswith("http://") or text.startswith("https://") or "?" in text:
        parsed = urlparse(text)
        qs = parse_qs(parsed.query)
        cid = (qs.get("card_id") or qs.get("card") or [None])[0]
        tok = (qs.get("token") or qs.get("share_token") or [None])[0]
        return cid, tok
    return text, None


def _resolve_shared_fields(
    conn,
    card_row,
    payload: dict[str, Any],
    share_token: str | None,
) -> tuple[dict[str, Any], list[str], str | None]:
    """Return ONLY the PII fields authorized by share_token, verified against commitments."""
    shared: dict[str, Any] = {}
    hidden: list[str] = list(HIDDEN_PII_FIELDS)
    employer_name: str | None = None

    if not share_token:
        return shared, hidden, employer_name

    link = conn.execute(
        "SELECT * FROM share_links WHERE token = ? AND card_id = ?",
        (share_token.strip(), card_row["card_id"]),
    ).fetchone()
    if not link:
        return shared, hidden, None

    employer_name = link["employer_name"]
    allowed = set(json.loads(link["disclosed_fields_json"]))
    private_salts: dict[str, dict[str, str]] = json.loads(card_row["private_salts_json"])
    commitments: dict[str, str] = payload.get("hidden_commitments", {})

    new_hidden: list[str] = []
    for field in HIDDEN_PII_FIELDS:
        if field in allowed and field in private_salts and field in commitments:
            entry = private_salts[field]
            ok = verify_commitment(entry["value"], entry["salt"], commitments[field])
            shared[field] = {
                "value": entry["value"] if ok else None,
                "commitment_match": ok,
            }
        else:
            new_hidden.append(field)

    return shared, new_hidden, employer_name


@app.get("/api/health")
def health():
    issuer = get_issuer_info()
    with get_conn() as conn:
        card_count = conn.execute("SELECT COUNT(*) FROM cards").fetchone()[0]
        audit_count = conn.execute("SELECT COUNT(*) FROM audit_log").fetchone()[0]
    return {
        "ok": True,
        "signer_key_id": issuer["signer_key_id"],
        "cards_count": card_count,
        "audit_entries": audit_count,
    }


@app.get("/api/public-key")
def public_key():
    return get_issuer_info()


@app.post("/api/cards")
def create_card(req: CreateCardRequest):
    issuer = get_issuer_info()
    now = utc_now_iso()
    user_id = f"usr-{secrets.token_hex(5)}"
    card_id = f"SP-{secrets.token_hex(4).upper()}"

    # Salted commitments for hidden identity fields (never put raw PII in payload!)
    raw_pii = {
        "name": req.name,
        "college": req.college,
        "email": req.email,
        "phone": req.phone,
    }
    commitments: dict[str, str] = {}
    private_salts: dict[str, dict[str, str]] = {}
    for field, val in raw_pii.items():
        if val and val.strip():
            salt = random_salt_hex(16)
            commitments[field] = compute_commitment(val.strip(), salt)
            private_salts[field] = {"value": val.strip(), "salt": salt}

    payload: dict[str, Any] = {
        "card_id": card_id,
        "issued_at": now,
        "signer_name": issuer["issuer_name"],
        "signer_key_id": issuer["signer_key_id"],
        "verdict": req.verdict,
        "skills": req.skills,
        "claims": req.claims,
        "evidence": [e.model_dump() for e in req.evidence],
        "summary_en": req.summary_en,
        "summary_hi": req.summary_hi,
        "hidden_commitments": commitments,
        "limits_en": LIMITS_EN,
        "limits_hi": LIMITS_HI,
        "is_simulated": req.is_simulated,
    }

    sig_hex, pub_hex, key_id, digest = sign_payload(payload)

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO users (id, display_handle, name, college, email, phone, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (user_id, req.user_handle, req.name, req.college, req.email, req.phone, now),
        )
        conn.execute(
            """
            INSERT INTO cards (
                card_id, user_id, signer_name, signer_key_id, public_key_hex,
                payload_json, payload_sha256, signature_hex, private_salts_json,
                verdict, is_simulated, issued_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                card_id,
                user_id,
                issuer["issuer_name"],
                key_id,
                pub_hex,
                json.dumps(payload, sort_keys=True),
                digest,
                sig_hex,
                json.dumps(private_salts, sort_keys=True),
                req.verdict,
                1 if req.is_simulated else 0,
                now,
            ),
        )
        append_audit(
            conn,
            actor="issuer",
            action="card_signed",
            target_id=card_id,
            details={"signer_key_id": key_id, "verdict": req.verdict, "is_simulated": req.is_simulated},
        )

    return {
        "card_id": card_id,
        "signer_key_id": key_id,
        "payload_sha256": digest,
        "signature_hex": sig_hex,
        "public_key_hex": pub_hex,
        "payload": payload,
    }


@app.get("/api/cards")
def list_cards():
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT card_id, signer_key_id, verdict, is_simulated, issued_at FROM cards ORDER BY issued_at DESC LIMIT 25"
        ).fetchall()
    return {"cards": [dict(r) for r in rows]}


@app.get("/api/cards/{card_id}")
def get_card(card_id: str, share_token: str | None = Query(default=None)):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM cards WHERE card_id = ?", (card_id.strip(),)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Card '{card_id}' not found.")
        payload = json.loads(row["payload_json"])
        shared, hidden, employer = _resolve_shared_fields(conn, row, payload, share_token)

    return {
        "card_id": row["card_id"],
        "signer_name": row["signer_name"],
        "signer_key_id": row["signer_key_id"],
        "public_key_hex": row["public_key_hex"],
        "signature_hex": row["signature_hex"],
        "payload": payload,
        "shared_fields": shared,
        "hidden_fields": hidden,
        "employer_name": employer,
        "is_simulated": bool(row["is_simulated"]),
    }


@app.get("/api/cards/{card_id}/export")
def export_card_bundle(card_id: str):
    """Export signed JSON bundle (without raw PII or salts) for offline/upload verification."""
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM cards WHERE card_id = ?", (card_id.strip(),)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail=f"Card '{card_id}' not found.")
    return {
        "card_id": row["card_id"],
        "payload": json.loads(row["payload_json"]),
        "signature_hex": row["signature_hex"],
        "public_key_hex": row["public_key_hex"],
    }


@app.post("/api/share-links")
def create_share_link(req: CreateShareLinkRequest):
    allowed_fields = [f for f in req.disclosed_fields if f in HIDDEN_PII_FIELDS]
    token = secrets.token_urlsafe(12)
    now = utc_now_iso()
    with get_conn() as conn:
        row = conn.execute("SELECT card_id FROM cards WHERE card_id = ?", (req.card_id.strip(),)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Card not found.")
        conn.execute(
            """
            INSERT INTO share_links (token, card_id, employer_name, disclosed_fields_json, created_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (token, req.card_id.strip(), req.employer_name.strip() or "Employer", json.dumps(allowed_fields), now),
        )
        append_audit(
            conn,
            actor="user",
            action="share_link_created",
            target_id=req.card_id.strip(),
            details={"employer_name": req.employer_name, "disclosed_fields": allowed_fields},
        )
    return {
        "token": token,
        "card_id": req.card_id.strip(),
        "employer_name": req.employer_name.strip() or "Employer",
        "disclosed_fields": allowed_fields,
        "verify_url": f"/verify?card_id={req.card_id.strip()}&token={token}",
    }


@app.post("/api/verify-card")
def verify_card(req: VerifyCardRequest):
    """Real PyNaCl Ed25519 verification by card ID, QR URL, or uploaded JSON bundle."""
    issuer = get_issuer_info()

    # Mode A: Uploaded JSON bundle verification (strictly against trusted server public key!)
    if req.card_bundle is not None:
        payload = req.card_bundle.get("payload")
        sig_hex = req.card_bundle.get("signature_hex")
        if not isinstance(payload, dict) or not isinstance(sig_hex, str):
            raise HTTPException(
                status_code=400,
                detail="Uploaded JSON must contain 'payload' (object) and 'signature_hex' (string).",
            )
        # Always verify against the trusted server public key so an attacker cannot swap keys!
        valid, elapsed_ms, digest, err = verify_signature(
            payload,
            sig_hex,
            public_key_hex=issuer["public_key_hex"],
        )
        cid = str(payload.get("card_id", "uploaded-json"))
        with get_conn() as conn:
            append_audit(
                conn,
                actor="verifier",
                action="verify_uploaded_json",
                target_id=cid,
                details={"valid": valid, "digest": digest},
            )
        return {
            "source": "json_upload",
            "valid": valid,
            "status": "Genuine" if valid else "Changed",
            "card_id": cid,
            "signer_name": payload.get("signer_name", issuer["issuer_name"]),
            "signer_key_id": payload.get("signer_key_id", issuer["signer_key_id"]),
            "trusted_issuer_match": valid,
            "issued_at": payload.get("issued_at"),
            "elapsed_ms": elapsed_ms,
            "payload_sha256": digest,
            "signature_hex": sig_hex,
            "verdict": payload.get("verdict", "Not enough evidence"),
            "is_simulated": bool(payload.get("is_simulated", False)),
            "payload": payload,
            "shared_fields": {},
            "hidden_fields": list(HIDDEN_PII_FIELDS),
            "employer_name": None,
            "limits_en": LIMITS_EN,
            "limits_hi": LIMITS_HI,
            "error": err,
        }

    # Mode B: Lookup by card_id or QR URL
    card_id = req.card_id
    share_token = req.share_token
    if req.qr_input:
        q_cid, q_tok = _parse_qr_or_id(req.qr_input)
        card_id = card_id or q_cid
        share_token = share_token or q_tok

    if not card_id:
        raise HTTPException(status_code=400, detail="Provide a card_id, QR link, or JSON file.")

    with get_conn() as conn:
        row = conn.execute("SELECT * FROM cards WHERE card_id = ?", (card_id.strip(),)).fetchone()
        if not row:
            append_audit(conn, "verifier", "verify_not_found", card_id.strip(), {})
            raise HTTPException(status_code=404, detail=f"Card '{card_id.strip()}' was not found.")

        payload = json.loads(row["payload_json"])
        valid, elapsed_ms, digest, err = verify_signature(
            payload,
            row["signature_hex"],
            public_key_hex=issuer["public_key_hex"],
        )
        shared, hidden, employer = _resolve_shared_fields(conn, row, payload, share_token)
        append_audit(
            conn,
            actor="verifier",
            action="verify_card_id",
            target_id=row["card_id"],
            details={"valid": valid, "employer": employer, "shared_count": len(shared)},
        )

    return {
        "source": "database",
        "valid": valid,
        "status": "Genuine" if valid else "Changed",
        "card_id": row["card_id"],
        "signer_name": row["signer_name"],
        "signer_key_id": row["signer_key_id"],
        "trusted_issuer_match": valid,
        "issued_at": row["issued_at"],
        "elapsed_ms": elapsed_ms,
        "payload_sha256": digest,
        "signature_hex": row["signature_hex"],
        "verdict": row["verdict"],
        "is_simulated": bool(row["is_simulated"]),
        "payload": payload,
        "shared_fields": shared,
        "hidden_fields": hidden,
        "employer_name": employer,
        "limits_en": LIMITS_EN,
        "limits_hi": LIMITS_HI,
        "error": err,
    }


@app.get("/api/audit-log")
def get_audit_log(limit: int = Query(default=20, ge=1, le=100)):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, actor, action, target_id, details_json, created_at FROM audit_log ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return {
        "entries": [
            {
                **dict(r),
                "details": json.loads(r["details_json"]),
            }
            for r in rows
        ]
    }
