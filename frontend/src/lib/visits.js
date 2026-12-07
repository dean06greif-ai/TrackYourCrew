// Anonyme Besucherzählung ohne Login (Dean 2026-12-02): nur Summen je Tag auf dem eigenen Server
// (Seite, Herkunft, Gerät, Sprache, Zeit bis zum Login-Klick, Verweildauer). Nichts wird im Browser
// gespeichert, keine ID, keine IP -> kein Cookie-Banner nötig. Auswertung: Seite /admin (backend/admin.py).
// Nicht gezählt (Dean 2026-12-07, eigener PC verfälschte die Zahlen): lokaler Testbetrieb und Geräte, auf denen
// schon jemand eingeloggt war (Token oder Merker "tyc_member", gesetzt in api.js tokenStore.set).
import { API } from "./api";

const sent = new Set();

function send(body) {
  try {
    fetch(`${API}/visit`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => {});
  } catch { /* egal */ }
}

export function sourceOf(search = window.location.search, referrer = document.referrer, page = "login") {
  if (page === "join") return "invite";
  const q = new URLSearchParams(search);
  const tag = (q.get("utm_source") || q.get("ref") || q.get("src") || "").toLowerCase();
  let host = "";
  try { host = referrer ? new URL(referrer).hostname.toLowerCase() : ""; } catch { host = ""; }
  const probe = `${tag} ${host}`;
  if (/tiktok/.test(probe)) return "tiktok";
  if (/youtube|youtu\.be/.test(probe)) return "youtube";
  if (/instagram|\big\b/.test(probe)) return "instagram";
  if (/facebook|\bfb\b|fb\.com/.test(probe)) return "facebook";
  if (/whatsapp|wa\.me/.test(probe)) return "whatsapp";
  if (/google/.test(probe)) return "google";
  if (!tag && (!host || host === window.location.hostname)) return "direct";
  return "other";
}

export function deviceOf(ua = navigator.userAgent) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Android/.test(ua)) return "android";
  if (/Windows|Macintosh|Linux|CrOS/.test(ua)) return "desktop";
  return "other";
}

const langOf = () => {
  const l = (navigator.language || "").slice(0, 2).toLowerCase();
  return ["de", "en", "es", "fr"].includes(l) ? l : "other";
};

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|.*\.localhost|.*\.test)$/;

export function isOwnDevice(host = window.location.hostname, store = window.localStorage) {
  if (LOCAL.test(host)) return true;
  try {
    return !!(store.getItem("tyc_member") || store.getItem("tracker_session_token"));
  } catch { return false; }
}

// Einmal je Seitenaufruf: Besuch zählen und beim Verlassen die Verweildauer schicken.
// Gibt eine Funktion zurück, die den Login-Klick meldet.
export function trackVisit(page) {
  const t0 = Date.now();
  if (isOwnDevice()) return () => {};
  if (!sent.has(page)) {
    sent.add(page);
    send({ page, event: "view", src: sourceOf(undefined, undefined, page), device: deviceOf(), lang: langOf() });
    let left = false;
    const leave = () => {
      if (left) return;
      left = true;
      send({ page, event: "leave", secs: Math.min(3600, (Date.now() - t0) / 1000) });
    };
    window.addEventListener("pagehide", leave, { once: true });
    document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") leave(); });
  }
  let clicked = false;
  return () => {
    if (clicked) return;
    clicked = true;
    send({ page, event: "click", secs: Math.min(3600, (Date.now() - t0) / 1000) });
  };
}
