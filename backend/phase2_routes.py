"""Phase 2 routes: Per-source consent (with revoke & delete), PDF/DOCX resume upload,
editable claim extraction, and real background job status tracking.
"""

from __future__ import annotations

import hashlib
import json
import os
import secrets
from pathlib import Path
from typing import Any

from fastapi import APIRouter, BackgroundTasks, File, Form, HTTPException, Query, UploadFile
from pydantic import BaseModel, Field

from db import BASE_DIR, append_audit, get_conn, utc_now_iso
from resume_parser import extract_claims, extract_raw_text

router = APIRouter(prefix="/api", tags=["phase2"])

_raw_uploads = os.getenv("SKILLPROOF_UPLOADS_DIR", "").strip()
UPLOADS_DIR = Path(_raw_uploads) if _raw_uploads else (BASE_DIR / "uploads")
MAX_RESUME_BYTES = 5 * 1024 * 1024  # 5 MB strict limit
ALLOWED_EXTS = {".pdf", ".docx"}

# Explicit per-source disclosures shown to the user before anything runs
CONSENT_CATALOG: list[dict[str, Any]] = [
    {
        "source": "resume",
        "title": "Resume (PDF or DOCX)",
        "data_collected": "Extracted skill tags, project titles/descriptions, and SHA-256 digest. Name, college, email, and phone are redacted by default.",
        "purpose": "Create editable claims to verify against real work evidence.",
        "retention_days": 30,
    },
    {
        "source": "github",
        "title": "GitHub public repositories",
        "data_collected": "Repo metadata, commit timestamps, messages, sampled diffs, CI runs, tests, PRs/issues, and file hashes.",
        "purpose": "Verify ownership, iterative development, working checks, and potential copying.",
        "retention_days": 30,
    },
    {
        "source": "zip",
        "title": "Project ZIP upload",
        "data_collected": "Folder structure, dependency manifests, README claims, placeholder markers, and token fingerprints (code is never executed).",
        "purpose": "Inspect project completeness and compare against reference sources.",
        "retention_days": 14,
    },
    {
        "source": "challenge",
        "title": "Live coding challenge",
        "data_collected": "Editor snapshots, server-timestamped edit & paste events, and isolated sandbox test outcomes.",
        "purpose": "Observe problem-solving process and runnable tests directly.",
        "retention_days": 14,
    },
    {
        "source": "rings",
        "title": "Rings desktop activity (Simulated)",
        "data_collected": "Files touched, commands run, timestamps, and AI-agent actions from consenting sessions.",
        "purpose": "Run session activity through the same validation and signing pipeline.",
        "retention_days": 14,
    },
]


def _ensure_user(conn, user_id: str) -> None:
    existing = conn.execute("SELECT id FROM users WHERE id = ?", (user_id,)).fetchone()
    if not existing:
        conn.execute(
            "INSERT INTO users (id, display_handle, created_at) VALUES (?, ?, ?)",
            (user_id, user_id, utc_now_iso()),
        )


def _has_active_consent(conn, user_id: str, source: str) -> bool:
    row = conn.execute(
        "SELECT granted, revoked_at FROM consents WHERE user_id = ? AND source = ?",
        (user_id, source),
    ).fetchone()
    return bool(row and row["granted"] == 1 and row["revoked_at"] is None)


class ConsentUpdateRequest(BaseModel):
    user_id: str
    source: str
    granted: bool


class UpdateClaimsRequest(BaseModel):
    user_id: str
    skills: list[str] = Field(default_factory=list)
    projects: list[dict[str, str]] = Field(default_factory=list)


def _update_job(
    job_id: str,
    status: str,
    steps: list[dict[str, Any]],
    logs: list[str],
    result: dict[str, Any] | None = None,
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE jobs
            SET status = ?, steps_json = ?, logs_json = ?, result_json = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                status,
                json.dumps(steps),
                json.dumps(logs),
                json.dumps(result) if result is not None else None,
                utc_now_iso(),
                job_id,
            ),
        )


