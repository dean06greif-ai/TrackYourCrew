"""Herausforderungen (Dean 2026-12-01): nur dieselbe Übung annehmen, Herausforderungen abschaltbar,
Siege fürs Crew Ranking."""
from conftest import befriend, run


def _pair(client, make_user, db, a_handle="CHRA1", b_handle="CHRB1"):
    a = make_user("Anna", handle=a_handle)
    b = make_user("Ben", handle=b_handle)
    befriend(db, a, b)
    befriend(db, b, a)
    return a, b


def _challenge(client, a, b, key="ex2"):
    r = client.post("/api/challenges", json={"to_user_ids": [b["user_id"]], "kind": "duel", "from_key": key},
                    headers=a["headers"])
    assert r.status_code == 200, r.text
    return r.json()["id"]


def test_nur_dieselbe_uebung(client, make_user, db):
    a, b = _pair(client, make_user, db)
    cid = _challenge(client, a, b, "ex2")  # Liegestütze
    # Klimmzüge (gleiche Einheit, anderes Icon) -> abgelehnt, weil Ben Liegestütze hat
    r = client.post(f"/api/challenges/{cid}/accept", json={"to_key": "ex3"}, headers=b["headers"])
    assert r.status_code == 400
    assert client.post(f"/api/challenges/{cid}/accept", json={"to_key": "ex2"}, headers=b["headers"]).status_code == 200


def test_herausforderungen_abschaltbar(client, make_user, db):
    a, b = _pair(client, make_user, db, "CHRA2", "CHRB2")
    assert client.get("/api/me/challenges-setting", headers=b["headers"]).json() == {"accept": True}
    client.put("/api/me/challenges-setting", json={"accept": False}, headers=b["headers"])
    r = client.post("/api/challenges", json={"to_user_ids": [b["user_id"]], "kind": "duel", "from_key": "ex2"},
                    headers=a["headers"])
    assert r.status_code == 400
    board = client.get("/api/board", headers=a["headers"]).json()
    ben = next(u for u in board["users"] if u["user_id"] == b["user_id"])
    assert ben["accepts_challenges"] is False


def test_siege_im_board(client, make_user, db):
    a, b = _pair(client, make_user, db, "CHRA3", "CHRB3")
    cid = _challenge(client, a, b, "ex2")
    client.post(f"/api/challenges/{cid}/accept", json={"to_key": "ex2"}, headers=b["headers"])
    client.put("/api/progress/me", json={"week_number": 1, "days": {"0": {"ex2": 30}}}, headers=a["headers"])
    # Challenge in die Vergangenheit schieben (= beendet)
    run(db.challenges.update_one({"id": cid}, {"$set": {"monday": "2020-01-06"}}))
    board = client.get("/api/board", headers=a["headers"]).json()
    st = {u["user_id"]: u["challenge_stats"] for u in board["users"]}
    assert st[a["user_id"]]["total"] == 1 and st[b["user_id"]]["total"] == 1


def test_admin_bricht_laufende_herausforderung_ab(client, make_user, db, monkeypatch):
    from conftest import befriend, patch_everywhere, run
    boss = make_user("Cancel Boss", handle="CNB01")
    kai = make_user("Cancel Kai", handle="CNK01")
    befriend(db, boss, kai)
    befriend(db, kai, boss)
    r = client.post("/api/challenges", headers=kai["headers"], json={"kind": "duel", "from_key": "ex2", "to_user_ids": [boss["user_id"]]})
    assert r.status_code == 200, r.text
    cid = run(db.challenges.find_one({}))["id"]
    parts = [dict(p, status="accepted") for p in run(db.challenges.find_one({}))["participants"]]
    run(db.challenges.update_one({"id": cid}, {"$set": {"participants": parts}}))
    # ohne Admin: nicht abbrechbar
    assert client.delete(f"/api/challenges/{cid}", headers=boss["headers"]).status_code == 400
    patch_everywhere(monkeypatch, "ADMIN_EMAILS", {boss["email"]})
    assert client.delete(f"/api/challenges/{cid}", headers=boss["headers"]).status_code == 200
    assert run(db.challenges.count_documents({})) == 0
