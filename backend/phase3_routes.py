"""Phase 3 routes:
- Server-side GitHub analyzer (messages vs diffs, forks, CI, tests, winnowing copy detection)
- Safe Project ZIP analyzer (no code execution, zip-slip/bomb protection, placeholders, README vs code)
- Resume claim cross-evaluation (Supported, Partly supported, No evidence, Contradicted)
- Rule-based overall verdict (no invented percentages)
"""

from __future__ import annotations

import base64
import hashlib
import json
import os
import re
import secrets
from pathlib import Path
from typing import Any

import httpx
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from pydantic import BaseModel, Field

from db import append_audit, get_conn, utc_now_iso
from winnowing import compare_file_sets, is_code_file, is_ignored_path

from zip_checker import inspect_project_zip

router = APIRouter(prefix="/api", tags=["phase3"])

MAX_DETAIL_SAMPLES = 8
VAGUE_MSG_RE = re.compile(
    r"^(fix|fixed|update|updated|wip|test|changes|stuff|misc|commit|initial commit|temp|\.+|ok|done|minor|patch)$",
    re.IGNORECASE,
)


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


def _parse_github_url(raw: str) -> tuple[str, str] | None:
    cleaned = raw.strip().removesuffix(".git").rstrip("/")
    m = re.search(r"github\.com/([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)", cleaned, re.IGNORECASE)
    if m:
        return m.group(1), m.group(2)
    m2 = re.match(r"^([A-Za-z0-9_.-]+)/([A-Za-z0-9_.-]+)$", cleaned)
    if m2:
        return m2.group(1), m2.group(2)
    return None


def _gh_headers() -> dict[str, str]:
    headers = {"Accept": "application/vnd.github+json", "User-Agent": "SkillProof-Backend/0.1"}
    token = os.getenv("GITHUB_TOKEN", "").strip()
    if token:
        headers["Authorization"] = f"Bearer {token}"
    return headers


def _compute_verdict(
    ownership_ok: bool,
    tests_or_ci_ok: bool,
    serious_flags: list[str],
    weak_or_conflict_flags: list[str],
    checked_count: int,
) -> str:
    """Strict rule-based decision — never uses an invented percentage."""
    if serious_flags:
        return "Suspicious"
    if checked_count < 2:
        return "Not enough evidence"
    if weak_or_conflict_flags:
        return "Needs review"
    if ownership_ok and tests_or_ci_ok:
        return "Strong evidence"
    return "Needs review"


def _load_other_submissions_code(conn, exclude_user_id: str) -> list[tuple[str, dict[str, str]]]:
    """Load stored code_contents maps from other users' ZIP/GitHub evidence for copy comparison."""
    rows = conn.execute(
        "SELECT id, title, payload_json FROM evidence WHERE user_id != ? AND source_type IN ('zip', 'github') LIMIT 25",
        (exclude_user_id,),
    ).fetchall()
    out: list[tuple[str, dict[str, str]]] = []
    for r in rows:
        try:
            payload = json.loads(r["payload_json"])
            cc = payload.get("code_contents")
            if isinstance(cc, dict) and cc:
                out.append((f"Submission {r['title']}", cc))
        except Exception:
            continue
    return out


class GithubAnalyzeRequest(BaseModel):
    user_id: str
    repo_url: str
    username: str
    reference_urls: list[str] = Field(default_factory=list)


class OwnershipVerifyRequest(BaseModel):
    user_id: str
    repo_url: str
    code: str
    default_branch: str = "main"


class EvaluateClaimsRequest(BaseModel):
    user_id: str


