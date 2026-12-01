"""Challenge-Fortschritt läuft parallel (Dean 2026-12-01): was man einträgt, zählt für Karte UND Challenge."""
from conftest import befriend


def test_eintrag_zaehlt_fuer_karte_und_challenge(client, make_user, db):
    a = make_user("Anna", handle="ANNA1")
    b = make_user("Ben", handle="BENN1")
    befriend(db, a, b)
    befriend(db, b, a)
    cid = client.post("/api/challenges", json={"to_user_ids": [b["user_id"]], "kind": "duel", "from_key": "ex2"},
                      headers=a["headers"]).json()["id"]
    assert client.post(f"/api/challenges/{cid}/accept", json={"to_key": "ex2"}, headers=b["headers"]).status_code == 200
    # Ben trägt heute 40 Liegestütze ein (wie das Formular: Tageswerte)
    r = client.put("/api/progress/me", json={"week_number": 1, "days": {"0": {"ex2": 40}}}, headers=b["headers"])
    assert r.status_code == 200, r.text
    board = client.get("/api/board", headers=b["headers"]).json()
    ben = next(u for u in board["users"] if u["user_id"] == b["user_id"])
    assert ben["values"]["ex2"] == 40          # Karte
    ch = next(c for c in client.get("/api/challenges", headers=b["headers"]).json()["challenges"] if c["id"] == cid)
    mine = next(p for p in ch["participants"] if p["user_id"] == b["user_id"])
    assert mine["value"] == 40                 # Challenge
