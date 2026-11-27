// Direkter Google-Login (Dean 2026-11-28): „Mit Google fortfahren“ geht sofort zu Google, ohne
// auf den (evtl. schlafenden) Server zu warten. Google leitet zurück auf /auth/callback der Website,
// die Website prüft den state selbst und tauscht den Code beim Server (POST /auth/google/exchange).
// Erst dann muss der Server wach sein – schläft er noch, zeigt AuthContext die Boot-Sequenz.
// Aktiv nur mit REACT_APP_GOOGLE_CLIENT_ID (sonst alter Weg über den Server).
import { api } from "./api";

const CLIENT_ID = import.meta.env.REACT_APP_GOOGLE_CLIENT_ID || "";
const KEY = "tyc_oauth";
export const CALLBACK_PATH = "/auth/callback";

export const directGoogleEnabled = () => !!CLIENT_ID;
const redirectUri = () => `${window.location.origin}${CALLBACK_PATH}`;

export function startGoogleLogin(lang) {
  const a = new Uint8Array(24);
  crypto.getRandomValues(a);
  const state = Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
  try { sessionStorage.setItem(KEY, JSON.stringify({ state, lang: lang || null, at: Date.now() })); } catch { /* egal */ }
  const p = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    access_type: "online",
    prompt: "select_account",
    include_granted_scopes: "true",
  });
  window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

// Auf /auth/callback: { code, lang } bei passendem state, { error } bei Fehler, sonst null.
// Nur einmal lesbar (state wird verbraucht).
let parsed;
export function readOAuthCallback() {
  if (parsed !== undefined) return parsed;
  parsed = null;
  if (typeof window === "undefined" || window.location.pathname !== CALLBACK_PATH) return parsed;
  const q = new URLSearchParams(window.location.search);
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem(KEY) || "null"); sessionStorage.removeItem(KEY); } catch { /* egal */ }
  window.history.replaceState({}, "", CALLBACK_PATH); // Code nicht in der Adresszeile lassen
  if (q.get("error")) parsed = { error: q.get("error") };
  else if (!q.get("code") || !saved || saved.state !== q.get("state")) parsed = { error: "invalid_state" };
  else parsed = { code: q.get("code"), lang: saved.lang };
  return parsed;
}

// Code gegen Sitzung tauschen – nur einmal, auch wenn React den Start doppelt ausführt
let exchanging = null;
export function exchangeCode(cb) {
  if (!exchanging) {
    exchanging = api.post("/auth/google/exchange", { code: cb.code, redirect_uri: redirectUri(), lang: cb.lang || undefined }, { timeout: 30000 })
      .then(({ data }) => data.token);
  }
  return exchanging;
}
