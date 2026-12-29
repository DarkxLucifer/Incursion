"""Pluggable Rings activity adapter (Simulated implementation for Phase 5).

Swap SimulatedRingsBackendAdapter with a real Rings desktop IPC/API adapter once connected.
"""

from __future__ import annotations

import hashlib
import json
from abc import ABC, abstractmethod
from typing import Any


def _event_hash(prev_hash: str, ev: dict[str, Any]) -> str:
    raw = prev_hash + "|" + json.dumps(ev, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()[:16]


class RingsBackendAdapter(ABC):
    is_simulated: bool = True
    source_label: str = "Simulated"

    @abstractmethod
    def fetch_raw_events(self, persona: str) -> list[dict[str, Any]]:
        raise NotImplementedError


def _chain(events: list[dict[str, Any]], break_index: int | None = None) -> list[dict[str, Any]]:
    prev = "0000genesis"
    out = []
    for idx, ev in enumerate(events):
        item = {**ev}
        if break_index is not None and idx == break_index:
            item["prev_hash"] = "tampered_deadbeef"
        else:
            item["prev_hash"] = prev
        item["event_hash"] = _event_hash(item["prev_hash"], ev)
        prev = item["event_hash"]
        out.append(item)
    return out


class SimulatedRingsBackendAdapter(RingsBackendAdapter):
    is_simulated = True
    source_label = "Simulated preview: Rings is not connected yet."

    def fetch_raw_events(self, persona: str) -> list[dict[str, Any]]:
        p = persona.strip().lower()
        if p == "padded":
            base = [
                {"offset_s": 0, "kind": "file", "detail": "Opened dashboard.tsx", "outcome": "neutral"},
                {"offset_s": 1400, "kind": "private", "detail": "C:\\Users\\demo\\Personal\\bank_notes.txt", "outcome": "neutral"},
                {"offset_s": 2800, "kind": "idle", "detail": "No edits detected (23m)", "outcome": "neutral"},
                {"offset_s": 4300, "kind": "idle", "detail": "No edits detected (25m)", "outcome": "neutral"},
                {"offset_s": 5800, "kind": "command", "detail": "git status (no diff)", "outcome": "neutral"},
                {"offset_s": 7100, "kind": "file", "detail": "Edited comment line in dashboard.tsx", "outcome": "neutral"},
            ]
            return _chain(base)

        if p == "scripted":
            base = [
                {"offset_s": 0, "kind": "file", "detail": "Opened auth_service.py", "outcome": "neutral"},
                {"offset_s": 20, "kind": "paste", "detail": "Inserted 420 lines (similarity 91%)", "outcome": "neutral", "paste_chars": 13400, "similarity": 0.91},
                {"offset_s": 40, "kind": "ai_agent", "detail": "Auto-applied batch rename", "outcome": "pass"},
                {"offset_s": 60, "kind": "command", "detail": "pytest -q (0 retries)", "outcome": "pass"},
                {"offset_s": 80, "kind": "file", "detail": "Committed auth_service.py", "outcome": "pass"},
            ]
            return _chain(base, break_index=3)

        if p == "borderline":
            base = [
                {"offset_s": 0, "kind": "file", "detail": "Opened api/invoice.ts", "outcome": "neutral"},
                {"offset_s": 65, "kind": "paste", "detail": "Pasted open-source schema template (180 lines)", "outcome": "neutral", "paste_chars": 4200, "similarity": 0.56},
                {"offset_s": 240, "kind": "file", "detail": "Refactored tax fields for local schema", "outcome": "neutral"},
                {"offset_s": 480, "kind": "command", "detail": "npm test — 1 failed (rounding bug)", "outcome": "fail"},
                {"offset_s": 710, "kind": "ai_agent", "detail": "Asked local agent to explain float rounding", "outcome": "neutral"},
                {"offset_s": 960, "kind": "command", "detail": "npm test — 12 passed", "outcome": "pass"},
            ]
            return _chain(base)

        # default: genuine
        base = [
            {"offset_s": 0, "kind": "file", "detail": "Opened project/api/auth.py", "outcome": "neutral"},
            {"offset_s": 110, "kind": "private", "detail": "C:\\Users\\priya\\Documents\\secrets\\.env", "outcome": "neutral"},
            {"offset_s": 195, "kind": "file", "detail": "Added JWT expiry validation guard", "outcome": "neutral"},
            {"offset_s": 390, "kind": "command", "detail": "pytest — 2 failed, 14 passed", "outcome": "fail"},
            {"offset_s": 635, "kind": "ai_agent", "detail": "Approved diff review in Rings agent", "outcome": "neutral"},
            {"offset_s": 870, "kind": "command", "detail": "pytest — 16 passed", "outcome": "pass"},
            {"offset_s": 1020, "kind": "file", "detail": "Committed fix with artifact digest", "outcome": "pass"},
        ]
        return _chain(base)


default_rings_adapter: RingsBackendAdapter = SimulatedRingsBackendAdapter()
