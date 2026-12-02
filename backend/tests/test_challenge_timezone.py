"""Herausforderungen rechnen in Ortszeit des Erstellers (Dean 2026-12-02: keine Frist vor 0 Uhr)."""
from datetime import datetime, timezone

import social


class _Frozen(datetime):
    """datetime.now() fest auf So 30.11.2026 23:30 UTC = Mo 1.12. 00:30 Berlin."""
    @classmethod
    def now(cls, tz=None):
        base = datetime(2026, 11, 29, 23, 30, tzinfo=timezone.utc)
        return base.astimezone(tz) if tz else base.replace(tzinfo=None)


def test_this_monday_in_ortszeit(monkeypatch):
    monkeypatch.setattr(social, "datetime", _Frozen)
    assert social._this_monday().isoformat() == "2026-11-23"                 # UTC: noch Sonntag
    assert social._this_monday("Europe/Berlin").isoformat() == "2026-11-30"  # Berlin: schon Montag


def test_wochenende_um_mitternacht_ortszeit():
    c = {"monday": "2026-11-30", "tz": "America/New_York"}
    end = social._week_end(c)
    assert end.astimezone(timezone.utc) == datetime(2026, 12, 7, 5, 0, tzinfo=timezone.utc)  # So 24:00 New York
    berlin = social._week_end({"monday": "2026-11-30", "tz": "Europe/Berlin"})
    assert berlin.astimezone(timezone.utc) == datetime(2026, 12, 6, 23, 0, tzinfo=timezone.utc)  # So 24:00 Berlin
    assert social._week_end({"monday": "2026-11-30"}).astimezone(timezone.utc) == datetime(2026, 12, 7, 0, 0, tzinfo=timezone.utc)


def test_challenge_speichert_zeitzone(client, make_user, db):
    from conftest import befriend, run
    a = make_user("Tz A", handle="TZAAA")
    b = make_user("Tz B", handle="TZBBB")
    befriend(db, a, b)
    befriend(db, b, a)
    client.get("/api/goals/me", headers={**a["headers"], "X-Timezone": "Europe/Berlin"})
    r = client.post("/api/challenges", headers=a["headers"], json={"kind": "duel", "from_key": "ex2", "to_user_ids": [b["user_id"]]})
    assert r.status_code == 200, r.text
    c = run(db.challenges.find_one({}))
    assert c["tz"] == "Europe/Berlin"