def _process_resume_job(job_id: str, upload_id: str, user_id: str, file_path: Path, ext: str, sha256: str) -> None:
    steps = [
        {"key": "validate", "label": "Validate file & SHA-256", "status": "running"},
        {"key": "extract", "label": "Extract text from document", "status": "pending"},
        {"key": "redact", "label": "Redact PII (name, college, email, phone)", "status": "pending"},
        {"key": "claims", "label": "Extract skills & project claims", "status": "pending"},
        {"key": "save", "label": "Save editable claims to SQLite", "status": "pending"},
    ]
    logs = [f"[{utc_now_iso()}] Job started for upload {upload_id} ({ext})"]
    _update_job(job_id, "running", steps, logs)

    try:
        # Step 1: validate
        if not file_path.exists() or file_path.stat().st_size == 0:
            raise ValueError("Uploaded file is empty or missing.")
        logs.append(f"[{utc_now_iso()}] Verified SHA-256: {sha256[:16]}… ({file_path.stat().st_size} bytes)")
        steps[0]["status"] = "done"
        steps[1]["status"] = "running"
        _update_job(job_id, "running", steps, logs)

        # Step 2: extract raw text
        raw_text = extract_raw_text(file_path, ext)
        if not raw_text.strip():
            raise ValueError("No readable text found inside the uploaded resume.")
        logs.append(f"[{utc_now_iso()}] Extracted {len(raw_text)} characters across {len(raw_text.splitlines())} lines.")
        steps[1]["status"] = "done"
        steps[2]["status"] = "running"
        _update_job(job_id, "running", steps, logs)

        # Step 3 & 4: redact PII + extract claims
        extracted = extract_claims(raw_text)
        pii_found = [k for k, v in extracted["pii_hidden"].items() if v]
        logs.append(
            f"[{utc_now_iso()}] Redacted hidden fields: {', '.join(pii_found) if pii_found else 'none detected'}."
        )
        steps[2]["status"] = "done"
        steps[3]["status"] = "running"
        _update_job(job_id, "running", steps, logs)

        logs.append(
            f"[{utc_now_iso()}] Found {len(extracted['skills'])} skill(s) and {len(extracted['projects'])} project(s). Treated as untrusted data."
        )
        steps[3]["status"] = "done"
        steps[4]["status"] = "running"
        _update_job(job_id, "running", steps, logs)

        # Step 5: save to SQLite (hide PII on users table; omit from public cards)
        with get_conn() as conn:
            conn.execute(
                "UPDATE uploads SET extracted_json = ? WHERE id = ?",
                (json.dumps(extracted, sort_keys=True), upload_id),
            )
            pii = extracted["pii_hidden"]
            conn.execute(
                """
                UPDATE users
                SET name = COALESCE(?, name),
                    college = COALESCE(?, college),
                    email = COALESCE(?, email),
                    phone = COALESCE(?, phone)
                WHERE id = ?
                """,
                (pii.get("name"), pii.get("college"), pii.get("email"), pii.get("phone"), user_id),
            )
            append_audit(
                conn,
                actor="system",
                action="resume_parsed",
                target_id=upload_id,
                details={
                    "skills_count": len(extracted["skills"]),
                    "projects_count": len(extracted["projects"]),
                    "pii_redacted": pii_found,
                },
            )

        steps[4]["status"] = "done"
        logs.append(f"[{utc_now_iso()}] Saved claims to SQLite. Ready for user correction.")
        _update_job(
            job_id,
            "completed",
            steps,
            logs,
            result={
                "upload_id": upload_id,
                "skills_count": len(extracted["skills"]),
                "projects_count": len(extracted["projects"]),
                "pii_redacted": pii_found,
            },
        )
    except Exception as exc:
        logs.append(f"[{utc_now_iso()}] ERROR: {exc}")
        for s in steps:
            if s["status"] == "running":
                s["status"] = "failed"
        _update_job(job_id, "failed", steps, logs, result={"error": str(exc)})


@router.get("/consents")
def list_consents(user_id: str = Query(..., min_length=2)):
    with get_conn() as conn:
        _ensure_user(conn, user_id)
        rows = conn.execute("SELECT * FROM consents WHERE user_id = ?", (user_id,)).fetchall()
        by_source = {r["source"]: dict(r) for r in rows}

    items = []
    for spec in CONSENT_CATALOG:
        row = by_source.get(spec["source"])
        active = bool(row and row["granted"] == 1 and row["revoked_at"] is None)
        items.append(
            {
                **spec,
                "granted": active,
                "granted_at": row["granted_at"] if row else None,
                "revoked_at": row["revoked_at"] if row else None,
            }
        )
    return {"user_id": user_id, "consents": items}


