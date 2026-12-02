"""Fitness-Adventskalender (Dean 2026-12-01), nur im Dezember.

Jeden Tag geht ein Türchen auf (1. bis 24. Dezember, Ortszeit des Nutzers). Im Türchen steht die Aufgabe,
z. B. 30 Liegestütze, mit dem Stand des Tages (20/30). Gezählt wird nur, was an DIESEM Tag eingetragen wurde:
Einträge bei der passenden Übung (gleiches Icon wie auf der Website) plus Einträge direkt im Türchen
(für Übungen, die man nicht im Plan hat). Fertig ist ein Türchen erst, wenn man es abhakt (geht ab Ziel).

Nachholen: ein verpasstes Türchen kann später mit doppelter Menge abgehakt werden. Dafür zählen nur Einträge
direkt im Türchen, damit dieselben Wiederholungen nicht für zwei Türchen zählen.

db.advent: {user_id, year, extra: {"<tag>": {"<teil>": wert}}, done: {"<tag>": {"at": iso, "values": [..]}}}
"""
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import Depends, HTTPException
from pydantic import BaseModel

from core import User, api_router, db, get_current_user
from goals import _exercise_status, _load_goals, _tz, _week_monday

# Aufgaben (Plan: docs/ADVENT-CHALLENGE.md). Teil: id (Text im Frontend), Menge, Einheit, passende Icons.
# Einheit: "" = Wiederholungen, "km", "m", "min", "x" = Aktivität (einmal erledigt).
GYM = ["gym", "kettlebell", "pushday", "pullday", "legday", "upper", "lower", "fullbody"]


def _p(pid, amount, unit, icons):
    return {"id": pid, "amount": amount, "unit": unit, "icons": icons}


ADVENT_TASKS = {
    1: [_p("pushups", 30, "", ["pushup"])],
    2: [_p("pullups", 10, "", ["pullup"])],
    3: [_p("squats", 50, "", ["squat"])],
    4: [_p("situps", 40, "", ["situp"])],
    5: [_p("run", 5, "km", ["run"])],
    6: [_p("gym", 1, "x", GYM)],
    7: [_p("burpees", 20, "", [])],
    8: [_p("lunges", 40, "", [])],
    9: [_p("plank", 2.5, "min", ["plank"])],
    10: [_p("pushups", 50, "", ["pushup"])],
    11: [_p("plank", 1.5, "min", ["plank"])],
    12: [_p("bike", 20, "km", ["bike"])],
    13: [_p("swim", 500, "m", ["swim"])],
    14: [_p("squats", 75, "", ["squat"])],
    15: [_p("jumprope", 300, "", ["jump"])],
    16: [_p("situps", 60, "", ["situp"])],
    17: [_p("pushups", 100, "", ["pushup"])],
    18: [_p("situps", 100, "", ["situp"])],
    19: [_p("run", 10, "km", ["run"])],
    20: [_p("pushday", 1, "x", ["pushday", "upper", "gym"])],
    21: [_p("burpees", 30, "", [])],
    22: [_p("plank", 4, "min", ["plank"])],
    23: [_p("squats", 100, "", ["squat"])],
    24: [_p("pushups", 100, "", ["pushup"]), _p("situps", 100, "", ["situp"]), _p("run", 10, "km", ["run"])],
}

# Einheiten der Übung in die Einheit der Aufgabe umrechnen (Länge -> km, Zeit -> min, Wiederholungen bleiben)
_LEN = {"km": 1.0, "m": 0.001, "mi": 1.609344}
_TIME = {"min": 1.0, "s": 1 / 60, "sek": 1 / 60, "sec": 1 / 60, "h": 60.0, "std": 60.0}
_REPS = {"", "wdh", "wdh.", "reps", "rep", "x", "×", "mal"}