@router.post("/github/analyze")
async def analyze_github(req: GithubAnalyzeRequest):
    """Server-side GitHub REST analysis with diff-vs-message & Winnowing copy checks."""
    with get_conn() as conn:
        _ensure_user(conn, req.user_id)
        if not _has_consent(conn, req.user_id, "github"):
            raise HTTPException(
                status_code=403,
                detail="GitHub consent is required before analyzing a repository.",
            )

    parsed = _parse_github_url(req.repo_url)
    if not parsed:
        raise HTTPException(status_code=400, detail="Enter a valid public GitHub repository URL.")
    owner, repo = parsed
    username = req.username.strip().lstrip("@")
    if not username:
        raise HTTPException(status_code=400, detail="GitHub username is required.")

    base = f"https://api.github.com/repos/{owner}/{repo}"
    repo_url = f"https://github.com/{owner}/{repo}"
    headers = _gh_headers()

    api_calls = 0
    rate_remaining: str | None = None

    async with httpx.AsyncClient(headers=headers, timeout=15) as client:
        async def fetch(url: str) -> httpx.Response:
            nonlocal api_calls, rate_remaining
            api_calls += 1
            r = await client.get(url)
            rem = r.headers.get("x-ratelimit-remaining")
            if rem is not None:
                rate_remaining = rem
            return r

        repo_res = await fetch(base)
        if repo_res.status_code == 404:
            raise HTTPException(status_code=404, detail="Repository not found or is private.")
        if repo_res.status_code == 403 and repo_res.headers.get("x-ratelimit-remaining") == "0":
            raise HTTPException(status_code=429, detail="GitHub API rate limit reached. Add GITHUB_TOKEN in backend/.env or retry later.")
        if repo_res.status_code != 200:
            raise HTTPException(status_code=502, detail=f"GitHub API returned HTTP {repo_res.status_code}.")

        repo_data = repo_res.json()
        branch = repo_data.get("default_branch", "main")
        is_fork = bool(repo_data.get("fork"))

        commits_res = await fetch(f"{base}/commits?per_page=30")
        commits = commits_res.json() if commits_res.status_code == 200 else []

        # Sample detailed commits for diffs & message-vs-diff alignment
        sampled_details: list[dict[str, Any]] = []
        msg_mismatches = 0
        for cm in commits[:MAX_DETAIL_SAMPLES]:
            det_res = await fetch(f"{base}/commits/{cm['sha']}")
            if det_res.status_code == 200:
                d = det_res.json()
                files = [f.get("filename", "") for f in d.get("files", [])]
                adds = d.get("stats", {}).get("additions", 0)
                dels = d.get("stats", {}).get("deletions", 0)
                msg = (cm.get("commit", {}).get("message") or "").split("\n")[0]
                # Simple honest mismatch check: message says "add test" with no test file changed
                if re.search(r"\badd(ed)?\s+tests?\b", msg, re.IGNORECASE) and not any(
                    re.search(r"test|spec", fn, re.IGNORECASE) for fn in files
                ):
                    msg_mismatches += 1
                sampled_details.append(
                    {"sha": cm["sha"][:7], "message": msg, "additions": adds, "deletions": dels, "files": files, "url": cm.get("html_url")}
                )

        tree_res = await fetch(f"{base}/git/trees/{branch}?recursive=1")
        tree_items = tree_res.json().get("tree", []) if tree_res.status_code == 200 else []
        tree_paths = [t["path"] for t in tree_items if t.get("type") == "blob"]

        readme_res = await fetch(f"{base}/readme")
        readme_text = ""
        if readme_res.status_code == 200:
            content_b64 = readme_res.json().get("content", "")
            try:
                readme_text = base64.b64decode(content_b64).decode("utf-8", errors="ignore")
            except Exception:
                readme_text = ""

        runs_res = await fetch(f"{base}/actions/runs?per_page=5")
        runs = runs_res.json().get("workflow_runs", []) if runs_res.status_code == 200 else []

        # Fetch up to 6 small code files for Winnowing comparison
        code_contents: dict[str, str] = {}
        for item in tree_items:
            p = item.get("path", "")
            if item.get("type") == "blob" and is_code_file(p) and (item.get("size") or 0) <= 60_000:
                raw_r = await fetch(f"https://raw.githubusercontent.com/{owner}/{repo}/{branch}/{p}")
                if raw_r.status_code == 200:
                    code_contents[p] = raw_r.text
                if len(code_contents) >= 6:
                    break

        # Fetch small code samples from optional reference repos
        ref_sets: list[tuple[str, dict[str, str]]] = []
        for ref_url in req.reference_urls[:2]:
            rp = _parse_github_url(ref_url)
            if not rp:
                continue
            r_owner, r_repo = rp
            rt = await fetch(f"https://api.github.com/repos/{r_owner}/{r_repo}/git/trees/HEAD?recursive=1")
            if rt.status_code == 200:
                ref_code: dict[str, str] = {}
                for it in rt.json().get("tree", []):
                    p = it.get("path", "")
                    if it.get("type") == "blob" and is_code_file(p) and (it.get("size") or 0) <= 60_000:
                        rr = await fetch(f"https://raw.githubusercontent.com/{r_owner}/{r_repo}/HEAD/{p}")
                        if rr.status_code == 200:
                            ref_code[p] = rr.text
                        if len(ref_code) >= 6:
                            break
                if ref_code:
                    ref_sets.append((f"{r_owner}/{r_repo}", ref_code))

    # Compare against other DB submissions too
    with get_conn() as conn:
        ref_sets.extend(_load_other_submissions_code(conn, req.user_id))

    copy_report = compare_file_sets(code_contents, ref_sets)

    # Evaluate checks
    ownership_code = f"SKILLPROOF-{secrets.token_hex(3).upper()}"
    user_commits = [
        c for c in commits if (c.get("author") or {}).get("login", "").lower() == username.lower()
    ]
    share_pct = round((len(user_commits) / len(commits)) * 100) if commits else 0
    vague_count = sum(
        1 for c in commits if VAGUE_MSG_RE.match((c.get("commit", {}).get("message") or "").split("\n")[0].strip())
    )
    total_added = sum(d["additions"] for d in sampled_details)
    largest_add = max((d["additions"] for d in sampled_details), default=0)
    sudden_upload = total_added >= 400 and (largest_add / max(1, total_added)) >= 0.85 and len(sampled_details) >= 2
    test_files = [
        p for p in tree_paths if re.search(r"(^|/)(test|tests|__tests__)/|\.(test|spec)\.(js|ts|py)$|(^|/)test(_.*)?\.(js|ts|py)$", p, re.IGNORECASE)
    ]
    ci_ok = bool(runs and runs[0].get("conclusion") == "success")

    checks = [
        {
            "check_name": "Ownership code",
            "status": "Not checked",
            "explanation": f"Add {ownership_code} to README.md or .skillproof-verify and verify control.",
            "links": [{"label": "Repository", "url": repo_url}],
        },
        {
            "check_name": "Commit history",
            "status": "Warning" if (commits and share_pct < 20) else ("Pass" if commits else "Not checked"),
            "explanation": f"{len(user_commits)}/{len(commits)} recent commits authored by {username} ({share_pct}%).",
            "links": [{"label": "Commits", "url": f"{repo_url}/commits"}],
        },
        {
            "check_name": "Commit messages vs diffs",
            "status": "Warning" if (msg_mismatches > 0 or (commits and vague_count / len(commits) >= 0.4)) else ("Pass" if commits else "Not checked"),
            "explanation": f"{vague_count} vague message(s), {msg_mismatches} message-vs-diff mismatch(es) across {len(sampled_details)} sampled diffs.",
            "links": [{"label": d["sha"], "url": d["url"]} for d in sampled_details[:3] if d.get("url")],
        },
        {
            "check_name": "Sudden large uploads",
            "status": "Warning" if sudden_upload else ("Pass" if sampled_details else "Not checked"),
            "explanation": f"Sampled {len(sampled_details)} commits (+{total_added} lines, largest +{largest_add}).",
            "links": [],
        },
        {
            "check_name": "Fork status",
            "status": "Warning" if is_fork else "Pass",
            "explanation": "Repository is a fork." if is_fork else "Repository is not a fork.",
            "links": [{"label": "Network", "url": f"{repo_url}/network/members"}],
        },
        {
            "check_name": "CI & tests",
            "status": "Pass" if (ci_ok or len(test_files) > 0) else "Warning",
            "explanation": f"{len(test_files)} test file(s); CI: {runs[0].get('conclusion') if runs else 'none'}.",
            "links": [{"label": "Actions", "url": f"{repo_url}/actions"}],
        },
        {
            "check_name": "Winnowing copy detection",
            "status": (
                "Warning"
                if copy_report["match_count"] > 0
                else ("Not checked" if copy_report["compared_reference_files"] == 0 else "Pass")
            ),
            "explanation": (
                f"Found {copy_report['match_count']} matching code block(s) (max similarity {copy_report['max_similarity']})."
                if copy_report["match_count"] > 0
                else (
                    "No reference repos or other submissions available to compare."
                    if copy_report["compared_reference_files"] == 0
                    else f"Compared against {copy_report['compared_reference_files']} reference code file(s) — zero significant matches."
                )
            ),
            "links": [],
        },
    ]

    serious_flags = [
        c["check_name"]
        for c in checks
        if c["check_name"] == "Winnowing copy detection" and copy_report["max_similarity"] >= 0.5
    ]
    weak_flags = [
        c["check_name"]
        for c in checks
        if c["status"] == "Warning" and c["check_name"] not in serious_flags
    ]
    verdict = _compute_verdict(
        ownership_ok=False,
        tests_or_ci_ok=ci_ok or len(test_files) > 0,
        serious_flags=serious_flags,
        weak_or_conflict_flags=weak_flags,
        checked_count=sum(1 for c in checks if c["status"] != "Not checked"),
    )

    now = utc_now_iso()
    ev_id = f"ev-gh-{secrets.token_hex(5)}"
    ev_payload = {
        "repo_url": repo_url,
        "owner": owner,
        "repo": repo,
        "username": username,
        "readme_excerpt": readme_text[:3000],
        "file_paths": tree_paths[:80],
        "code_contents": code_contents,
        "test_files": test_files,
        "ci_passed": ci_ok,
        "copy_matches": copy_report["matches"],
        "verdict": verdict,
    }
    ev_hash = hashlib.sha256(json.dumps(ev_payload, sort_keys=True).encode("utf-8")).hexdigest()

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO evidence (id, user_id, source_type, title, payload_json, event_hash, prev_hash, is_simulated, created_at)
            VALUES (?, ?, 'github', ?, ?, ?, NULL, 0, ?)
            """,
            (ev_id, req.user_id, f"{owner}/{repo}", json.dumps(ev_payload), ev_hash, now),
        )
        for c in checks:
            conn.execute(
                """
                INSERT INTO checks (id, user_id, evidence_id, claim_text, check_name, status, explanation, links_json, created_at)
                VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?)
                """,
                (
                    f"chk-{secrets.token_hex(5)}",
                    req.user_id,
                    ev_id,
                    c["check_name"],
                    c["status"],
                    c["explanation"],
                    json.dumps(c["links"]),
                    now,
                ),
            )
        append_audit(
            conn,
            actor=req.user_id,
            action="github_analyzed",
            target_id=ev_id,
            details={"repo": f"{owner}/{repo}", "verdict": verdict, "copy_matches": copy_report["match_count"]},
        )

    return {
        "evidence_id": ev_id,
        "repo_url": repo_url,
        "default_branch": branch,
        "ownership_code": ownership_code,
        "verdict": verdict,
        "checks": checks,
        "copy_report": copy_report,
        "api_calls": api_calls,
        "rate_limit_remaining": rate_remaining,
    }


@router.post("/zip/analyze")
async def analyze_zip(
    user_id: str = Form(...),
    file: UploadFile = File(...),
):
    """Safely inspect an uploaded project ZIP without ever executing code."""
    with get_conn() as conn:
        _ensure_user(conn, user_id)
        if not _has_consent(conn, user_id, "zip"):
            raise HTTPException(
                status_code=403,
                detail="Project ZIP consent is required before uploading.",
            )

    raw = await file.read()
    try:
        report = inspect_project_zip(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    # Run Winnowing copy detection against other users' stored submissions
    with get_conn() as conn:
        ref_sets = _load_other_submissions_code(conn, user_id)

    copy_report = compare_file_sets(report["code_contents"], ref_sets)

    checks = [
        {
            "check_name": "Structure & dependencies",
            "status": "Pass" if report["file_count"] > 0 else "Warning",
            "explanation": f"{report['file_count']} non-ignored file(s), {len(report['dependencies'])} dependency entry/entries detected.",
        },
        {
            "check_name": "Placeholder code scan",
            "status": "Warning" if len(report["placeholder_hits"]) >= 3 else "Pass",
            "explanation": f"Found {len(report['placeholder_hits'])} TODO/FIXME/stub marker(s).",
        },
        {
            "check_name": "README vs actual code",
            "status": (
                "Not checked"
                if not report["has_readme"]
                else ("Warning" if report["readme_claims_missing"] else "Pass")
            ),
            "explanation": (
                "No README found in ZIP."
                if not report["has_readme"]
                else (
                    f"Missing evidence for README-mentioned terms: {', '.join(report['readme_claims_missing'])}."
                    if report["readme_claims_missing"]
                    else f"Verified README mentions: {', '.join(report['readme_claims_verified']) or 'none matched list'}."
                )
            ),
        },
        {
            "check_name": "Winnowing copy detection",
            "status": (
                "Warning"
                if copy_report["match_count"] > 0
                else ("Not checked" if copy_report["compared_reference_files"] == 0 else "Pass")
            ),
            "explanation": (
                f"Matched {copy_report['match_count']} block(s) against other submissions (max similarity {copy_report['max_similarity']})."
                if copy_report["match_count"] > 0
                else (
                    "No other submissions yet to compare against."
                    if copy_report["compared_reference_files"] == 0
                    else f"Compared against {copy_report['compared_reference_files']} submission file(s) — no matches."
                )
            ),
        },
    ]

    serious_flags = [
        "Copied blocks detected"
    ] if copy_report["max_similarity"] >= 0.5 else []
    weak_flags = [c["check_name"] for c in checks if c["status"] == "Warning" and not serious_flags]
    verdict = _compute_verdict(
        ownership_ok=False,
        tests_or_ci_ok=len(report["test_files"]) > 0,
        serious_flags=serious_flags,
        weak_or_conflict_flags=weak_flags,
        checked_count=sum(1 for c in checks if c["status"] != "Not checked"),
    )

    now = utc_now_iso()
    ev_id = f"ev-zip-{secrets.token_hex(5)}"
    digest = hashlib.sha256(raw).hexdigest()
    ev_payload = {
        "filename": Path(file.filename or "project.zip").name,
        "file_count": report["file_count"],
        "dependencies": report["dependencies"],
        "test_files": report["test_files"],
        "readme_claims_verified": report["readme_claims_verified"],
        "readme_claims_missing": report["readme_claims_missing"],
        "placeholder_hits": report["placeholder_hits"],
        "code_contents": report["code_contents"],
        "copy_matches": copy_report["matches"],
        "verdict": verdict,
    }

    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO uploads (id, user_id, kind, filename, size_bytes, sha256, storage_path, extracted_json, created_at)
            VALUES (?, ?, 'zip', ?, ?, ?, NULL, ?, ?)
            """,
            (f"up-{secrets.token_hex(5)}", user_id, ev_payload["filename"], len(raw), digest, json.dumps({"file_count": report["file_count"]}), now),
        )
        conn.execute(
            """
            INSERT INTO evidence (id, user_id, source_type, title, payload_json, event_hash, prev_hash, is_simulated, created_at)
            VALUES (?, ?, 'zip', ?, ?, ?, NULL, 0, ?)
            """,
            (ev_id, user_id, ev_payload["filename"], json.dumps(ev_payload), digest, now),
        )
        for c in checks:
            conn.execute(
                """
                INSERT INTO checks (id, user_id, evidence_id, claim_text, check_name, status, explanation, links_json, created_at)
                VALUES (?, ?, ?, NULL, ?, ?, ?, '[]', ?)
                """,
                (f"chk-{secrets.token_hex(5)}", user_id, ev_id, c["check_name"], c["status"], c["explanation"], now),
            )
        append_audit(
            conn,
            actor=user_id,
            action="zip_analyzed",
            target_id=ev_id,
            details={"filename": ev_payload["filename"], "verdict": verdict, "copy_matches": copy_report["match_count"]},
        )

    return {
        "evidence_id": ev_id,
        "filename": ev_payload["filename"],
        "sha256": digest,
        "verdict": verdict,
        "summary": {
            "file_count": report["file_count"],
            "extensions": report["extensions"],
            "dependencies": report["dependencies"],
            "test_files": report["test_files"],
            "placeholder_hits": report["placeholder_hits"],
            "readme_claims_verified": report["readme_claims_verified"],
            "readme_claims_missing": report["readme_claims_missing"],
        },
        "checks": checks,
        "copy_report": copy_report,
    }