@router.post("/consents")
def set_consent(req: ConsentUpdateRequest):
    spec = next((c for c in CONSENT_CATALOG if c["source"] == req.source), None)
    if not spec:
        raise HTTPException(status_code=400, detail=f"Unknown consent source '{req.source}'.")

    now = utc_now_iso()
    with get_conn() as conn:
        _ensure_user(conn, req.user_id)
        existing = conn.execute(
            "SELECT id FROM consents WHERE user_id = ? AND source = ?",
            (req.user_id, req.source),
        ).fetchone()
        if existing:
            conn.execute(
                """
                UPDATE consents
                SET granted = ?, granted_at = ?, revoked_at = ?
                WHERE id = ?
                """,
                (
                    1 if req.granted else 0,
                    now if req.granted else None,
                    None if req.granted else now,
                    existing["id"],
                ),
            )
        else:
            conn.execute(
                """
                INSERT INTO consents (id, user_id, source, purpose, data_collected, retention_days, granted, granted_at, revoked_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    f"cns-{secrets.token_hex(5)}",
                    req.user_id,
                    spec["source"],
                    spec["purpose"],
                    spec["data_collected"],
                    spec["retention_days"],
                    1 if req.granted else 0,
                    now if req.granted else None,
                    None if req.granted else now,
                ),
            )
        append_audit(
            conn,
            actor=req.user_id,
            action="consent_granted" if req.granted else "consent_revoked",
            target_id=req.source,
            details={"source": req.source},
        )

    return {"ok": True, "source": req.source, "granted": req.granted, "timestamp": now}


@router.delete("/consents/{user_id}/{source}")
def revoke_and_delete_source(user_id: str, source: str):
    """Revoke consent for a source and delete all stored files/uploads/evidence for it."""
    if not any(c["source"] == source for c in CONSENT_CATALOG):
        raise HTTPException(status_code=400, detail="Unknown source.")

    now = utc_now_iso()
    deleted_uploads = 0
    deleted_evidence = 0
    with get_conn() as conn:
        conn.execute(
            "UPDATE consents SET granted = 0, revoked_at = ? WHERE user_id = ? AND source = ?",
            (now, user_id, source),
        )
        # Delete matching uploaded files from disk + DB
        rows = conn.execute(
            "SELECT id, storage_path FROM uploads WHERE user_id = ? AND kind = ?",
            (user_id, source),
        ).fetchall()
        for r in rows:
            if r["storage_path"]:
                p = Path(r["storage_path"])
                if p.exists():
                    try:
                        p.unlink()
                    except OSError:
                        pass
        deleted_uploads = len(rows)
        conn.execute("DELETE FROM uploads WHERE user_id = ? AND kind = ?", (user_id, source))

        cur = conn.execute(
            "DELETE FROM evidence WHERE user_id = ? AND source_type = ?",
            (user_id, source),
        )
        deleted_evidence = cur.rowcount

        if source == "resume":
            conn.execute(
                "UPDATE users SET name = NULL, college = NULL, email = NULL, phone = NULL WHERE id = ?",
                (user_id,),
            )

        append_audit(
            conn,
            actor=user_id,
            action="source_data_deleted",
            target_id=source,
            details={"deleted_uploads": deleted_uploads, "deleted_evidence": deleted_evidence},
        )

    return {
        "ok": True,
        "source": source,
        "deleted_uploads": deleted_uploads,
        "deleted_evidence": deleted_evidence,
    }


@router.post("/resumes/upload")
async def upload_resume(
    background_tasks: BackgroundTasks,
    user_id: str = Form(...),
    file: UploadFile = File(...),
):
    """Upload PDF or DOCX resume (<=5 MB) and parse claims in a background job."""
    with get_conn() as conn:
        _ensure_user(conn, user_id)
        if not _has_active_consent(conn, user_id, "resume"):
            raise HTTPException(
                status_code=403,
                detail="Resume consent is required before uploading a file. Tick the Resume consent box first.",
            )

    orig_name = Path(file.filename or "resume").name
    ext = Path(orig_name).suffix.lower()
    if ext not in ALLOWED_EXTS:
        raise HTTPException(
            status_code=400,
            detail="Only PDF (.pdf) and Word (.docx) resumes are supported.",
        )

    data = await file.read()
    if len(data) == 0:
        raise HTTPException(status_code=400, detail="Uploaded file is empty.")
    if len(data) > MAX_RESUME_BYTES:
        raise HTTPException(
            status_code=413,
            detail=f"File exceeds the 5 MB limit ({len(data) / (1024 * 1024):.2f} MB uploaded).",
        )

    # Lightweight magic-byte check to reject renamed executables
    if ext == ".pdf" and not data.startswith(b"%PDF"):
        raise HTTPException(status_code=400, detail="File does not appear to be a valid PDF.")
    if ext == ".docx" and not data.startswith(b"PK"):
        raise HTTPException(status_code=400, detail="File does not appear to be a valid DOCX.")

    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    upload_id = f"res-{secrets.token_hex(5)}"
    job_id = f"job-{secrets.token_hex(5)}"
    safe_path = UPLOADS_DIR / f"{upload_id}{ext}"
    safe_path.write_bytes(data)
    digest = hashlib.sha256(data).hexdigest()
    now = utc_now_iso()

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO uploads (id, user_id, kind, filename, size_bytes, sha256, storage_path, extracted_json, created_at)
            VALUES (?, ?, 'resume', ?, ?, ?, ?, NULL, ?)
            """,
            (upload_id, user_id, orig_name, len(data), digest, str(safe_path), now),
        )
        conn.execute(
            """
            INSERT INTO jobs (id, user_id, kind, status, steps_json, logs_json, created_at, updated_at)
            VALUES (?, ?, 'resume_parse', 'queued', '[]', '[]', ?, ?)
            """,
            (job_id, user_id, now, now),
        )
        append_audit(
            conn,
            actor=user_id,
            action="resume_uploaded",
            target_id=upload_id,
            details={"filename": orig_name, "size_bytes": len(data), "sha256": digest},
        )

    background_tasks.add_task(_process_resume_job, job_id, upload_id, user_id, safe_path, ext, digest)

    return {
        "upload_id": upload_id,
        "job_id": job_id,
        "filename": orig_name,
        "size_bytes": len(data),
        "sha256": digest,
        "status": "queued",
    }