def _convert(value: float, ex_unit: str, task_unit: str) -> Optional[float]:
    u = (ex_unit or "").strip().lower().rstrip(".")
    if task_unit in ("km", "m"):
        if u not in _LEN:
            return None
        km = value * _LEN[u]
        return km if task_unit == "km" else km * 1000
    if task_unit == "min":
        return value * _TIME[u] if u in _TIME else None
    if task_unit == "x":
        return 1.0 if value > 0 else 0.0
    return value if u in _REPS else None


def _advent_today(user_tz: Optional[str]):
    """Heutiges Datum in der Ortszeit des Nutzers (in Tests ersetzbar)."""
    return datetime.now(_tz(user_tz)).date()


def _door_of(today) -> int:
    """Türchen von heute (1-24), 0 außerhalb der Adventszeit; 25-31 = nach Heiligabend (alles offen)."""
    return today.day if today.month == 12 else 0


# Übungsart am Namen erkennen (ältere Übungen haben kein gespeichertes Icon; das Frontend erkennt sie auch am Namen)
_NAME_ICONS = [
    ("pushup", ("push-up", "pushup", "push up", "liegest", "flexion", "pompe")),
    ("pullup", ("pull-up", "pullup", "pull up", "klimmz", "dominada", "traction", "chin")),
    ("squat", ("squat", "kniebeug", "sentadilla")),
    ("situp", ("sit-up", "situp", "sit up", "crunch", "abdominal", "abdo", "bauch")),
    ("plank", ("plank", "unterarmst", "plancha", "gainage")),
    ("run", ("lauf", "run", "jog", "correr", "course")),
    ("bike", ("bike", "rad", "cycl", "bici", "vélo", "velo")),
    ("swim", ("swim", "schwimm", "nadar", "natation", "nage")),
    ("walk", ("walk", "spazier", "gehen", "caminar", "marche")),
    ("jump", ("seil", "jump", "rope", "comba", "corde")),
]
_DEFAULT_ICONS = {"ex1": "run", "ex2": "pushup", "ex3": "pullup"}


def _icon_of(e: dict) -> str:
    if e.get("icon"):
        return e["icon"]
    name = (e.get("name") or "").lower()
    for icon, words in _NAME_ICONS:
        if any(w in name for w in words):
            return icon
    return _DEFAULT_ICONS.get(e.get("key"), "")


def _matching(g: dict, part: dict) -> list:
    """Passende eigene Übungen (aktiv, gleiches Icon; bei Aktivitäten auch Aktivitäten)."""
    want_activity = part["unit"] == "x"
    out = []
    for e in g.get("exercises", []):
        if _exercise_status(e) != "active" or _icon_of(e) not in part["icons"]:
            continue
        if not want_activity and (e.get("type") == "activity" or _convert(1, e.get("unit", ""), part["unit"]) is None):
            continue
        out.append(e)
    return out


async def _day_values(user_id: str, g: dict, date) -> dict:
    """Werte aller Übungen an einem Kalendertag (aus den Tageswerten der Programmwoche)."""
    start_monday = _week_monday(g, 1)
    week = (date - timedelta(days=date.weekday()) - start_monday).days // 7 + 1
    if week < 1:
        return {}
    entry = await db.progress_entries.find_one({"user_id": user_id, "week_number": week}, {"_id": 0, "days": 1})
    return ((entry or {}).get("days") or {}).get(str(date.weekday()), {}) or {}


async def _advent_doc(user_id: str, year: int) -> dict:
    return await db.advent.find_one({"user_id": user_id, "year": year}, {"_id": 0}) or {}


