"""Safe Project ZIP inspector.

Strict protections:
- NEVER executes uploaded code on the server
- Rejects zip-slip path traversal (.., leading /, drive letters)
- Rejects symlinks
- Caps compressed size (10 MB), uncompressed total (30 MB), single file (2 MB), and file count (500)
"""

from __future__ import annotations

import io
import json
import re
import stat
import zipfile
from pathlib import PurePosixPath
from typing import Any

from winnowing import is_code_file, is_ignored_path

MAX_ZIP_BYTES = 10 * 1024 * 1024
MAX_TOTAL_UNCOMPRESSED = 30 * 1024 * 1024
MAX_SINGLE_FILE = 2 * 1024 * 1024
MAX_FILE_COUNT = 500

PLACEHOLDER_RE = re.compile(
    r"\b(TODO|FIXME|NotImplementedError|lorem ipsum|placeholder|coming soon)\b|pass\s*#",
    re.IGNORECASE,
)

TECH_KEYWORDS = [
    "python",
    "fastapi",
    "django",
    "flask",
    "react",
    "typescript",
    "javascript",
    "node",
    "express",
    "sqlite",
    "postgresql",
    "mongodb",
    "docker",
    "tailwind",
    "pytest",
    "jest",
    "vitest",
    "pytorch",
    "tensorflow",
]


def _is_unsafe_path(name: str) -> bool:
    if not name or name.startswith("/") or name.startswith("\\"):
        return True
    if ":" in name.split("/")[0]:  # Windows drive prefix like C:\
        return True
    norm = name.replace("\\", "/")
    parts = PurePosixPath(norm).parts
    if ".." in parts:
        return True
    return False


def _is_symlink(info: zipfile.ZipInfo) -> bool:
    mode = (info.external_attr >> 16) & 0o170000
    return mode == stat.S_IFLNK


def inspect_project_zip(raw_bytes: bytes) -> dict[str, Any]:
    if len(raw_bytes) == 0:
        raise ValueError("Uploaded ZIP is empty.")
    if len(raw_bytes) > MAX_ZIP_BYTES:
        raise ValueError("ZIP file exceeds the 10 MB compressed limit.")

    try:
        zf = zipfile.ZipFile(io.BytesIO(raw_bytes))
    except zipfile.BadZipFile as exc:
        raise ValueError("File is not a valid ZIP archive.") from exc

    with zf:
        infos = zf.infolist()
        if len(infos) > MAX_FILE_COUNT:
            raise ValueError(f"ZIP contains {len(infos)} entries (limit is {MAX_FILE_COUNT}).")

        total_uncompressed = 0
        unsafe_paths: list[str] = []
        symlink_paths: list[str] = []
        files_tree: list[str] = []
        dependencies: list[str] = []
        readme_text = ""
        code_contents: dict[str, str] = {}
        placeholder_hits: list[dict[str, Any]] = []
        test_files: list[str] = []
        ext_counts: dict[str, int] = {}

        for info in infos:
            if info.is_dir():
                continue
            name = info.filename.replace("\\", "/")

            if _is_unsafe_path(name):
                unsafe_paths.append(name)
                continue
            if _is_symlink(info):
                symlink_paths.append(name)
                continue
            if info.file_size > MAX_SINGLE_FILE:
                raise ValueError(f"File '{name}' exceeds single-file 2 MB limit.")

            total_uncompressed += info.file_size
            if total_uncompressed > MAX_TOTAL_UNCOMPRESSED:
                raise ValueError("ZIP uncompressed content exceeds 30 MB safety limit (possible zip bomb).")

            if is_ignored_path(name):
                continue

            files_tree.append(name)
            suffix = PurePosixPath(name).suffix.lower() or "(no ext)"
            ext_counts[suffix] = ext_counts.get(suffix, 0) + 1

            if re.search(
                r"(^|/)(test|tests|__tests__)/|\.(test|spec)\.(js|ts|jsx|tsx|py)$|(^|/)test(_.*)?\.(js|ts|py)$",
                name,
                re.IGNORECASE,
            ):
                test_files.append(name)

            # Read small text files safely as data
            low_name = PurePosixPath(name).name.lower()
            should_read = (
                is_code_file(name)
                or low_name in {"readme.md", "readme.txt", "package.json", "requirements.txt", "pyproject.toml"}
            )
            if should_read and info.file_size <= 250_000:
                try:
                    text = zf.read(info).decode("utf-8", errors="ignore")
                except Exception:
                    continue

                if low_name.startswith("readme"):
                    readme_text = text[:15000]
                elif low_name == "package.json":
                    try:
                        pkg = json.loads(text)
                        for sec in ("dependencies", "devDependencies"):
                            if isinstance(pkg.get(sec), dict):
                                dependencies.extend(list(pkg[sec].keys())[:40])
                    except Exception:
                        pass
                elif low_name == "requirements.txt":
                    for ln in text.splitlines():
                        clean = ln.strip().split("==")[0].split(">=")[0].split("#")[0].strip()
                        if clean:
                            dependencies.append(clean)
                elif low_name == "pyproject.toml":
                    for m in re.finditer(r'"([A-Za-z0-9_.-]+)(?:[>=<~!][^"]*)?"', text):
                        dependencies.append(m.group(1))

                if is_code_file(name):
                    if len(code_contents) < 60:
                        code_contents[name] = text
                    for idx, ln in enumerate(text.splitlines(), start=1):
                        if PLACEHOLDER_RE.search(ln):
                            placeholder_hits.append(
                                {"file": name, "line": idx, "snippet": ln.strip()[:120]}
                            )
                            if len(placeholder_hits) >= 15:
                                break

        if unsafe_paths:
            raise ValueError(
                f"Rejected unsafe ZIP paths (zip-slip protection): {', '.join(unsafe_paths[:3])}"
            )
        if symlink_paths:
            raise ValueError(
                f"Rejected symbolic links inside ZIP: {', '.join(symlink_paths[:3])}"
            )

        # Check README claims vs actual code, extensions, and dependencies
        ext_aliases: dict[str, list[str]] = {
            "python": [".py"],
            "javascript": [".js", ".mjs", ".cjs", ".jsx"],
            "typescript": [".ts", ".tsx"],
            "node": ["package.json"],
            "docker": ["dockerfile", "docker-compose"],
            "pytest": ["pytest", "test_"],
            "react": [".jsx", ".tsx", "react"],
            "sqlite": ["sqlite", ".db"],
        }
        tree_lower = " ".join(files_tree).lower()
        deps_and_code = (
            " ".join(dependencies).lower()
            + " "
            + tree_lower
            + " "
            + " ".join(code_contents.values())[:50000].lower()
        )
        readme_low = readme_text.lower()
        readme_claims_verified: list[str] = []
        readme_claims_missing: list[str] = []
        for kw in TECH_KEYWORDS:
            if re.search(r"\b" + re.escape(kw) + r"\b", readme_low):
                aliases = ext_aliases.get(kw, [])
                if kw in deps_and_code or any(a in tree_lower for a in aliases):
                    readme_claims_verified.append(kw)
                else:
                    readme_claims_missing.append(kw)

        return {
            "file_count": len(files_tree),
            "total_uncompressed_bytes": total_uncompressed,
            "extensions": ext_counts,
            "dependencies": sorted(set(dependencies))[:40],
            "test_files": test_files[:20],
            "has_readme": bool(readme_text.strip()),
            "readme_claims_verified": readme_claims_verified,
            "readme_claims_missing": readme_claims_missing,
            "placeholder_hits": placeholder_hits,
            "code_contents": code_contents,
            "sample_tree": files_tree[:40],
        }
