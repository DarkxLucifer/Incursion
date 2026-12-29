"""Modal deployment for SkillProof (FastAPI backend + built Vite frontend on one origin).

Deploy with:
    modal deploy modal_app.py

Requires Modal Secret `skillproof-secrets` containing:
    ED25519_PRIVATE_KEY_HEX=<64-hex-char Ed25519 seed>
    ISSUER_NAME=SkillProof Verification Authority
(Optional: GITHUB_TOKEN, AI_API_KEY)
"""

from __future__ import annotations

import os
import sys
from pathlib import Path

import modal

ROOT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = ROOT_DIR / "backend"
DIST_DIR = ROOT_DIR / "skillproof-site" / "dist"

VOLUME_PATH = "/data"

app = modal.App("skillproof")
volume = modal.Volume.from_name("skillproof-data", create_if_missing=True)

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install_from_requirements(str(BACKEND_DIR / "requirements.txt"))
    .add_local_dir(
        str(BACKEND_DIR),
        remote_path="/app/backend",
        ignore=[
            ".env",
            ".env.*",
            "*.db",
            "*.db-journal",
            "*.db-wal",
            "*.db-shm",
            "uploads",
            "uploads/**",
            "__pycache__",
            "**/__pycache__",
            "*.pyc",
            "test_phase*.py",
        ],
    )
    .add_local_dir(str(DIST_DIR), remote_path="/app/dist")
)


@app.function(
    image=image,
    volumes={VOLUME_PATH: volume},
    secrets=[modal.Secret.from_name("skillproof-secrets")],
    max_containers=1,
    timeout=300,
    env={
        "SKILLPROOF_DB_PATH": "/data/skillproof.db",
        "SKILLPROOF_UPLOADS_DIR": "/data/uploads",
        "SKILLPROOF_SQLITE_JOURNAL_MODE": "DELETE",
        "ALLOWED_ORIGINS": "*",
    },
)
@modal.asgi_app()
def web():
    from fastapi import HTTPException, Request
    from fastapi.responses import FileResponse
    from fastapi.staticfiles import StaticFiles

    backend_path = "/app/backend"
    if backend_path not in sys.path:
        sys.path.insert(0, backend_path)

    Path("/data/uploads").mkdir(parents=True, exist_ok=True)

    from db import init_db
    from main import app as fastapi_app

    init_db()

    @fastapi_app.middleware("http")
    async def commit_volume_on_write(request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith("/api/") and request.method in {
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
        }:
            try:
                volume.commit()
            except Exception:
                # Non-fatal if background task commits concurrently
                pass
        return response

    dist_path = Path("/app/dist").resolve()
    assets_dir = dist_path / "assets"
    if assets_dir.is_dir():
        fastapi_app.mount(
            "/assets",
            StaticFiles(directory=str(assets_dir)),
            name="static-assets",
        )

    @fastapi_app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/") or full_path == "api":
            raise HTTPException(status_code=404, detail="API endpoint not found.")
        candidate = (dist_path / full_path).resolve()
        if (
            full_path
            and str(candidate).startswith(str(dist_path))
            and candidate.is_file()
        ):
            return FileResponse(str(candidate))
        index_file = dist_path / "index.html"
        if not index_file.is_file():
            raise HTTPException(status_code=503, detail="Frontend build missing.")
        return FileResponse(str(index_file))

    return fastapi_app
