"""Fitness-Adventskalender (Dean 2026-12-01)."""
from datetime import date

from conftest import patch_everywhere


def _today(monkeypatch, d):
    patch_everywhere(monkeypatch, "_advent_today", lambda tz=None: d)


def _week_of(client, u):
    return client.get("/api/goals/me", headers=u["headers"]).json()["current_week"]


def test_ausserhalb_dezember_inaktiv(client, make_user, monkeypatch):
    u = make_user("Advent1", handle="ADV01")
    _today(monkeypatch, date(2026, 11, 30))
    assert client.get("/api/advent", headers=u["headers"]).json()["active"] is False


def test_tuerchen_zaehlt_tageswert_und_abhaken(client, make_user, monkeypatch):
    u = make_user("Advent2", handle="ADV02")
    d = date.today()
    _today(monkeypatch, date(d.year, 12, 1) if d.month == 12 else date(2026, 12, 1))
    data = client.get("/api/advent", headers=u["headers"]).json()
    assert data["active"] and data["today"] == 1
    door1 = data["days"][0]
    assert door1["unlocked"] and not door1["done"] and door1["parts"][0]["amount"] == 30
    assert data["days"][1]["unlocked"] is False
    # im Türchen eintragen (Standard-Übung Liegestütze vorhanden -> zählt als Eintrag)
    r = client.post("/api/advent/1/add", json={"part": 0, "amount": 20}, headers=u["headers"])
    assert r.status_code == 200, r.text
    assert r.json()["parts"][0]["value"] == 20
    # noch nicht geschafft -> abhaken geht nicht
    assert client.post("/api/advent/1/done", headers=u["headers"]).status_code == 400
    client.post("/api/advent/1/add", json={"part": 0, "amount": 15}, headers=u["headers"])
    r = client.post("/api/advent/1/done", headers=u["headers"])
    assert r.status_code == 200 and r.json()["done"] is True and r.json()["parts"][0]["value"] == 35


def test_zukunft_zu_und_nachholen_doppelt(client, make_user, monkeypatch):
    u = make_user("Advent3", handle="ADV03")
    _today(monkeypatch, date(2026, 12, 3))
    assert client.post("/api/advent/5/add", json={"part": 0, "amount": 1}, headers=u["headers"]).status_code == 400
    data = client.get("/api/advent", headers=u["headers"]).json()
    d1 = data["days"][0]
    # Nachholen: doppelte Menge; passende Übung ist verbunden (Dean 2026-12-03)
    assert d1["late"] is True and d1["parts"][0]["amount"] == 60 and d1["parts"][0]["exercise_key"] == "ex2"
    r = client.post("/api/advent/1/add", json={"part": 0, "amount": 60}, headers=u["headers"])
    assert r.json()["parts"][0]["value"] == 60
    assert client.post("/api/advent/1/done", headers=u["headers"]).json()["done"] is True


def test_uebung_ohne_plan_nur_im_tuerchen(client, make_user, monkeypatch):
    u = make_user("Advent4", handle="ADV04")
    _today(monkeypatch, date(2026, 12, 7))  # Burpees: keine passende Übung
    r = client.post("/api/advent/7/add", json={"part": 0, "amount": 20}, headers=u["headers"])
    assert r.status_code == 200 and r.json()["parts"][0]["value"] == 20 and r.json()["complete"] is True


def test_export_enthaelt_advent(client, make_user, monkeypatch):
    u = make_user("Advent5", handle="ADV05")
    _today(monkeypatch, date(2026, 12, 7))
    client.post("/api/advent/7/add", json={"part": 0, "amount": 5}, headers=u["headers"])
    exp = client.get("/api/me/export", headers=u["headers"])
    assert exp.status_code == 200 and exp.json()["advent"]


def test_alte_uebung_ohne_icon_wird_am_namen_erkannt(client, make_user, monkeypatch, db):
    from conftest import run
    u = make_user("Advent6", handle="ADV06")
    g = run(db.user_goals.find_one({"user_id": u["user_id"]}))
    exs = [{k: v for k, v in e.items() if k != "icon"} for e in g["exercises"]]
    run(db.user_goals.update_one({"user_id": u["user_id"]}, {"$set": {"exercises": exs}}))
    _today(monkeypatch, date(2026, 12, 1))
    door = client.get("/api/advent", headers=u["headers"]).json()["days"][0]
    assert door["parts"][0]["exercise_key"] is not None


def test_wert_setzen_auch_verringern(client, make_user, monkeypatch):
    u = make_user("Advent7", handle="ADV07")
    # Der Eintrag landet am (Kalender-)Heute; das Board zeigt aber die echte aktuelle Woche. Darum im Dezember das
    # echte Datum nehmen, sonst lief der Test nur in der ersten Dezemberwoche durch (CI rot seit 2026-12-07).
    d = date.today()
    heute = d if d.month == 12 and d.day <= 24 else date(2026, 12, 1)
    _today(monkeypatch, heute)
    client.post("/api/advent/1/add", json={"part": 0, "amount": 50}, headers=u["headers"])
    r = client.post("/api/advent/1/set", json={"part": 0, "value": 25}, headers=u["headers"])
    assert r.status_code == 200 and r.json()["parts"][0]["value"] == 25
    if heute != d:  # außerhalb des Kalenders zeigt das Board eine andere Woche
        return
    # auch auf der Karte (Tageswert der Übung) korrigiert
    board = client.get("/api/board", headers=u["headers"]).json()
    me = next(x for x in board["users"] if x["user_id"] == u["user_id"])
    assert me["values"]["ex2"] == 25


