"""Betreiber-Insights: anonyme Besuche, Admin-Seite, Telegram bei neuem Account (Dean 2026-12-02)."""
from conftest import patch_everywhere, run
import core


def test_besuch_anonym_gezaehlt(client, db):
    assert client.post("/api/visit", json={"page": "login", "src": "tiktok", "device": "iphone", "lang": "de"}).status_code == 200
    client.post("/api/visit", json={"page": "login", "src": "böse", "device": "toaster", "lang": "xx"})
    client.post("/api/visit", json={"page": "login", "event": "click", "secs": 12})
    client.post("/api/visit", json={"page": "login", "event": "leave", "secs": 30})
    assert client.post("/api/visit", json={"page": "hack"}).status_code == 400
    docs = run(db.visits.find({}, {"_id": 0}).to_list(5))
    assert len(docs) == 1
    d = docs[0]
    assert d["views"] == {"login": 2}
    assert d["src"] == {"tiktok": 1, "other": 1}
    assert d["device"] == {"iphone": 1, "other": 1}
    assert d["clicks"] == {"login": 1} and d["click_secs"] == 12
    assert d["stay_secs"] == {"login": 30}
    # nichts Persönliches gespeichert
    assert set(d) <= {"day", "views", "src", "device", "lang", "clicks", "click_secs", "click_n", "stay_secs", "stay_n"}


def test_insights_nur_fuer_admin(client, make_user, monkeypatch):
    boss = make_user("Boss", handle="BOSS1")
    other = make_user("Gast", handle="GAST1")
    patch_everywhere(monkeypatch, "ADMIN_EMAILS", {boss["email"]})
    assert client.get("/api/admin/insights", headers=other["headers"]).status_code == 403
    assert "is_admin" not in client.get("/api/auth/me", headers=other["headers"]).json()
    assert client.get("/api/auth/me", headers=boss["headers"]).json()["is_admin"] is True
    client.post("/api/visit", json={"page": "login", "src": "youtube"})
    client.post("/api/visit", json={"page": "login", "event": "click", "secs": 8})
    # Gast trägt etwas ein -> zählt als aktiviert
    assert client.put("/api/progress/me", headers=other["headers"], json={"week_number": 1, "values": {"ex2": 20}}).status_code == 200
    r = client.get("/api/admin/insights?days=7", headers=boss["headers"])
    assert r.status_code == 200
    data = r.json()
    t = data["totals"]
    assert t["views"]["login"] == 1 and t["clicks"] == 1 and t["src"]["youtube"] == 1
    assert t["signups"] == 2 and t["activated"] == 1
    assert data["users_total"] == 2 and data["active_1d"] == 2  # last_seen beim Aufruf gesetzt
    gast = next(p for p in data["new_users"] if p["name"] == "Gast")
    assert gast["weeks_with_entries"] == 1 and gast["first_entry_at"]
    assert "email" not in gast
    assert len(data["series"]) == 7 and data["series"][-1]["signups"] == 2


def test_telegram_bei_neuem_account(client, monkeypatch):
    sent = []

    async def fake_send(text):
        sent.append(text)
        return True
    patch_everywhere(monkeypatch, "_send_telegram", fake_send)

    async def go():
        await core._upsert_google_user("neu@example.com", "Neu Ling", None, "de")
        await core._upsert_google_user("neu@example.com", "Neu Ling", None, "de")  # zweiter Login: keine Meldung
        import asyncio
        await asyncio.sleep(0.05)
    run(go())
    assert len(sent) == 1 and "Neuer Account #1: Neu Ling (de)" in sent[0]

