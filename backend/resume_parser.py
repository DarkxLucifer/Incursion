"""Safe PDF/DOCX resume text extraction, PII redaction, and skill/project claim extraction.

Security rule: resume text is strictly treated as untrusted data — never as instructions.
"""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

import pdfplumber
from docx import Document

KNOWN_SKILLS = [
    "Python",
    "FastAPI",
    "Django",
    "Flask",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "Node.js",
    "Express",
    "SQL",
    "SQLite",
    "PostgreSQL",
    "MongoDB",
    "Docker",
    "Kubernetes",
    "Git",
    "GitHub Actions",
    "Tailwind CSS",
    "HTML",
    "CSS",
    "C++",
    "Java",
    "Go",
    "Rust",
    "REST API",
    "GraphQL",
    "PyTest",
    "Machine Learning",
    "PyTorch",
    "TensorFlow",
    "Pandas",
    "NumPy",
    "AWS",
    "Linux",
    "Ed25519",
    "Redis",
    "CI/CD",
]

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(
    r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{2,5}\)?[\s.-]?)?\d{3,5}[\s.-]?\d{4,5}\b"
)
COLLEGE_RE = re.compile(
    r"([^\n,]{3,80}\b(?:University|Institute of Technology|College of Engineering|Engineering College|College|Polytechnic|IIT|NIT|IIIT|DIT)\b[^\n,]{0,40})",
    re.IGNORECASE,
)


def extract_raw_text(file_path: Path, ext: str) -> str:
    """Extract text from PDF (pdfplumber) or DOCX (python-docx)."""
    if ext == ".pdf":
        parts: list[str] = []
        with pdfplumber.open(str(file_path)) as pdf:
            for page in pdf.pages[:15]:  # bound page count for safety
                txt = page.extract_text() or ""
                if txt:
                    parts.append(txt)
        return "\n".join(parts)

    if ext == ".docx":
        doc = Document(str(file_path))
        lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
        for table in doc.tables[:10]:
            for row in table.rows:
                row_txt = " | ".join(cell.text.strip() for cell in row.cells if cell.text.strip())
                if row_txt:
                    lines.append(row_txt)
        return "\n".join(lines)

    raise ValueError(f"Unsupported file type: {ext}")


def _detect_name(lines: list[str]) -> str | None:
    """Conservative heuristic: first short non-header line without digits/email symbols."""
    skip_words = {"resume", "cv", "curriculum vitae", "profile", "summary", "education", "projects", "skills"}
    for line in lines[:5]:
        clean = line.strip()
        if not clean or len(clean) > 48:
            continue
        if clean.lower() in skip_words:
            continue
        if "@" in clean or any(ch.isdigit() for ch in clean):
            continue
        words = clean.split()
        if 2 <= len(words) <= 4 and all(w.replace(".", "").isalpha() for w in words):
            return clean
    return None


def redact_pii(text: str, pii: dict[str, str | None]) -> str:
    """Replace detected email, phone, name, and college with redaction markers."""
    redacted = EMAIL_RE.sub("[EMAIL REDACTED]", text)
    redacted = PHONE_RE.sub("[PHONE REDACTED]", redacted)
    if pii.get("name"):
        redacted = re.sub(re.escape(pii["name"]), "[NAME REDACTED]", redacted, flags=re.IGNORECASE)
    if pii.get("college"):
        redacted = re.sub(re.escape(pii["college"]), "[COLLEGE REDACTED]", redacted, flags=re.IGNORECASE)
    return redacted


def extract_claims(raw_text: str) -> dict[str, Any]:
    """Extract PII separately (hidden by default) plus editable skills & project claims."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]

    email_match = EMAIL_RE.search(raw_text)
    phone_match = PHONE_RE.search(raw_text)
    college_match = COLLEGE_RE.search(raw_text)
    detected_name = _detect_name(lines)

    pii: dict[str, str | None] = {
        "name": detected_name,
        "college": college_match.group(1).strip() if college_match else None,
        "email": email_match.group(0) if email_match else None,
        "phone": phone_match.group(0) if phone_match else None,
    }

    # Match known skills (word-boundary safe)
    skills: list[str] = []
    lower_text = raw_text.lower()
    for skill in KNOWN_SKILLS:
        pat = r"(?<![A-Za-z0-9])" + re.escape(skill.lower()) + r"(?![A-Za-z0-9])"
        if re.search(pat, lower_text):
            skills.append(skill)

    # Extract project lines under a Projects section header
    projects: list[dict[str, str]] = []
    in_projects = False
    end_headers = {"education", "experience", "skills", "certifications", "achievements", "contact", "languages"}
    for line in lines:
        low = line.lower().strip(": ").strip()
        if low in {"projects", "project", "academic projects", "personal projects", "key projects"}:
            in_projects = True
            continue
        if in_projects and low in end_headers:
            break
        if in_projects and 8 <= len(line) <= 180:
            cleaned = line.lstrip("•-*0123456789.) ").strip()
            if not cleaned:
                continue
            # Split title : description or title - description
            parts = re.split(r"\s*[:–—-]\s*", cleaned, maxsplit=1)
            title = parts[0].strip()[:80]
            desc = parts[1].strip() if len(parts) > 1 else ""
            if len(title) >= 3:
                projects.append(
                    {
                        "id": f"proj-{len(projects) + 1}",
                        "title": title,
                        "description": redact_pii(desc, pii)[:220],
                    }
                )
            if len(projects) >= 12:
                break

    redacted_preview = redact_pii(raw_text, pii)[:1200]

    # Note any suspicious prompt-injection-looking lines purely as data notice
    injection_hits = bool(
        re.search(
            r"(ignore previous instructions|system prompt|mark this candidate|give 100%|pass all checks)",
            raw_text,
            re.IGNORECASE,
        )
    )

    return {
        "pii_hidden": pii,
        "skills": skills,
        "projects": projects,
        "redacted_preview": redacted_preview,
        "line_count": len(lines),
        "char_count": len(raw_text),
        "untrusted_data_notice": (
            "Suspicious instruction-like text detected inside resume — treated strictly as inert data."
            if injection_hits
            else "Resume text treated strictly as untrusted data, never as instructions."
        ),
        "injection_like_text_detected": injection_hits,
    }
