"""Neustart für alle (Dean 2026-11-30): Einträge weg, Übungen starten diese Woche mit dem jetzigen Ziel."""
from datetime import datetime, timedelta, timezone

from conftest import run

from fresh_start import fresh_start_all


def _start_weeks_ago(db, user, weeks_ago):
    start = (datetime.now(timezone.utc) - timedelta(weeks=weeks_ago)).isoformat()
    run(db.user_goals.update_one({"user_id": user["user_id"]}, {"$set": {"start_date": start}}))


def _complete_weeks(client, db, user, weeks):
    for w in weeks:
        g = client.get("/api/goals/me", headers=user["headers"]).json()
        vals = {k: next(p for p in st["progression"] if p["week"] == w)["goal"] for k, st in g["state"].items()}
        run(db.progress_entries.insert_one({"user_id": user["user_id"], "week_number": w, "values": vals, "days": {}}))


class TestFreshStart:
    def test_probelauf_aendert_nichts(self, client, make_user, db):
        u = make_user("Probe", handle="PROB1")
        _start_weeks_ago(db, u, 3)
        _complete_weeks(client, db, u, [1, 2, 3])
        before = client.get("/api/goals/me", headers=u["headers"]).json()
        r = run(fresh_start_all(apply=False))
        assert r["users"] == 1 and r["entries"] == 3
        after = client.get("/api/goals/me", headers=u["headers"]).json()
        assert after["current_week"] == before["current_week"] == 4
        assert run(db.progress_entries.count_documents({})) == 3

    def test_neustart_mit_jetzigem_ziel(self, client, make_user, db):
        u = make_user("Neu", handle="NEUST")
        friend = make_user("Freund", handle="FREUN")
        run(db.users.update_one({"user_id": u["user_id"]}, {"$set": {"friends": [friend["user_id"]], "milestones": {"x": {}}}}))
        _start_weeks_ago(db, u, 3)
        _complete_weeks(client, db, u, [1, 2, 3])
        client.post("/api/goals/me/exercises/ex3/status", json={"action": "pause"}, headers=u["headers"])
        before = client.get("/api/goals/me", headers=u["headers"]).json()
        goal_now = {k: st["current_goal"] for k, st in before["state"].items()}
        cap_ex3 = before["state"]["ex3"]["rank_cap"]
        run(db.seen_effects.insert_one({"viewer_id": "x", "effect_id": "y"}))
        run(db.challenges.insert_one({"id": "c1"}))

        r = run(fresh_start_all(apply=True))
        assert r["users"] == 2 and r["entries"] == 3

        g = client.get("/api/goals/me", headers=u["headers"]).json()
        assert g["current_week"] == 1
        assert g["boosts"] == []
        assert g["state"]["ex1"]["current_goal"] == goal_now["ex1"]
        assert g["state"]["ex2"]["current_goal"] == goal_now["ex2"]
        assert g["state"]["ex1"]["missed_weeks"] == []
        assert g["state"]["ex3"]["status"] == "paused"
        # Pausiert ab Woche 1: weiter geht es mit dem Ziel nach der Pause
        assert next(e for e in g["exercises"] if e["key"] == "ex3")["base_value"] == cap_ex3
        assert run(db.progress_entries.count_documents({})) == 0
        assert run(db.seen_effects.count_documents({})) == 0
        assert run(db.challenges.count_documents({})) == 0
        doc = run(db.users.find_one({"user_id": u["user_id"]}))
        assert doc["friends"] == [friend["user_id"]]  # Freundschaften bleiben
        assert "milestones" not in doc

    def test_abgeschlossene_fallen_weg(self, client, make_user, db):
        u = make_user("Archiv", handle="ARCHV")
        client.post("/api/goals/me/exercises/ex1/status", json={"action": "complete"}, headers=u["headers"])
        r = run(fresh_start_all(apply=True))
        assert r["dropped"] == 1
        g = client.get("/api/goals/me", headers=u["headers"]).json()
        assert [e["key"] for e in g["exercises"]] == ["ex2", "ex3"]
