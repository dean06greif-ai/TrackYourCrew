"""Neustart für alle (Dean 2026-11-30): Einträge weg, jede Übung startet diese Woche neu.

Konten, Freundschaften, Einstellungen und Übungen bleiben. Je Übung wird das JETZIGE Wochenziel
der neue Startwert (pausierte: das Ziel nach der Pause), Programmwoche = 1, keine alten
Steigerungs-/Ziel-Overrides, keine Boosts. Abgeschlossene Übungen (Archiv) fallen weg, weil
ihre Historie mit den Einträgen verschwindet (außer es wären die einzigen).
Dazu: Meilensteine, gesehene Animationen und Herausforderungen werden geleert.

Aufruf nur bewusst über `tools/fresh-start.py` (erst Probelauf, dann --wirklich).
"""
from datetime import datetime, timedelta, timezone

from core import db
from goals import _calc_week_number, _compute_user_state, _get_pct_for_week, _load_goals, _starts_on


def _this_monday_utc() -> str:
    now = datetime.now(timezone.utc)
    monday = (now - timedelta(days=now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    return monday.isoformat()


async def fresh_start_user(user_id: str, *, apply: bool = True) -> dict:
    """Setzt einen Nutzer neu auf. Gibt eine kleine Zusammenfassung zurück (keine Namen)."""
    g = await _load_goals(user_id)
    entries = await db.progress_entries.count_documents({"user_id": user_id})
    if _starts_on(g):
        # Hat noch gar nicht angefangen: nur Einträge löschen (falls es welche gibt).
        if apply:
            await db.progress_entries.delete_many({"user_id": user_id})
        return {"entries": entries, "exercises": len(g.get("exercises", [])), "dropped": 0, "not_started": True}

    sd = g["start_date"]
    sd = datetime.fromisoformat(sd) if isinstance(sd, str) else sd
    cur = _calc_week_number(sd, g.get("tz"))
    state = await _compute_user_state(user_id, g, cur)

    kept, completed = [], []
    for ex in g.get("exercises", []):
        st = state.get(ex["key"]) or {}
        status = st.get("status", "active")
        goal = st.get("current_goal") if status == "active" else st.get("rank_cap")
        try:
            goal = float(goal or 0)
        except (TypeError, ValueError):
            goal = 0.0
        if goal <= 0:
            goal = float(ex.get("base_value") or 0)
        pct = _get_pct_for_week(ex, cur)
        new = dict(ex)
        new.update({
            "base_value": goal,
            "added_week": 1,
            "progression_pct": pct,
            "progression_overrides": [{"from_week": 1, "pct": pct}],
            "progression_last_changed_week": 1,
            "goal_overrides": [],
            "pauses": [{"from_week": 1, "to_week": None}] if status in ("paused", "completed") else [],
        })
        new.pop("upgraded_from", None)
        (completed if status == "completed" else kept).append(new)
    exercises = kept or completed
    dropped = len(completed) if kept else 0

    if apply:
        await db.user_goals.update_one(
            {"user_id": user_id},
            {"$set": {"start_date": _this_monday_utc(), "exercises": exercises, "boosts": [],
                      "rules_from_week": 1, "pause_loss_from_week": 1}},
        )
        await db.progress_entries.delete_many({"user_id": user_id})
        await db.users.update_one({"user_id": user_id}, {"$unset": {"milestones": ""}})
    return {"entries": entries, "exercises": len(exercises), "dropped": dropped, "not_started": False}


async def fresh_start_all(*, apply: bool = False) -> dict:
    """Alle Nutzer mit Zielen neu aufsetzen. apply=False = nur zählen (Probelauf)."""
    ids = [g["user_id"] async for g in db.user_goals.find({}, {"_id": 0, "user_id": 1})]
    total = {"users": 0, "entries": 0, "exercises": 0, "dropped": 0, "not_started": 0}
    for uid in ids:
        r = await fresh_start_user(uid, apply=apply)
        total["users"] += 1
        total["entries"] += r["entries"]
        total["exercises"] += r["exercises"]
        total["dropped"] += r["dropped"]
        total["not_started"] += int(r["not_started"])
    # Einträge von Nutzern ohne Ziel-Dokument (Altlasten) zählen/löschen
    orphan = await db.progress_entries.count_documents({"user_id": {"$nin": ids}})
    total["orphan_entries"] = orphan
    total["seen_effects"] = await db.seen_effects.count_documents({})
    total["challenges"] = await db.challenges.count_documents({})
    if apply:
        await db.progress_entries.delete_many({})
        await db.seen_effects.delete_many({})
        await db.challenges.delete_many({})
    return total
