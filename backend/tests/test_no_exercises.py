"""Ohne Übung geht auch (Dean 2026-12-01): letzte Übung löschen/abschließen ist erlaubt, nichts bricht."""
from conftest import befriend


def test_alle_uebungen_loeschen_und_alles_laeuft(client, make_user, db):
    u = make_user("Leer1", handle="LEER1")
    f = make_user("Leer2", handle="LEER2")
    befriend(db, u, f)
    befriend(db, f, u)
    r = client.put("/api/goals/me", json={"exercises": []}, headers=u["headers"])
    assert r.status_code == 200, r.text
    g = client.get("/api/goals/me", headers=u["headers"]).json()
    assert g["exercises"] == []
    for url in ("/api/board", "/api/progress/me", "/api/insights/me", "/api/advent", "/api/challenges"):
        assert client.get(url, headers=u["headers"]).status_code == 200, url
    # Freund sieht die leere Karte ohne Fehler
    board = client.get("/api/board", headers=f["headers"]).json()
    me = next(x for x in board["users"] if x["user_id"] == u["user_id"])
    assert me["exercises"] == []
    # danach wieder eine Übung anlegen geht
    r = client.put("/api/goals/me", json={"exercises": [{"key": "new_1", "name": "Push-ups", "unit": "", "base_value": 50}]},
                   headers=u["headers"])
    assert r.status_code == 200, r.text


def test_letzte_uebung_abschliessen_erlaubt(client, make_user):
    u = make_user("Leer3", handle="LEER3")
    g = client.get("/api/goals/me", headers=u["headers"]).json()
    for e in g["exercises"]:
        r = client.post(f"/api/goals/me/exercises/{e['key']}/status", json={"action": "complete"}, headers=u["headers"])
        assert r.status_code == 200, r.text
    assert client.get("/api/board", headers=u["headers"]).status_code == 200
