"""Phase 1 end-to-end verification tests against the real FastAPI + SQLite + PyNaCl server."""

from __future__ import annotations

import copy
import httpx

BASE = "http://127.0.0.1:8000"


def main() -> None:
    client = httpx.Client(base_url=BASE, timeout=10)

    # 1. Health & public key
    h = client.get("/api/health").json()
    print("1. Health:", h)
    assert h["ok"] is True

    pk = client.get("/api/public-key").json()
    print("2. Public Key ID:", pk["signer_key_id"])

    # 2. Sign a real test card stored in SQLite (with hidden PII commitments)
    create_res = client.post(
        "/api/cards",
        json={
            "user_handle": "phase1-test",
            "name": "Priya Nair",
            "college": "Govt. Engineering College",
            "email": "priya@example.test",
            "phone": "+91-90000-00000",
            "skills": ["Python APIs", "FastAPI", "SQLite"],
            "evidence": [
                {
                    "title": "PyNaCl Ed25519 signing test",
                    "status": "Pass",
                    "source": "Phase 1 verification suite",
                    "note": "Signed server-side and stored in SQLite",
                }
            ],
            "verdict": "Strong evidence",
            "summary_en": "Phase 1 test record signed server-side with PyNaCl Ed25519.",
            "summary_hi": "फेज़ 1 परीक्षण रिकॉर्ड सर्वर पर PyNaCl Ed25519 द्वारा हस्ताक्षरित है।",
            "is_simulated": True,
        },
    )
    assert create_res.status_code == 200, create_res.text
    created = create_res.json()
    card_id = created["card_id"]
    print("3. Created & signed card:", card_id, "digest:", created["payload_sha256"][:16] + "...")

    # Ensure raw PII is NOT in the signed public payload!
    payload_str = str(created["payload"])
    assert "Priya Nair" not in payload_str
    assert "priya@example.test" not in payload_str
    print("4. Privacy check: raw PII absent from signed public payload [PASS]")

    # 3. Verify genuine card by ID (no share token -> ALL PII hidden)
    v_ok = client.post("/api/verify-card", json={"card_id": card_id}).json()
    assert v_ok["valid"] is True and v_ok["status"] == "Genuine"
    assert v_ok["shared_fields"] == {}
    assert set(v_ok["hidden_fields"]) == {"name", "college", "email", "phone"}
    print(f"5. Verify genuine by ID: {v_ok['status']} ({v_ok['elapsed_ms']}ms), shared={v_ok['shared_fields']}")

    # 4. Create single-employer share link revealing ONLY 'name'
    share = client.post(
        "/api/share-links",
        json={"card_id": card_id, "employer_name": "Acme Labs", "disclosed_fields": ["name"]},
    ).json()
    v_scoped = client.post(
        "/api/verify-card",
        json={"qr_input": f"http://localhost:5175{share['verify_url']}"},
    ).json()
    assert v_scoped["valid"] is True
    assert v_scoped["employer_name"] == "Acme Labs"
    assert v_scoped["shared_fields"]["name"]["value"] == "Priya Nair"
    assert v_scoped["shared_fields"]["name"]["commitment_match"] is True
    assert "college" not in v_scoped["shared_fields"]
    assert "email" in v_scoped["hidden_fields"]
    print("6. Verify scoped QR link (Acme Labs): ONLY name revealed, college/email/phone hidden [PASS]")

    # 5. Export JSON bundle and verify valid upload
    exported = client.get(f"/api/cards/{card_id}/export").json()
    v_upload_ok = client.post("/api/verify-card", json={"card_bundle": exported}).json()
    assert v_upload_ok["valid"] is True and v_upload_ok["status"] == "Genuine"
    print(f"7. Verify uploaded genuine JSON: {v_upload_ok['status']} ({v_upload_ok['elapsed_ms']}ms)")

    # 6. Tamper 1 skill entry in uploaded JSON -> MUST FAIL!
    tampered = copy.deepcopy(exported)
    tampered["payload"]["skills"].append("Senior Architect (unsigned)")
    v_tampered = client.post("/api/verify-card", json={"card_bundle": tampered}).json()
    assert v_tampered["valid"] is False and v_tampered["status"] == "Changed"
    print(f"8. Verify tampered JSON upload: {v_tampered['status']} ({v_tampered['error']})")

    # 7. Check audit log recorded events
    audit = client.get("/api/audit-log?limit=10").json()
    print(f"9. Audit log entries recorded: {len(audit['entries'])} (latest: {audit['entries'][0]['action']})")
    assert len(audit["entries"]) >= 4

    print("\nALL PHASE 1 TESTS PASSED!")


if __name__ == "__main__":
    main()
