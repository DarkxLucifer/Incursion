"""SQLite database initialization and helpers for SkillProof."""

from __future__ import annotations

import json
import os
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

BASE_DIR = Path(__file__).resolve().parent


def get_db_path() -> Path:
    raw = os.getenv("SKILLPROOF_DB_PATH", "skillproof.db")
    p = Path(raw)
    return p if p.is_absolute() else BASE_DIR / p


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(str(get_db_path()), timeout=10)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    journal_mode = os.getenv("SKILLPROOF_SQLITE_JOURNAL_MODE", "WAL").strip().upper()
    if journal_mode not in {"WAL", "DELETE", "TRUNCATE", "PERSIST", "MEMORY", "OFF"}:
        journal_mode = "WAL"
    conn.execute(f"PRAGMA journal_mode = {journal_mode};")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db() -> None:
    """Create all 9 required SkillProof tables (plus jobs table for background runs)."""
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (
                id TEXT PRIMARY KEY,
                display_handle TEXT NOT NULL,
                name TEXT,
                college TEXT,
                email TEXT,
                phone TEXT,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS consents (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                source TEXT NOT NULL,
                purpose TEXT NOT NULL,
                data_collected TEXT NOT NULL,
                retention_days INTEGER NOT NULL DEFAULT 30,
                granted INTEGER NOT NULL DEFAULT 0,
                granted_at TEXT,
                revoked_at TEXT,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS uploads (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                filename TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                storage_path TEXT,
                extracted_json TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS evidence (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                source_type TEXT NOT NULL,
                title TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                event_hash TEXT NOT NULL,
                prev_hash TEXT,
                is_simulated INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS checks (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                evidence_id TEXT,
                claim_text TEXT,
                check_name TEXT NOT NULL,
                status TEXT NOT NULL,
                claim_status TEXT,
                signal_strength TEXT NOT NULL DEFAULT 'Standard',
                explanation TEXT NOT NULL,
                links_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS reviews (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                target_type TEXT NOT NULL,
                target_id TEXT NOT NULL,
                reason TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'pending',
                decision_note TEXT,
                decided_at TEXT,
                created_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS cards (
                card_id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                signer_name TEXT NOT NULL,
                signer_key_id TEXT NOT NULL,
                public_key_hex TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                payload_sha256 TEXT NOT NULL,
                signature_hex TEXT NOT NULL,
                private_salts_json TEXT NOT NULL,
                verdict TEXT NOT NULL,
                is_simulated INTEGER NOT NULL DEFAULT 0,
                issued_at TEXT NOT NULL,
                FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS share_links (
                token TEXT PRIMARY KEY,
                card_id TEXT NOT NULL,
                employer_name TEXT NOT NULL,
                disclosed_fields_json TEXT NOT NULL,
                created_at TEXT NOT NULL,
                expires_at TEXT,
                FOREIGN KEY (card_id) REFERENCES cards(card_id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                actor TEXT NOT NULL,
                action TEXT NOT NULL,
                target_id TEXT,
                details_json TEXT NOT NULL DEFAULT '{}',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS jobs (
                id TEXT PRIMARY KEY,
                user_id TEXT NOT NULL,
                kind TEXT NOT NULL,
                status TEXT NOT NULL,
                steps_json TEXT NOT NULL DEFAULT '[]',
                logs_json TEXT NOT NULL DEFAULT '[]',
                result_json TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )


def append_audit(
    conn: sqlite3.Connection,
    actor: str,
    action: str,
    target_id: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    conn.execute(
        """
        INSERT INTO audit_log (actor, action, target_id, details_json, created_at)
        VALUES (?, ?, ?, ?, ?)
        """,
        (actor, action, target_id, json.dumps(details or {}, sort_keys=True), utc_now_iso()),
    )