async def _door_state(user_id: str, g: dict, doc: dict, day: int, today_door: int, year: int) -> dict:
    parts = ADVENT_TASKS[day]
    done = (doc.get("done") or {}).get(str(day))
    extra = (doc.get("extra") or {}).get(str(day), {})
    unlocked = today_door >= day
    late = unlocked and not done and day < today_door
    vals = {}
    if unlocked and not done and not late:
        date = datetime(year, 12, day).date()
        vals = dict(await _day_values(user_id, g, date))
        # Nachgeholtes aus verpassten Türchen steckt auch im Tageswert (zählt für die Karte, Dean 2026-12-03),
        # soll aber nicht das heutige Türchen füllen
        for k, v in ((doc.get("carry") or {}).get(date.isoformat()) or {}).items():
            vals[k] = max(0.0, float(vals.get(k, 0) or 0) - float(v or 0))
    out_parts = []
    for i, p in enumerate(parts):
        mine = _matching(g, p)
        target = p["amount"] * (2 if late else 1)
        if done:
            value = (done.get("values") or [0] * len(parts))[i]
        else:
            value = float(extra.get(str(i), 0))
            if not late:
                for e in mine:
                    c = _convert(float(vals.get(e["key"], 0) or 0), e.get("unit", ""), p["unit"])
                    value += c or 0
            if p["unit"] == "x":
                value = min(1.0, value)
        out_parts.append({"id": p["id"], "amount": target, "unit": p["unit"], "value": round(value, 2),
                          "exercise_key": mine[0]["key"] if (mine and not late) else None})
    return {"day": day, "unlocked": unlocked, "late": late, "done": bool(done),
            "done_at": (done or {}).get("at"), "parts": out_parts,
            "complete": all(pp["value"] >= pp["amount"] - 1e-9 for pp in out_parts)}


async def _ctx(user: User):
    udoc = await db.users.find_one({"user_id": user.user_id}, {"_id": 0, "tz": 1}) or {}
    today = _advent_today(udoc.get("tz"))
    return today, _door_of(today)


@api_router.get("/advent")
async def get_advent(user: User = Depends(get_current_user)):
    today, door = await _ctx(user)
    if not door:
        return {"active": False, "today": 0, "days": []}
    g = await _load_goals(user.user_id)
    doc = await _advent_doc(user.user_id, today.year)
    days = [await _door_state(user.user_id, g, doc, d, door, today.year) for d in range(1, 25)]
    return {"active": True, "today": min(door, 24), "year": today.year, "days": days}


async def _book_today(user: User, g: dict, today, key: str, delta_ex: float) -> float:
    """Ändert den heutigen Tageswert der Übung `key` um delta_ex (Einheit der Übung, nie unter 0).
    Gibt die wirklich gebuchte Änderung zurück (0, wenn der Eintrag keine Tageswerte hat)."""
    from board import update_progress
    from core import ProgressUpdate
    start_monday = _week_monday(g, 1)
    week = (today - timedelta(days=today.weekday()) - start_monday).days // 7 + 1
    if week < 1:
        return 0.0
    entry = await db.progress_entries.find_one({"user_id": user.user_id, "week_number": week}, {"_id": 0}) or {}
    days = {k: dict(v) for k, v in (entry.get("days") or {}).items()}
    if entry.get("values") and not days:
        return 0.0  # alter Eintrag ohne Tageswerte: nicht anfassen
    day_vals = days.setdefault(str(today.weekday()), {})
    old = float(day_vals.get(key, 0) or 0)
    new = round(max(0.0, old + delta_ex), 2)
    if new == old:
        return 0.0
    day_vals[key] = new
    try:
        await update_progress(ProgressUpdate(week_number=week, days=days), user)
    except HTTPException:
        return 0.0  # Woche nicht bearbeitbar: dann zählt es nur im Türchen
    return new - old


async def _carry_catchup(user: User, g: dict, today, day: int, part_idx: int, delta: float) -> None:
    """Verpasstes Türchen (Dean 2026-12-03): Nachgeholtes zählt auch für den normalen Fortschritt der passenden
    Übung (heutiger Tag). Gemerkt in carry.<Datum>.<key>, damit es nicht zusätzlich das heutige Türchen füllt."""
    part = ADVENT_TASKS[day][part_idx]
    if part["unit"] == "x" or not delta:
        return
    mine = _matching(g, part)
    if not mine:
        return
    ex = mine[0]
    per = _convert(1, ex.get("unit", ""), part["unit"]) or 1
    booked = await _book_today(user, g, today, ex["key"], delta / per)
    if booked:
        await db.advent.update_one({"user_id": user.user_id, "year": today.year},
                                   {"$inc": {f"carry.{today.isoformat()}.{ex['key']}": round(booked, 2)}}, upsert=True)


