"""Render (Free) legt den Server nach 15 Min. ohne Besuch schlafen (Dean 2026-11-29).

Der Server ruft deshalb tagsüber alle 10 Minuten seine eigene öffentliche Adresse auf
(RENDER_EXTERNAL_URL setzt Render selbst; lokal/Tests ist sie leer -> nichts passiert).
Nachts darf er schlafen: Die Gratis-Stunden (750/Monat) reichen sonst nur knapp für EINEN Dienst.
Abschalten: Umgebungsvariable KEEP_AWAKE=0. Schläft er doch (Neustart, Nacht), weckt ihn der erste Besuch.

Teil von server.py."""
import asyncio
import os
from datetime import datetime, timezone
from typing import Optional
from zoneinfo import ZoneInfo

import httpx

from core import logger

ZONE = ZoneInfo("Europe/Berlin")
EVERY_S = 10 * 60
# wach von 6:00 bis 0:20 (Berlin) – so geht auch der Wochenbericht montags um 0:00 noch raus
AWAKE_FROM = (6, 0)
SLEEP_FROM = (0, 20)


def keep_awake_url() -> Optional[str]:
    if os.environ.get("KEEP_AWAKE", "1").strip() == "0":
        return None
    base = os.environ.get("RENDER_EXTERNAL_URL", "").strip().rstrip("/")
    return f"{base}/api/health" if base else None


def keep_awake_due(now: datetime) -> bool:
    local = now.astimezone(ZONE)
    t = (local.hour, local.minute)
    return t >= AWAKE_FROM or t < SLEEP_FROM


async def keep_awake_loop(url: str):
    while True:
        await asyncio.sleep(EVERY_S)
        if not keep_awake_due(datetime.now(timezone.utc)):
            continue
        try:
            async with httpx.AsyncClient(timeout=20.0) as hc:
                await hc.get(url)
        except Exception as e:
            logger.warning(f"keep awake: {type(e).__name__}")