@router.get("/jobs/{job_id}")
def get_job(job_id: str):
    with get_conn() as conn:
        row = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Job not found.")
    return {
        "id": row["id"],
        "kind": row["kind"],
        "status": row["status"],
        "steps": json.loads(row["steps_json"]),
        "logs": json.loads(row["logs_json"]),
        "result": json.loads(row["result_json"]) if row["result_json"] else None,
        "updated_at": row["updated_at"],
    }


@router.get("/users/{user_id}/resumes")
def list_user_resumes(user_id: str):
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, filename, size_bytes, sha256, extracted_json, created_at FROM uploads WHERE user_id = ? AND kind = 'resume' ORDER BY created_at DESC",
            (user_id,),
        ).fetchall()
    out = []
    for r in rows:
        ext = json.loads(r["extracted_json"]) if r["extracted_json"] else None
        out.append(
            {
                "upload_id": r["id"],
                "filename": r["filename"],
                "size_bytes": r["size_bytes"],
                "sha256": r["sha256"],
                "created_at": r["created_at"],
                "extracted": {
                    "skills": ext.get("skills", []) if ext else [],
                    "projects": ext.get("projects", []) if ext else [],
                    "redacted_preview": ext.get("redacted_preview", "") if ext else "",
                    "pii_detected_fields": [k for k, v in (ext.get("pii_hidden", {}) if ext else {}).items() if v],
                    "untrusted_data_notice": ext.get("untrusted_data_notice", "") if ext else "",
                }
                if ext
                else None,
            }
        )
    return {"resumes": out}


@router.put("/resumes/{upload_id}/claims")
def update_resume_claims(upload_id: str, req: UpdateClaimsRequest):
    with get_conn() as conn:
        row = conn.execute(
            "SELECT extracted_json, user_id FROM uploads WHERE id = ? AND kind = 'resume'",
            (upload_id,),
        ).fetchone()
        if not row or row["user_id"] != req.user_id:
            raise HTTPException(status_code=404, detail="Resume upload not found.")
        current = json.loads(row["extracted_json"] or "{}")
        clean_skills = [s.strip() for s in req.skills if s.strip()][:50]
        clean_projects = [
            {
                "id": p.get("id") or f"proj-{i + 1}",
                "title": (p.get("title") or "").strip()[:80],
                "description": (p.get("description") or "").strip()[:240],
            }
            for i, p in enumerate(req.projects)
            if (p.get("title") or "").strip()
        ][:20]
        current["skills"] = clean_skills
        current["projects"] = clean_projects
        conn.execute(
            "UPDATE uploads SET extracted_json = ? WHERE id = ?",
            (json.dumps(current, sort_keys=True), upload_id),
        )
        append_audit(
            conn,
            actor=req.user_id,
            action="resume_claims_updated",
            target_id=upload_id,
            details={"skills_count": len(clean_skills), "projects_count": len(clean_projects)},
        )
    return {"ok": True, "skills": clean_skills, "projects": clean_projects}
