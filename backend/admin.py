"""Betreiber-Insights (Dean 2026-12-02): Besucher -> Login geklickt -> Account -> erste Eintragung.

Besucher ohne Account werden nur anonym gezählt: Summen je Tag (Seite, Herkunft, Gerät, Sprache, Verweildauer).
Nichts wird im Browser gespeichert, keine IP, keine ID -> kein Cookie-Banner nötig. Neue Accounts kommen aus
`users`, Aktivität aus `progress_entries` + `usage`. Ansehen nur für Admins (Env ADMIN_EMAILS, Komma-Liste).

Teil von server.py."""
import os
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from fastapi import Depends, HTTPException, Request
from pydantic import BaseModel

from core import User, api_router, db, get_current_user

TZ = ZoneInfo("Europe/Berlin")
ADMIN_EMAILS = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}

VISIT_PAGES = {"login", "join", "legal"}
VISIT_SOURCES = {"tiktok", "youtube", "instagram", "google", "facebook", "whatsapp", "invite", "direct", "other"}
VISIT_DEVICES = {"iphone", "android", "desktop", "other"}
VISIT_LANGS = {"de", "en", "es", "fr", "other"}
VISIT_EVENTS = {"view", "click", "leave"}
MAX_SECS = 3600
# Grobe Bremse gegen Spam (nur im Speicher, nichts gespeichert): je Absender höchstens 40 Meldungen pro Minute
_RATE: dict = defaultdict(list)
RATE_MAX = 40


def is_admin(user: User) -> bool:
    return (user.email or "").lower() in ADMIN_EMAILS


def _day(dt: datetime) -> str:
    return dt.astimezone(TZ).strftime("%Y-%m-%d")


class VisitReport(BaseModel):
    page: str
    event: str = "view"
    src: Optional[str] = None
    device: Optional[str] = None
    lang: Optional[str] = None
    secs: Optional[float] = None   # click: Zeit bis zum Klick, leave: Verweildauer


def _limited(request: Request) -> bool:
    key = request.client.host if request.client else "?"
    now = time.monotonic()
    hits = [t for t in _RATE[key] if now - t < 60]
    hits.append(now)
    _RATE[key] = hits
    if len(_RATE) > 5000:  # Speicher klein halten
        _RATE.clear()
    return len(hits) > RATE_MAX


@api_router.post("/visit")
async def report_visit(payload: VisitReport, request: Request):
    """Anonymer Seitenbesuch (ohne Login). Unbekannte Werte werden verworfen."""
    if payload.page not in VISIT_PAGES or payload.event not in VISIT_EVENTS:
        raise HTTPException(status_code=400, detail="Ungültig")
    if _limited(request):
        return {"ok": True}
    p = payload.page
    inc: dict = {}
    if payload.event == "view":
        inc[f"views.{p}"] = 1
        inc[f"src.{payload.src if payload.src in VISIT_SOURCES else 'other'}"] = 1
        inc[f"device.{payload.device if payload.device in VISIT_DEVICES else 'other'}"] = 1
        inc[f"lang.{payload.lang if payload.lang in VISIT_LANGS else 'other'}"] = 1
    elif payload.event == "click":
        inc[f"clicks.{p}"] = 1
        if payload.secs is not None and 0 <= payload.secs <= MAX_SECS:
            inc["click_secs"] = round(payload.secs, 1)
            inc["click_n"] = 1
    else:  # leave
        if payload.secs is None or not (0 < payload.secs <= MAX_SECS):
            return {"ok": True}
        inc[f"stay_secs.{p}"] = round(payload.secs, 1)
        inc[f"stay_n.{p}"] = 1
    await db.visits.update_one({"day": _day(datetime.now(timezone.utc))}, {"$inc": inc}, upsert=True)
    return {"ok": True}


def _parse(ts) -> Optional[datetime]:
    if not ts:
        return None
    if isinstance(ts, datetime):
        return ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
    try:
        d = datetime.fromisoformat(str(ts))
        return d if d.tzinfo else d.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


def _has_values(entry: dict) -> bool:
    if any(float(v or 0) > 0 for v in (entry.get("values") or {}).values() if isinstance(v, (int, float))):
        return True
    return any(float(v or 0) > 0 for d in (entry.get("days") or {}).values() for v in (d or {}).values() if isinstance(v, (int, float)))


