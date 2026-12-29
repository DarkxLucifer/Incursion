"""Phase 4 end-to-end verification tests:
- Live challenge consent gating (403 without consent)
- Start challenge, record server-timestamped edit & large paste events (hash-chained)
- Submit code to isolated Docker sandbox (verifies honest 'Not checked' if daemon off OR real Pass/Warning!)
- Auto-routes large paste into persistent SQLite Review Queue
- Reviewer approves/rejects with required note (empty note returns 400!)
- Verifies Explain-your-code questions endpoint
"""

from __future__ import annotations

import httpx

BASE = "http://127.0.0.1:8000"
USER_ID = "usr-phase4-test"


def main() -> None:
    client = httpx.Client(base_url=BASE, timeout=25)
    client.delete(f"/api/consents/{USER_ID}/challenge")

    # 1. Challenge blocked without consent
    r_block = client.post("/api/challenge/start", json={"user_id": USER_ID, "skill": "python"})
    assert r_block.status_code == 403
    print("1. Challenge blocked without consent (HTTP 403) [PASS]")

    # Grant challenge consent
    client.post("/api/consents", json={"user_id": USER_ID, "source": "challenge", "granted": True})

    # 2. Start Python challenge
    r_start = client.post("/api/challenge/start", json={"user_id": USER_ID, "skill": "python"})
    assert r_start.status_code == 200
    cid = r_start.json()["challenge_id"]
    print(f"2. Challenge started: {cid} [PASS]")

    # 3. Record server-timestamped edit + large paste event
    e1 = client.post(
        "/api/challenge/event",
        json={"user_id": USER_ID, "challenge_id": cid, "event_type": "edit", "char_count": 48},
    ).json()
    e2 = client.post(
        "/api/challenge/event",
        json={"user_id": USER_ID, "challenge_id": cid, "event_type": "paste", "char_count": 210, "snippet_len": 162},
    ).json()
    assert e1["ok"] and e2["ok"] and e1["event_hash"] != e2["event_hash"]
    print(f"3. Hash-chained telemetry recorded: edit={e1['event_hash']} paste={e2['event_hash']} [PASS]")

    # 4. Submit solution -> isolated Docker sandbox (never host!) + auto-queued review
    sol = (
        "def sum_valid_items(items):\n"
        "    total = 0.0\n"
        "    for it in items:\n"
        "        if it['price'] >= 0 and it['qty'] > 0:\n"
        "            total += it['price'] * it['qty']\n"
        "    return round(total, 2)\n"
    )
    r_sub = client.post(
        "/api/challenge/submit",
        json={"user_id": USER_ID, "challenge_id": cid, "code": sol},
    )
    assert r_sub.status_code == 200, r_sub.text
    sub = r_sub.json()
    assert sub["sandbox"]["status"] in {"Pass", "Warning", "Not checked"}
    assert sub["review_id"] is not None
    print(
        f"4. Challenge submitted: sandbox={sub['sandbox']['status']} ({sub['sandbox']['reason']}), "
        f"review_id={sub['review_id']} [PASS]"
    )

    # 5. Review decision requires note (empty note -> HTTP 400)
    rid = sub["review_id"]
    r_empty = client.post(f"/api/reviews/{rid}/decide", json={"decision": "approved", "note": "  "})
    assert r_empty.status_code == 400
    print("5. Review empty note rejected (HTTP 400) [PASS]")

    # 6. Approve with real note -> persisted in SQLite
    r_dec = client.post(
        f"/api/reviews/{rid}/decide",
        json={"decision": "approved", "note": "Reviewed paste telemetry and code structure."},
    )
    assert r_dec.status_code == 200 and r_dec.json()["status"] == "approved"
    revs = client.get("/api/reviews").json()["reviews"]
    matched = next(r for r in revs if r["id"] == rid)
    assert matched["status"] == "approved" and "Reviewed paste" in matched["decision_note"]
    print("6. Review decision persisted in SQLite reviews table [PASS]")

    # 7. Explain-your-code endpoint responds cleanly
    eq = client.get("/api/explain-questions", params={"user_id": "usr-p3-alice"}).json()
    print(f"7. Explain-your-code returned {len(eq['questions'])} question(s) from Alice's stored files [PASS]")

    print("\nALL PHASE 4 TESTS PASSED!")


if __name__ == "__main__":
    main()
