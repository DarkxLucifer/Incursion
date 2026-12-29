"""Winnowing token fingerprinting for copy detection with side-by-side matching lines.

Ignores libraries, lockfiles, generated files, assets, and tiny files.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

IGNORE_PATH_RE = re.compile(
    r"(^|/)(node_modules|dist|build|\.next|vendor|venv|\.venv|__pycache__|\.git)/"
    r"|\.min\.(js|css)$"
    r"|\.lock$"
    r"|(^|/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml|poetry\.lock|license(\..*)?|\.gitignore|\.editorconfig)$"
    r"|\.(png|jpg|jpeg|gif|svg|ico|webp|woff2?|ttf|pdf|zip|map)$",
    re.IGNORECASE,
)

CODE_EXT_RE = re.compile(
    r"\.(py|js|jsx|ts|tsx|java|go|rs|cpp|cc|c|h|cs|rb|php|html|css|sql)$",
    re.IGNORECASE,
)

TOKEN_RE = re.compile(r"[A-Za-z_][A-Za-z0-9_]*|\d+|==|!=|<=|>=|=>|[{}()\[\];.,:+\-*/=<>]")


def is_ignored_path(path: str) -> bool:
    return bool(IGNORE_PATH_RE.search(path))


def is_code_file(path: str) -> bool:
    return bool(CODE_EXT_RE.search(path)) and not is_ignored_path(path)


def strip_comments(code: str) -> str:
    # Remove single-line // and # comments plus simple /* ... */ blocks
    code = re.sub(r"/\*.*?\*/", "", code, flags=re.DOTALL)
    lines = []
    for line in code.splitlines():
        stripped = line.strip()
        if stripped.startswith("//") or stripped.startswith("#"):
            lines.append("")
        else:
            lines.append(line)
    return "\n".join(lines)


def tokenize_with_lines(code: str) -> list[tuple[str, int]]:
    """Return list of (normalized_token, 1-indexed line_number)."""
    cleaned = strip_comments(code)
    out: list[tuple[str, int]] = []
    for line_no, line in enumerate(cleaned.splitlines(), start=1):
        for m in TOKEN_RE.finditer(line):
            tok = m.group(0).lower()
            out.append((tok, line_no))
    return out


def winnow_fingerprints(code: str, k: int = 5, w: int = 4) -> dict[str, int]:
    """Compute Winnowing fingerprints mapped to their first 1-indexed line number.

    Returns dict: {fingerprint_hex: line_number}
    """
    tokens = tokenize_with_lines(code)
    if len(tokens) < k + 2:
        return {}

    kgrams: list[tuple[str, int]] = []
    for i in range(len(tokens) - k + 1):
        gram = " ".join(t[0] for t in tokens[i : i + k])
        digest = hashlib.sha1(gram.encode("utf-8")).hexdigest()[:12]
        kgrams.append((digest, tokens[i][1]))

    if len(kgrams) <= w:
        best = min(kgrams, key=lambda x: x[0])
        return {best[0]: best[1]}

    fps: dict[str, int] = {}
    for i in range(len(kgrams) - w + 1):
        window = kgrams[i : i + w]
        # rightmost minimum per standard Winnowing
        min_hash = min(h for h, _ in window)
        for h, ln in reversed(window):
            if h == min_hash:
                fps.setdefault(h, ln)
                break
    return fps


def _snippet_around(code: str, line_no: int, radius: int = 2) -> str:
    lines = code.splitlines()
    if not lines:
        return ""
    start = max(0, line_no - 1 - radius)
    end = min(len(lines), line_no + radius)
    numbered = [f"{i + 1}: {lines[i]}" for i in range(start, end)]
    return "\n".join(numbered)


def compare_file_sets(
    target_files: dict[str, str],
    reference_sets: list[tuple[str, dict[str, str]]],
    min_shared: int = 3,
    min_ratio: float = 0.28,
) -> dict[str, Any]:
    """Compare target_files against one or more labeled reference file dicts.

    Returns overall similarity summary + side-by-side matching line snippets.
    """
    target_fps: dict[str, dict[str, int]] = {}
    for path, content in target_files.items():
        if not is_code_file(path):
            continue
        fp = winnow_fingerprints(content)
        if fp:
            target_fps[path] = fp

    matches: list[dict[str, Any]] = []
    compared_files_count = 0

    for ref_label, ref_files in reference_sets:
        for ref_path, ref_code in ref_files.items():
            if not is_code_file(ref_path):
                continue
            ref_fp = winnow_fingerprints(ref_code)
            if not ref_fp:
                continue
            compared_files_count += 1
            ref_keys = set(ref_fp.keys())

            for tgt_path, tgt_fp in target_fps.items():
                shared = set(tgt_fp.keys()) & ref_keys
                if len(shared) < min_shared:
                    continue
                ratio = len(shared) / max(1, min(len(tgt_fp), len(ref_fp)))
                if ratio < min_ratio:
                    continue
                sample_hash = sorted(shared)[0]
                t_line = tgt_fp[sample_hash]
                r_line = ref_fp[sample_hash]
                matches.append(
                    {
                        "target_file": tgt_path,
                        "reference_label": ref_label,
                        "reference_file": ref_path,
                        "shared_fingerprints": len(shared),
                        "similarity": round(ratio, 2),
                        "target_line": t_line,
                        "reference_line": r_line,
                        "target_snippet": _snippet_around(target_files[tgt_path], t_line),
                        "reference_snippet": _snippet_around(ref_code, r_line),
                    }
                )

    matches.sort(key=lambda m: (m["similarity"], m["shared_fingerprints"]), reverse=True)
    max_sim = matches[0]["similarity"] if matches else 0.0

    return {
        "target_code_files": len(target_fps),
        "compared_reference_files": compared_files_count,
        "match_count": len(matches),
        "max_similarity": max_sim,
        "matches": matches[:8],
    }
