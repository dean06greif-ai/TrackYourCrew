"""Spracherkennung über den Server (Dean 2026-11-29).

Am iPhone (iOS 27) hört die Spracherkennung des Browsers nur einmal pro Seitenaufruf. Eine eigene Aufnahme
klappt dagegen beliebig oft. Das Frontend nimmt dort selbst auf und schickt die Aufnahme hierher; wir reichen
sie an Groq (Whisper, kostenloses Kontingent) weiter und geben nur den Text zurück.

Datensparsam: Die Aufnahme wird nicht gespeichert, auch nicht in Logs. Gezählt wird nur, wie oft (je Nutzer
und Tag), damit das Gratis-Kontingent reicht. Ohne GROQ_API_KEY ist die Funktion aus.

Teil von server.py."""
import logging
import os
from datetime import datetime, timezone

import httpx
from fastapi import Depends, HTTPException, Request

from core import User, api_router, db, get_current_user

GROQ_API_KEY = os.environ.get("GROQ_API_KEY", "")
GROQ_MODEL = os.environ.get("GROQ_STT_MODEL", "whisper-large-v3-turbo")
GROQ_URL = "https://api.groq.com/openai/v1/audio/transcriptions"
VOICE_USER_DAILY = 80     # je Nutzer und Tag
VOICE_TOTAL_DAILY = 1800  # alle zusammen (Groq gratis: ~2000 Anfragen am Tag)
MAX_AUDIO_BYTES = 2_000_000
MIN_AUDIO_BYTES = 1_000
LANGS = {"de", "en", "es", "fr"}
EXTENSIONS = {"audio/mp4": "m4a", "audio/aac": "m4a", "audio/webm": "webm", "audio/ogg": "ogg", "audio/wav": "wav", "audio/mpeg": "mp3"}

log = logging.getLogger(__name__)


def _day() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%d")


async def _count(key: str) -> int:
    doc = await db.voice_usage.find_one_and_update(
        {"_id": key}, {"$inc": {"n": 1}, "$setOnInsert": {"day": _day()}}, upsert=True, return_document=True)
    return int((doc or {}).get("n", 1))


async def _hint(user_id: str) -> str:
    """Namen der eigenen Übungen als Hinweis für Whisper („Klimmzüge“, „Push Day“ …)."""
    g = await db.user_goals.find_one({"user_id": user_id}, {"_id": 0, "exercises": 1}) or {}
    names = [str(e.get("name") or "").strip() for e in g.get("exercises") or []]
    names = [n for n in names if n][:12]
    return ", ".join(names)[:400]


@api_router.get("/voice/server")
async def voice_server_status(user: User = Depends(get_current_user)):
    return {"available": bool(GROQ_API_KEY)}


@api_router.post("/voice/transcribe")
async def transcribe(request: Request, lang: str = "de", user: User = Depends(get_current_user)):
    if not GROQ_API_KEY:
        raise HTTPException(status_code=503, detail="Spracherkennung nicht eingerichtet")
    data = await request.body()
    if len(data) > MAX_AUDIO_BYTES:
        raise HTTPException(status_code=413, detail="Aufnahme zu lang")
    if len(data) < MIN_AUDIO_BYTES:
        return {"text": ""}
    day = _day()
    if await _count(f"{user.user_id}:{day}") > VOICE_USER_DAILY or await _count(f"all:{day}") > VOICE_TOTAL_DAILY:
        raise HTTPException(status_code=429, detail="Sprachlimit für heute erreicht")
    ctype = (request.headers.get("content-type") or "audio/mp4").split(";")[0].strip().lower()
    form = {"model": GROQ_MODEL, "response_format": "json", "temperature": "0"}
    if lang in LANGS:
        form["language"] = lang
    hint = await _hint(user.user_id)
    if hint:
        form["prompt"] = hint
    try:
        async with httpx.AsyncClient(timeout=20.0) as hc:
            r = await hc.post(
                GROQ_URL,
                headers={"Authorization": f"Bearer {GROQ_API_KEY}"},
                data=form,
                files={"file": (f"audio.{EXTENSIONS.get(ctype, 'm4a')}", data, ctype)},
            )
    except Exception as e:
        log.warning(f"Groq nicht erreichbar: {type(e).__name__}")
        raise HTTPException(status_code=502, detail="Spracherkennung gerade nicht erreichbar")
    if r.status_code == 429:
        raise HTTPException(status_code=429, detail="Sprachlimit für heute erreicht")
    if r.status_code != 200:
        log.warning(f"Groq antwortet {r.status_code}")
        raise HTTPException(status_code=502, detail="Spracherkennung gerade nicht erreichbar")
    text = str((r.json() or {}).get("text") or "").strip()
    # Whisper „hört“ in Stille gern den Hinweis oder Floskeln: das nicht als Eintrag durchreichen
    if hint and text.strip(" .").lower() == hint.lower():
        text = ""
    return {"text": text[:500]}
