"""Phase 5 end-to-end verification tests:
- Rings blocked without Allow consent (HTTP 403)
- Allow grants consent -> runs Genuine, Padded, Scripted, Borderline through REAL backend pipeline
- Confirms private .env / Personal paths are filtered out
- Confirms Scripted (broken chain + 91% sim) -> Suspicious & queued for review
- Confirms Borderline (paste + edits) -> Needs review & queued for review
- Confirms issued card verifies as Genuine via /api/verify-card (PyNaCl Ed25519!)
"""

from __future__ import annotations

import httpx

BASE = "http://127.0.0.1:8000"
USER_ID = "usr-phase5-test"


def main() -> None:
    client = httpx.Client(base_url=BASE, timeout=15)
    client.delete(f"/api/consents/{USER_ID}/rings")

    # 1. Permission spec
    spec = client.get("/api/rings/permission-spec").json()
    assert spec["is_simulated"] is True and len(spec["personas"]) == 4
    print(f"1. Permission spec loaded ({spec['app_name']} -> {spec['source_app']}) [PASS]")

    # 2. Blocked before Allow
    r_block = client.post("/api/rings/run", json={"user_id": USER_ID, "persona": "genuine"})
    assert r_block.status_code == 403
    print("2. Rings run blocked before Allow consent (HTTP 403) [PASS]")

    # 3. Grant Rings consent
    client.post("/api/consents", json={"user_id": USER_ID, "source": "rings", "granted": True})

    # 4. Run all 4 personas through SAME backend pipeline
    expected = {
        "genuine": "Strong evidence",
        "padded": "Needs review",
        "scripted": "Suspicious",
        "borderline": "Needs review",
    }
    for persona, exp_verdict in expected.items():
        r = client.post("/api/rings/run", json={"user_id": USER_ID, "persona": persona})
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["is_simulated"] is True
        assert d["verdict"] == exp_verdict, f"{persona}: got {d['verdict']}, expected {exp_verdict}"
        if persona == "genuine":
            assert len(d["filtered_out"]) == 1  # .env filtered!
        if persona in {"scripted", "borderline"}:
            assert d["review_id"] is not None
        # Verify the newly signed card with PyNaCl!
        vc = client.post("/api/verify-card", json={"card_id": d["card_id"]}).json()
        assert vc["valid"] is True and vc["is_simulated"] is True
        print(
            f"   - {persona}: verdict={d['verdict']}, filtered={len(d['filtered_out'])}, "
            f"review={d['review_id']}, signed_card={d['card_id']} [VERIFIED]"
        )

    print("\nALL PHASE 5 TESTS PASSED!")


if __name__ == "__main__":
    main()