@router.post("/claims/evaluate")
def evaluate_claims(req: EvaluateClaimsRequest):
    """Evaluate extracted resume skills against real stored evidence rows."""
    with get_conn() as conn:
        resume = conn.execute(
            "SELECT extracted_json FROM uploads WHERE user_id = ? AND kind = 'resume' ORDER BY created_at DESC LIMIT 1",
            (req.user_id,),
        ).fetchone()
        ev_rows = conn.execute(
            "SELECT id, source_type, title, payload_json FROM evidence WHERE user_id = ?",
            (req.user_id,),
        ).fetchall()

    if not resume or not resume["extracted_json"]:
        return {
            "user_id": req.user_id,
            "claims": [],
            "note": "Upload a resume first to evaluate skill claims against evidence.",
        }

    extracted = json.loads(resume["extracted_json"])
    skills: list[str] = extracted.get("skills", [])

    ev_corpus: list[dict[str, Any]] = []
    for r in ev_rows:
        payload = json.loads(r["payload_json"])
        files_blob = " ".join(
            list(payload.get("file_paths", []))
            + list(payload.get("code_contents", {}).keys())
        ).lower()
        extra_tokens = []
        if ".py" in files_blob:
            extra_tokens.append("python")
        if ".ts" in files_blob or ".tsx" in files_blob:
            extra_tokens.append("typescript")
        if ".js" in files_blob or ".jsx" in files_blob:
            extra_tokens.append("javascript")
        blob = (
            " ".join(payload.get("dependencies", []))
            + " "
            + files_blob
            + " "
            + " ".join(extra_tokens)
            + " "
            + " ".join(payload.get("code_contents", {}).values())[:60000]
            + " "
            + payload.get("readme_excerpt", "")
        ).lower()
        ev_corpus.append(
            {
                "id": r["id"],
                "source_type": r["source_type"],
                "title": r["title"],
                "blob": blob,
                "tests_ok": bool(payload.get("test_files") or payload.get("ci_passed")),
                "copy_matches": len(payload.get("copy_matches", [])),
                "readme_missing": [x.lower() for x in payload.get("readme_claims_missing", [])],
            }
        )

    evaluated: list[dict[str, Any]] = []
    for skill in skills:
        sk_low = skill.lower()
        matched = [e for e in ev_corpus if sk_low in e["blob"]]
        contradicted = any(sk_low in e["readme_missing"] for e in ev_corpus)

        if contradicted:
            status = "Contradicted"
            explanation = "Mentioned in README or resume, but missing from inspected project files/dependencies."
        elif not matched:
            status = "No evidence"
            explanation = "No matching evidence found in uploaded repos/ZIPs. No evidence does not mean false."
        elif any(e["copy_matches"] > 0 for e in matched):
            status = "Partly supported"
            explanation = "Skill appears in evidence, but copied blocks need human review."
        elif any(e["tests_ok"] for e in matched):
            status = "Supported"
            explanation = f"Found in {matched[0]['title']} alongside tests or passing CI."
        else:
            status = "Partly supported"
            explanation = f"Found in {matched[0]['title']}, but no runnable tests or CI confirmed it yet."

        evaluated.append(
            {
                "claim": skill,
                "status": status,
                "explanation": explanation,
                "evidence_links": [
                    {"id": e["id"], "source": e["source_type"], "title": e["title"]}
                    for e in matched[:3]
                ],
            }
        )

    return {"user_id": req.user_id, "claims": evaluated}
