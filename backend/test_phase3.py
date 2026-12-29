"""Phase 3 end-to-end verification tests:
- Consent gating (403 without zip/github consent)
- Zip-slip traversal protection (400 rejected!)
- Safe Project ZIP inspection (deps, placeholders, README vs code)
- Cross-submission Winnowing copy detection with side-by-side matching lines
- Server-side GitHub analysis on real public repo (sindresorhus/is-plain-obj)
- Resume claim cross-evaluation (Supported / Partly supported / No evidence / Contradicted)
"""

from __future__ import annotations

import io
import zipfile

import httpx
from docx import Document

BASE = "http://127.0.0.1:8000"
USER_A = "usr-p3-alice"
USER_B = "usr-p3-bob"

SHARED_PY = """
def calculate_invoice_total(items, tax_rate=0.18):
    subtotal = 0.0
    for item in items:
        price = float(item["price"])
        qty = int(item["quantity"])
        if qty < 0 or price < 0:
            raise ValueError("negative value not allowed")
        subtotal += price * qty
    tax = round(subtotal * tax_rate, 2)
    discount = 0.0
    if subtotal > 1000:
        discount = round(subtotal * 0.05, 2)
    total = round(subtotal + tax - discount, 2)
    return {"subtotal": subtotal, "tax": tax, "discount": discount, "total": total}
""".strip()


def make_zip(files: dict[str, str]) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, content in files.items():
            zf.writestr(name, content)
    return buf.getvalue()


def make_resume_docx() -> bytes:
    doc = Document()
    doc.add_paragraph("Alice Dev")
    doc.add_paragraph("Skills")
    doc.add_paragraph("Python, FastAPI, Docker, PyTest, Rust")
    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()


def main() -> None:
    client = httpx.Client(base_url=BASE, timeout=30)

    # Clean up prior test state
    for u in (USER_A, USER_B):
        for s in ("zip", "github", "resume"):
            client.delete(f"/api/consents/{u}/{s}")

    # 1. ZIP upload blocked without consent
    safe_zip = make_zip(
        {
            "app.py": SHARED_PY,
            "test_app.py": "from app import calculate_invoice_total\ndef test_ok():\n    assert calculate_invoice_total([{'price':10,'quantity':2}])['total'] == 23.6\n",
            "requirements.txt": "fastapi==0.115.0\npytest==8.0.0\n",
            "README.md": "Invoice service built with Python, FastAPI, and Docker for deployment. TODO: add docs.",
        }
    )
    r_block = client.post(
        "/api/zip/analyze",
        data={"user_id": USER_A},
        files={"file": ("alice.zip", safe_zip, "application/zip")},
    )
    assert r_block.status_code == 403
    print("1. ZIP blocked without consent (HTTP 403) [PASS]")

    # Grant consents for Alice & Bob
    for u in (USER_A, USER_B):
        client.post("/api/consents", json={"user_id": u, "source": "zip", "granted": True})
    client.post("/api/consents", json={"user_id": USER_A, "source": "github", "granted": True})
    client.post("/api/consents", json={"user_id": USER_A, "source": "resume", "granted": True})

    # 2. Malicious zip-slip archive MUST be rejected!
    evil_zip = make_zip({"../../evil.txt": "pwned", "ok.py": "print(1)"})
    r_evil = client.post(
        "/api/zip/analyze",
        data={"user_id": USER_A},
        files={"file": ("evil.zip", evil_zip, "application/zip")},
    )
    assert r_evil.status_code == 400 and "zip-slip" in r_evil.json()["detail"].lower()
    print(f"2. Malicious zip-slip rejected: {r_evil.json()['detail']} [PASS]")

    # 3. Safe ZIP inspection for Alice
    r_alice = client.post(
        "/api/zip/analyze",
        data={"user_id": USER_A},
        files={"file": ("alice.zip", safe_zip, "application/zip")},
    )
    assert r_alice.status_code == 200, r_alice.text
    a_data = r_alice.json()
    assert "fastapi" in a_data["summary"]["dependencies"]
    assert "docker" in a_data["summary"]["readme_claims_missing"]  # README mentions Docker, no Dockerfile!
    print(f"3. Alice ZIP analyzed: {a_data['summary']['file_count']} files, README missing={a_data['summary']['readme_claims_missing']}, verdict={a_data['verdict']} [PASS]")

    # 4. Bob uploads a ZIP copying Alice's Python function -> Winnowing MUST detect it with side-by-side lines!
    bob_zip = make_zip(
        {
            "billing.py": SHARED_PY.replace("calculate_invoice_total", "compute_bill_total"),
            "README.md": "Billing helper built with Python.",
        }
    )
    r_bob = client.post(
        "/api/zip/analyze",
        data={"user_id": USER_B},
        files={"file": ("bob.zip", bob_zip, "application/zip")},
    )
    assert r_bob.status_code == 200, r_bob.text
    b_data = r_bob.json()
    assert b_data["copy_report"]["match_count"] >= 1, f"Expected Winnowing match, got {b_data['copy_report']}"
    m0 = b_data["copy_report"]["matches"][0]
    assert m0["target_snippet"] and m0["reference_snippet"]
    print(f"4. Winnowing detected copy in Bob's ZIP: sim={m0['similarity']}, shared={m0['shared_fingerprints']}, verdict={b_data['verdict']} [PASS]")

    # 5. Server-side GitHub analysis on real public repo
    r_gh = client.post(
        "/api/github/analyze",
        json={
            "user_id": USER_A,
            "repo_url": "https://github.com/sindresorhus/is-plain-obj",
            "username": "sindresorhus",
        },
    )
    assert r_gh.status_code == 200, r_gh.text
    gh = r_gh.json()
    print(f"5. Server GitHub analysis (is-plain-obj): {gh['verdict']}, api_calls={gh['api_calls']}, checks={len(gh['checks'])} [PASS]")

    # 6. Upload resume & evaluate claims against real evidence
    r_res = client.post(
        "/api/resumes/upload",
        data={"user_id": USER_A},
        files={"file": ("alice.docx", make_resume_docx(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert r_res.status_code == 200
    import time
    for _ in range(25):
        j = client.get(f"/api/jobs/{r_res.json()['job_id']}").json()
        if j["status"] == "completed":
            break
        time.sleep(0.15)
    r_ev = client.post("/api/claims/evaluate", json={"user_id": USER_A}).json()
    statuses = {c["claim"]: c["status"] for c in r_ev["claims"]}
    print("6. Resume claim evaluation:", statuses)
    assert statuses["Python"] == "Supported"
    assert statuses["FastAPI"] == "Supported"
    assert statuses["Docker"] == "Contradicted"
    assert statuses["Rust"] == "No evidence"

    print("\nALL PHASE 3 TESTS PASSED!")


if __name__ == "__main__":
    main()