class AdventAdd(BaseModel):
    part: int = 0
    amount: float


@api_router.post("/advent/{day}/add")
async def advent_add(day: int, payload: AdventAdd, user: User = Depends(get_current_user)):
    """Im Türchen eintragen. Heute + passende Übung im Plan -> normaler Eintrag (zählt auch für die Karte),
    sonst (oder beim Nachholen) nur im Türchen."""
    from board import update_progress  # spät importieren (board importiert social, kein Kreis zu advent)
    from core import ProgressUpdate
    today, door = await _ctx(user)
    if not door or day not in ADVENT_TASKS or day > door:
        raise HTTPException(status_code=400, detail="Dieses Türchen ist noch zu")
    if not (0 <= payload.part < len(ADVENT_TASKS[day])) or not (0 < payload.amount <= 100000):
        raise HTTPException(status_code=400, detail="Ungültiger Wert")
    g = await _load_goals(user.user_id)
    doc = await _advent_doc(user.user_id, today.year)
    state = await _door_state(user.user_id, g, doc, day, door, today.year)
    if state["done"]:
        raise HTTPException(status_code=400, detail="Schon abgehakt")
    key = state["parts"][payload.part]["exercise_key"]
    if key and day == door and day <= 24:
        start_monday = _week_monday(g, 1)
        week = (today - timedelta(days=today.weekday()) - start_monday).days // 7 + 1
        entry = await db.progress_entries.find_one({"user_id": user.user_id, "week_number": week}, {"_id": 0}) or {}
        days = {k: dict(v) for k, v in (entry.get("days") or {}).items()}
        if entry.get("values") and not days:
            key = None  # alter Eintrag ohne Tageswerte: nicht anfassen, nur im Türchen zählen
        else:
            ex = next(e for e in g["exercises"] if e["key"] == key)
            part = ADVENT_TASKS[day][payload.part]
            add = payload.amount if part["unit"] != "x" else 1
            # Menge in die Einheit der Übung zurückrechnen
            per = _convert(1, ex.get("unit", ""), part["unit"]) or 1
            wd = str(today.weekday())
            day_vals = days.setdefault(wd, {})
            day_vals[key] = (1 if part["unit"] == "x" else round(float(day_vals.get(key, 0) or 0) + add / per, 2))
            await update_progress(ProgressUpdate(week_number=week, days=days), user)
    if not key or day != door or day > 24:
        add = payload.amount if ADVENT_TASKS[day][payload.part]["unit"] != "x" else 1
        path = f"extra.{day}.{payload.part}"
        await db.advent.update_one({"user_id": user.user_id, "year": today.year},
                                   {"$inc": {path: add}, "$setOnInsert": {"user_id": user.user_id, "year": today.year}},
                                   upsert=True)
        if state["late"]:
            await _carry_catchup(user, g, today, day, payload.part, add)
    doc = await _advent_doc(user.user_id, today.year)
    return await _door_state(user.user_id, g, doc, day, door, today.year)


class AdventSet(BaseModel):
    part: int = 0
    value: float