def test_wert_setzen_nur_im_tuerchen(client, make_user, monkeypatch):
    u = make_user("Advent8", handle="ADV08")
    _today(monkeypatch, date(2026, 12, 7))  # Burpees: keine passende Übung
    client.post("/api/advent/7/add", json={"part": 0, "amount": 30}, headers=u["headers"])
    r = client.post("/api/advent/7/set", json={"part": 0, "value": 12}, headers=u["headers"])
    assert r.json()["parts"][0]["value"] == 12


def test_reset_nur_admin(client, make_user, db, monkeypatch):
    from conftest import patch_everywhere, run
    boss = make_user("Reset Boss", handle="RSTB1")
    gast = make_user("Reset Gast", handle="RSTG1")
    patch_everywhere(monkeypatch, "ADMIN_EMAILS", {boss["email"]})
    patch_everywhere(monkeypatch, "_advent_today", lambda tz=None: __import__("datetime").date(2026, 12, 3))
    run(db.advent.insert_one({"user_id": boss["user_id"], "year": 2026, "done": [1, 2]}))
    run(db.advent.insert_one({"user_id": gast["user_id"], "year": 2026, "done": [1]}))
    assert client.post("/api/advent/reset", headers=gast["headers"]).status_code == 403
    r = client.post("/api/advent/reset", headers=boss["headers"])
    assert r.status_code == 200 and r.json()["deleted"] == 1
    assert run(db.advent.count_documents({"user_id": boss["user_id"]})) == 0
    assert run(db.advent.count_documents({"user_id": gast["user_id"]})) == 1


def test_jedes_jahr_im_dezember_bis_silvester(auth, monkeypatch):
    """Kalender kommt jedes Jahr am 1.12. und bleibt bis 31.12. (Dean 2026-12-03); Stand je Jahr getrennt."""
    from datetime import date
    from conftest import patch_everywhere
    patch_everywhere(monkeypatch, "_advent_today", lambda tz=None: date(2028, 12, 31))
    d = auth.get("/api/advent").json()
    assert d["active"] is True and d["today"] == 24 and d["year"] == 2028
    assert all(x["unlocked"] for x in d["days"])
    patch_everywhere(monkeypatch, "_advent_today", lambda tz=None: date(2029, 1, 1))
    assert auth.get("/api/advent").json()["active"] is False
    patch_everywhere(monkeypatch, "_advent_today", lambda tz=None: date(2029, 12, 1))
    d = auth.get("/api/advent").json()
    assert d["active"] is True and d["today"] == 1 and d["year"] == 2029


def test_nachholen_zaehlt_fuer_karte(client, make_user, monkeypatch):
    """Dean 2026-12-03: verpasstes Türchen nachgeholt -> Liegestütze zählen auch im normalen Fortschritt (heute).
    Läuft mit dem echten Datum (nur bearbeitbare Woche)."""
    import pytest
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).date()
    if now.month != 12 or now.day < 2:
        pytest.skip("nur im Dezember ab dem 2.")
    u = make_user("Advent9", handle="ADV09")
    _today(monkeypatch, now)
    r = client.post("/api/advent/1/set", json={"part": 0, "value": 60}, headers=u["headers"])
    assert r.status_code == 200 and r.json()["late"] is True and r.json()["parts"][0]["value"] == 60
    board = client.get("/api/board", headers=u["headers"]).json()
    me = next(x for x in board["users"] if x["user_id"] == u["user_id"])
    assert me["values"]["ex2"] == 60
    client.post("/api/advent/1/set", json={"part": 0, "value": 20}, headers=u["headers"])
    board = client.get("/api/board", headers=u["headers"]).json()
    me = next(x for x in board["users"] if x["user_id"] == u["user_id"])
    assert me["values"]["ex2"] == 20


def test_normaler_fortschritt_zaehlt_fuer_offene_tuerchen(client, make_user, monkeypatch):
    """Dean 2026-12-03: normal eingetragener Fortschritt zählt für offene Türchen, auch für verpasste
    (alles ab dem Türchen-Datum bis heute). Abgehakte Türchen bleiben, wie sie sind; zukünftige zählen nichts."""
    import pytest
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).date()
    if now.month != 12 or now.day < 2:
        pytest.skip("nur im Dezember ab dem 2.")
    u = make_user("Advent10", handle="ADV10")
    _today(monkeypatch, now)
    week = _week_of(client, u)
    r = client.put("/api/progress/me", json={"week_number": week, "days": {str(now.weekday()): {"ex2": 40}}},
                    headers=u["headers"])
    assert r.status_code == 200, r.text
    days = client.get("/api/advent", headers=u["headers"]).json()["days"]
    assert days[0]["late"] and days[0]["parts"][0]["value"] == 40  # Türchen 1 (Liegestütze, verpasst)
    assert days[now.day]["parts"][0]["value"] == 0 if now.day < 24 else True  # morgen: noch zu