@api_router.get("/admin/insights")
async def admin_insights(days: int = 30, user: User = Depends(get_current_user)):
    if not is_admin(user):
        raise HTTPException(status_code=403, detail="Nur für den Betreiber")
    days = max(1, min(days, 365))
    now = datetime.now(timezone.utc)
    first_day = _day(now - timedelta(days=days - 1))
    since = now - timedelta(days=days)

    visits = {v["day"]: v for v in await db.visits.find({"day": {"$gte": first_day}}, {"_id": 0}).to_list(400)}
    users = await db.users.find({}, {"_id": 0, "picture": 0, "email": 0}).to_list(100000)
    new_users = [u for u in users if (_parse(u.get("created_at")) or now) >= since]
    new_ids = [u["user_id"] for u in new_users]

    entries = await db.progress_entries.find({"user_id": {"$in": new_ids}}, {"_id": 0}).to_list(100000)
    by_user = defaultdict(list)
    for e in entries:
        if _has_values(e):
            by_user[e["user_id"]].append(e)
    usage = await db.usage.find({"user_id": {"$in": new_ids}}, {"_id": 0}).to_list(100000)
    secs = defaultdict(float)
    weeks = defaultdict(set)
    for u in usage:
        secs[u["user_id"]] += sum(float(v or 0) for v in (u.get("pages") or {}).values())
        weeks[u["user_id"]].add(u.get("week"))
    goals = {g["user_id"]: g for g in await db.user_goals.find({"user_id": {"$in": new_ids}}, {"_id": 0, "user_id": 1, "exercises": 1}).to_list(100000)}
    pushed = {p["user_id"] for p in await db.push_subscriptions.find({"user_id": {"$in": new_ids}}, {"_id": 0, "user_id": 1}).to_list(100000)}

    # Tagesreihe (Trichter)
    signups_by_day = defaultdict(int)
    active_by_day = defaultdict(int)
    for u in new_users:
        d = _day(_parse(u.get("created_at")) or now)
        signups_by_day[d] += 1
        if by_user.get(u["user_id"]):
            active_by_day[d] += 1
    series = []
    totals = {"views": defaultdict(int), "clicks": 0, "signups": len(new_users), "activated": 0,
              "src": defaultdict(int), "device": defaultdict(int), "lang": defaultdict(int)}
    click_secs = click_n = stay_secs = stay_n = 0.0
    for i in range(days):
        d = _day(now - timedelta(days=days - 1 - i))
        v = visits.get(d, {})
        views = v.get("views") or {}
        clicks = sum((v.get("clicks") or {}).values())
        series.append({"day": d, "views": views.get("login", 0) + views.get("join", 0), "clicks": clicks,
                       "signups": signups_by_day.get(d, 0), "activated": active_by_day.get(d, 0)})
        for k, n in views.items():
            totals["views"][k] += n
        totals["clicks"] += clicks
        for key in ("src", "device", "lang"):
            for k, n in (v.get(key) or {}).items():
                totals[key][k] += n
        click_secs += v.get("click_secs", 0)
        click_n += v.get("click_n", 0)
        stay_secs += (v.get("stay_secs") or {}).get("login", 0)
        stay_n += (v.get("stay_n") or {}).get("login", 0)
    totals["activated"] = sum(active_by_day.values())
    totals["avg_click_secs"] = round(click_secs / click_n, 1) if click_n else None
    totals["avg_login_stay_secs"] = round(stay_secs / stay_n, 1) if stay_n else None

    def last_seen(u):
        return _parse(u.get("last_seen"))

    people = []
    for u in sorted(new_users, key=lambda x: str(x.get("created_at")), reverse=True)[:200]:
        es = by_user.get(u["user_id"], [])
        first = min((_parse(e.get("updated_at")) for e in es if e.get("updated_at")), default=None)
        created = _parse(u.get("created_at"))
        ex = [e for e in (goals.get(u["user_id"], {}).get("exercises") or []) if not e.get("archived")]
        people.append({
            "name": u.get("name"), "handle": u.get("handle"), "created_at": u.get("created_at"),
            "language": u.get("language"), "tz": u.get("tz"),
            "last_seen": u.get("last_seen"),
            "first_entry_at": first.isoformat() if first else None,
            "minutes_to_first_entry": round((first - created).total_seconds() / 60) if first and created else None,
            "weeks_with_entries": len(es), "weeks_used": len(weeks.get(u["user_id"], ())),
            "minutes_in_app": round(secs.get(u["user_id"], 0) / 60),
            "exercises": len(ex), "friends": len(u.get("friends") or []),
            "tour_done": u.get("tour_step") == -1, "push": u["user_id"] in pushed,
        })

    active7 = sum(1 for u in users if (last_seen(u) or datetime.min.replace(tzinfo=timezone.utc)) >= now - timedelta(days=7))
    active1 = sum(1 for u in users if (last_seen(u) or datetime.min.replace(tzinfo=timezone.utc)) >= now - timedelta(days=1))
    return {
        "days": days, "series": series,
        "totals": {**totals, "views": dict(totals["views"]), "src": dict(totals["src"]),
                   "device": dict(totals["device"]), "lang": dict(totals["lang"])},
        "users_total": len(users), "active_1d": active1, "active_7d": active7,
        "new_users": people,
    }