@api_router.post("/advent/{day}/set")
async def advent_set(day: int, payload: AdventSet, user: User = Depends(get_current_user)):
    """Stand im Türchen direkt setzen (auch verringern, z. B. nach einem Tippfehler, Dean 2026-12-01).
    Heute + passende Übung: der Tageswert der Übung wird so gesetzt, dass der Stand stimmt; sonst nur im Türchen."""
    from board import update_progress
    from core import ProgressUpdate
    today, door = await _ctx(user)
    if not door or day not in ADVENT_TASKS or day > door:
        raise HTTPException(status_code=400, detail="Dieses Türchen ist noch zu")
    if not (0 <= payload.part < len(ADVENT_TASKS[day])) or not (0 <= payload.value <= 100000):
        raise HTTPException(status_code=400, detail="Ungültiger Wert")
    g = await _load_goals(user.user_id)
    doc = await _advent_doc(user.user_id, today.year)
    state = await _door_state(user.user_id, g, doc, day, door, today.year)
    if state["done"]:
        raise HTTPException(status_code=400, detail="Schon abgehakt")
    part = ADVENT_TASKS[day][payload.part]
    want = min(1.0, payload.value) if part["unit"] == "x" else payload.value
    extra = float(((doc.get("extra") or {}).get(str(day)) or {}).get(str(payload.part), 0))
    key = state["parts"][payload.part]["exercise_key"]
    wrote = False
    if key and day == door and day <= 24:
        start_monday = _week_monday(g, 1)
        week = (today - timedelta(days=today.weekday()) - start_monday).days // 7 + 1
        entry = await db.progress_entries.find_one({"user_id": user.user_id, "week_number": week}, {"_id": 0}) or {}
        days = {k: dict(v) for k, v in (entry.get("days") or {}).items()}
        if not (entry.get("values") and not days):
            ex = next(e for e in g["exercises"] if e["key"] == key)
            per = _convert(1, ex.get("unit", ""), part["unit"]) or 1
            # andere passende Übungen zählen auch mit: nur den Rest auf diese Übung legen
            others = state["parts"][payload.part]["value"] - extra - (
                (_convert(float(days.get(str(today.weekday()), {}).get(key, 0) or 0), ex.get("unit", ""), part["unit"]) or 0))
            mine = max(0.0, want - extra - others)
            day_vals = days.setdefault(str(today.weekday()), {})
            day_vals[key] = (1 if mine > 0 else 0) if part["unit"] == "x" else round(mine / per, 2)
            await update_progress(ProgressUpdate(week_number=week, days=days), user)
            wrote = True
    if not wrote:
        await db.advent.update_one({"user_id": user.user_id, "year": today.year},
                                   {"$set": {f"extra.{day}.{payload.part}": round(want, 2)},
                                    "$setOnInsert": {"user_id": user.user_id, "year": today.year}}, upsert=True)
        if state["late"]:
            await _carry_catchup(user, g, today, day, payload.part, round(want - extra, 2))
    doc = await _advent_doc(user.user_id, today.year)
    return await _door_state(user.user_id, g, doc, day, door, today.year)


@api_router.post("/advent/{day}/done")
async def advent_done(day: int, user: User = Depends(get_current_user)):
    today, door = await _ctx(user)
    if not door or day not in ADVENT_TASKS or day > door:
        raise HTTPException(status_code=400, detail="Dieses Türchen ist noch zu")
    g = await _load_goals(user.user_id)
    doc = await _advent_doc(user.user_id, today.year)
    state = await _door_state(user.user_id, g, doc, day, door, today.year)
    if state["done"]:
        return state
    if not state["complete"]:
        raise HTTPException(status_code=400, detail="Noch nicht geschafft")
    values = [p["value"] for p in state["parts"]]
    await db.advent.update_one(
        {"user_id": user.user_id, "year": today.year},
        {"$set": {f"done.{day}": {"at": datetime.now(timezone.utc).isoformat(), "values": values, "late": state["late"]}},
         "$setOnInsert": {"user_id": user.user_id, "year": today.year}}, upsert=True)
    doc = await _advent_doc(user.user_id, today.year)
    return await _door_state(user.user_id, g, doc, day, door, today.year)


@api_router.post("/advent/reset")
async def advent_reset(user: User = Depends(get_current_user)):
    """Nur für den Admin (Dean 2026-12-03): eigenen Kalenderstand dieses Jahres löschen (abgehakte Türchen und
    Einträge nur im Türchen). Normale Übungseinträge bleiben, sie zählen weiter für passende Türchen."""
    from admin import is_admin
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Nur für den Betreiber")
    today = _advent_today((await db.users.find_one({"user_id": user.user_id}, {"tz": 1}) or {}).get("tz"))
    r = await db.advent.delete_many({"user_id": user.user_id, "year": today.year})
    return {"ok": True, "deleted": r.deleted_count}
