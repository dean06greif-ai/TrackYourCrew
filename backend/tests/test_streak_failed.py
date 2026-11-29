"""Ranking „Rekorde“: verfehlte Wochen zählen nur abgeschlossene Wochen mit aktiven Übungen (Dean 2026-11-28)."""
from board import _streak_info


def _state(cells):
    return {"a": {"progression": [{"week": w, "goal": 10, "status": s} for w, s in cells]}}


def test_failed_weeks():
    ex = [{"key": "a"}]
    state = _state([(1, "completed"), (2, "missed"), (3, "paused"), (4, "completed"), (5, "current")])
    pbw = {1: {"a": 10}, 4: {"a": 12}, 5: {"a": 1}}
    s = _streak_info(state, ex, pbw, 5)
    assert s["failed_weeks"] == 1          # Woche 2; Pause zählt nicht, laufende Woche nicht
    assert s["completed_weeks"] == [1, 4]
