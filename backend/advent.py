"""Fitness-Adventskalender (Dean 2026-12-01), nur im Dezember.

Jeden Tag geht ein Türchen auf (1. bis 24. Dezember, Ortszeit des Nutzers). Im Türchen steht die Aufgabe,
z. B. 30 Liegestütze, mit dem Stand (20/30). Fertig ist ein Türchen erst, wenn man es abhakt (geht ab Ziel).

Kalender und normaler Fortschritt sind verbunden (Dean 2026-12-03), einzige Bedingung: das Türchen ist offen
(Datum erreicht, noch nicht abgehakt). Für ein offenes Türchen zählt alles, was ab seinem Datum bis heute bei der
passenden Übung (gleiches Icon wie auf der Website) eingetragen wurde, plus Einträge nur im Türchen (für Übungen,
die man nicht im Plan hat). Umgekehrt wird ein Eintrag im Türchen bei passender Übung ein normaler Eintrag von
heute, auch beim Nachholen. Verpasste Türchen brauchen die doppelte Menge.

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


async def _load_days(user_id: str) -> dict:
    """Tageswerte aller Programmwochen: {Woche: {"<Wochentag>": {key: wert}}} (einmal je Anfrage laden)."""
    out = {}
    async for e in db.progress_entries.find({"user_id": user_id}, {"_id": 0, "week_number": 1, "days": 1}):
        out[e.get("week_number")] = e.get("days") or {}
    return out


def _sum_between(g: dict, weeks: dict, start, end) -> dict:
    """Summe der Tageswerte je Übung von start bis end (beide eingeschlossen)."""
    start_monday = _week_monday(g, 1)
    total: dict = {}
    d = start
    while d <= end:
        week = (d - timedelta(days=d.weekday()) - start_monday).days // 7 + 1
        for k, v in ((weeks.get(week) or {}).get(str(d.weekday())) or {}).items():
            total[k] = total.get(k, 0.0) + float(v or 0)
        d += timedelta(days=1)
    return total


async def _advent_doc(user_id: str, year: int) -> dict:
    return await db.advent.find_one({"user_id": user_id, "year": year}, {"_id": 0}) or {}


async def _door_state(user_id: str, g: dict, doc: dict, day: int, today_door: int, year: int,
                      weeks: Optional[dict] = None) -> dict:
    parts = ADVENT_TASKS[day]
    done = (doc.get("done") or {}).get(str(day))
    extra = (doc.get("extra") or {}).get(str(day), {})
    unlocked = today_door >= day
    late = unlocked and not done and day < today_door
    vals = {}
    if unlocked and not done:
        if weeks is None:
            weeks = await _load_days(user_id)
        start = datetime(year, 12, day).date()
        vals = _sum_between(g, weeks, start, datetime(year, 12, min(today_door, 31)).date())
    out_parts = []
    for i, p in enumerate(parts):
        mine = _matching(g, p)
        target = p["amount"] * (2 if late else 1)
        if done:
            value = (done.get("values") or [0] * len(parts))[i]
        else:
            value = float(extra.get(str(i), 0))
            for e in mine:
                c = _convert(float(vals.get(e["key"], 0) or 0), e.get("unit", ""), p["unit"])
                value += c or 0
            if p["unit"] == "x":
                value = min(1.0, value)
        out_parts.append({"id": p["id"], "amount": target, "unit": p["unit"], "value": round(value, 2),
                          "exercise_key": mine[0]["key"] if mine else None})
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
    weeks = await _load_days(user.user_id)
    days = [await _door_state(user.user_id, g, doc, d, door, today.year, weeks) for d in range(1, 25)]
    return {"active": True, "today": min(door, 24), "year": today.year, "days": days}


async def _book_today(user: User, g: dict, today, key: str, delta_ex: float = 0.0,
                      absolute: Optional[float] = None) -> Optional[float]:
    """Ändert den heutigen Tageswert der Übung `key` um delta_ex bzw. setzt ihn auf `absolute` (Einheit der Übung,
    nie unter 0). Gibt die gebuchte Änderung zurück, None wenn nicht buchbar (alter Eintrag, Woche gesperrt)."""
    from board import update_progress
    from core import ProgressUpdate
    start_monday = _week_monday(g, 1)
    week = (today - timedelta(days=today.weekday()) - start_monday).days // 7 + 1
    if week < 1:
        return None
    entry = await db.progress_entries.find_one({"user_id": user.user_id, "week_number": week}, {"_id": 0}) or {}
    days = {k: dict(v) for k, v in (entry.get("days") or {}).items()}
    if entry.get("values") and not days:
        return None  # alter Eintrag ohne Tageswerte: nicht anfassen
    day_vals = days.setdefault(str(today.weekday()), {})
    old = float(day_vals.get(key, 0) or 0)
    new = round(max(0.0, absolute if absolute is not None else old + delta_ex), 2)
    if new == old:
        return 0.0
    day_vals[key] = new
    try:
        await update_progress(ProgressUpdate(week_number=week, days=days), user)
    except HTTPException:
        return None  # Woche nicht bearbeitbar: dann zählt es nur im Türchen
    return new - old


class AdventAdd(BaseModel):
    part: int = 0
    amount: float


@api_router.post("/advent/{day}/add")
async def advent_add(day: int, payload: AdventAdd, user: User = Depends(get_current_user)):
    """Im Türchen eintragen. Passende Übung im Plan -> normaler Eintrag von heute (zählt auch für die Karte,
    auch beim Nachholen), sonst nur im Türchen."""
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
    part = ADVENT_TASKS[day][payload.part]
    add = payload.amount if part["unit"] != "x" else 1
    key = state["parts"][payload.part]["exercise_key"]
    booked = None
    if key:
        ex = next(e for e in g["exercises"] if e["key"] == key)
        if part["unit"] == "x":
            booked = await _book_today(user, g, today, key, absolute=1)
        else:
            per = _convert(1, ex.get("unit", ""), part["unit"]) or 1  # Menge in die Einheit der Übung
            booked = await _book_today(user, g, today, key, add / per)
    if booked is None:
        await db.advent.update_one({"user_id": user.user_id, "year": today.year},
                                   {"$inc": {f"extra.{day}.{payload.part}": add},
                                    "$setOnInsert": {"user_id": user.user_id, "year": today.year}}, upsert=True)
    doc = await _advent_doc(user.user_id, today.year)
    return await _door_state(user.user_id, g, doc, day, door, today.year)


class AdventSet(BaseModel):
    part: int = 0
    value: float


@api_router.post("/advent/{day}/set")
async def advent_set(day: int, payload: AdventSet, user: User = Depends(get_current_user)):
    """Stand im Türchen direkt setzen (auch verringern, z. B. nach einem Tippfehler, Dean 2026-12-01).
    Passende Übung: der heutige Tageswert der Übung wird so gesetzt, dass der Stand stimmt; sonst nur im Türchen."""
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
    current = state["parts"][payload.part]["value"]
    if abs(want - current) < 1e-9:
        return state
    key = state["parts"][payload.part]["exercise_key"]
    booked = None
    if key:
        ex = next(e for e in g["exercises"] if e["key"] == key)
        per = _convert(1, ex.get("unit", ""), part["unit"]) or 1
        today_vals = _sum_between(g, await _load_days(user.user_id), today, today)
        today_conv = _convert(float(today_vals.get(key, 0) or 0), ex.get("unit", ""), part["unit"]) or 0
        # alles andere (frühere Tage, andere passende Übungen, Einträge im Türchen) bleibt, nur heute anpassen
        rest = current - today_conv
        mine = max(0.0, want - rest)
        booked = await _book_today(user, g, today, key,
                                   absolute=((1 if mine > 0 else 0) if part["unit"] == "x" else mine / per))
    if booked is None:
        await db.advent.update_one({"user_id": user.user_id, "year": today.year},
                                   {"$set": {f"extra.{day}.{payload.part}": round(max(0.0, want - (current - extra)), 2)},
                                    "$setOnInsert": {"user_id": user.user_id, "year": today.year}}, upsert=True)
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
