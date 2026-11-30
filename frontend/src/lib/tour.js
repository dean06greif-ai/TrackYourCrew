// Geführte Tour (Plan 4a): Schritte und Ereignisse.
// Die Seite meldet echte Aktionen per tourEvent("..."); die Tour geht weiter, wenn
// das Ereignis zum aktuellen Schritt passt. So bleibt der Rest des Codes unabhängig.
export const TOUR_EVENT = "tyc:tour";
// Umgekehrte Richtung: das Tutorial bittet einen Teil der Seite, etwas zu zeigen
// (z. B. die eigene Karte umdrehen), wenn man per Pfeil statt per Aktion weitergeht.
export const TOUR_NEED = "tyc:tour-need";

export function tourNeed(name) {
  try {
    window.dispatchEvent(new CustomEvent(TOUR_NEED, { detail: name }));
  } catch {
    /* egal */
  }
}

export function tourEvent(name) {
  try {
    window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: name }));
  } catch {
    /* sehr alte Browser: Tour geht dann eben per "Weiter" */
  }
}

// Schritte des Tutorials (Dean 2026-11-30: eine Runde durch die App, nichts erzwingen, kurz).
// id = Text-Schlüssel tour.<id>.title/.text, target = data-tour-Attribut (null = Karte mittig),
// page = Seite, auf der der Schritt spielt (die Tour wechselt selbst dorthin),
// needs = was die Seite öffnen soll, damit das Ziel sichtbar ist, demo = kleine Vorführung.
// Reihenfolge: erst das Dashboard, dann Übungen anlegen (Einstellungen), dann eintragen und Crew.
export const TOUR_STEPS = [
  { id: "welcome", target: null, page: "dashboard" },
  { id: "card", target: "my-card", page: "dashboard", needs: "card-front" },
  { id: "flip", target: "my-card", page: "dashboard", needs: "card-front", demo: "doubletap" },
  { id: "tools", target: "header-tools", page: "dashboard" },
  { id: "exercises", target: "settings-exercises", page: "settings" },
  { id: "log", target: "log-button", page: "dashboard", needs: "log-closed" },
  { id: "form", target: "log-form", page: "dashboard", needs: "log" },
  { id: "crew", target: "invite", page: "dashboard", needs: "crew" },
];

// Nur von Hand als erledigt merken, ob die eigene Karte schon einmal umgedreht wurde
// (für den dezenten Hinweis "Doppeltippen zum Umdrehen").
const FLIP_KEY = "tyc_flipped";
export function flipHintDone() {
  try {
    return window.localStorage.getItem(FLIP_KEY) === "1";
  } catch {
    return true;
  }
}
export function markFlipped() {
  try {
    window.localStorage.setItem(FLIP_KEY, "1");
  } catch {
    /* egal */
  }
}

// Abstände der Tour-Erklärkarte (Rahmen, Abstand zum Ziel, Rand).
export const TOUR_PAD = 2;
export const TOUR_GAP = 12;
export const TOUR_EDGE = 16;

// Wohin mit der Erklärkarte? Unter oder über das Ziel, am breiten Bildschirm daneben –
// nur wenn nichts davon passt, unten drüber (Dean 2026-11-30: das Fenster soll nichts verdecken).
export function placeCard(rect, card, vp) {
  const { w: cw, h: ch } = card;
  if (!rect) return { left: (vp.w - cw) / 2, top: Math.max(TOUR_EDGE, (vp.h - ch) / 2) };
  const centerLeft = Math.max(TOUR_EDGE, Math.min(rect.left + rect.width / 2 - cw / 2, vp.w - cw - TOUR_EDGE));
  const bottom = rect.top + rect.height;
  if (bottom + TOUR_PAD + TOUR_GAP + ch <= vp.h - TOUR_EDGE) return { left: centerLeft, top: bottom + TOUR_PAD + TOUR_GAP };
  if (rect.top - TOUR_PAD - TOUR_GAP - ch >= TOUR_EDGE) return { left: centerLeft, top: rect.top - TOUR_PAD - TOUR_GAP - ch };
  const sideTop = Math.max(TOUR_EDGE, Math.min(rect.top, vp.h - ch - TOUR_EDGE));
  if (rect.left + rect.width + TOUR_PAD + TOUR_GAP + cw <= vp.w - TOUR_EDGE) return { left: rect.left + rect.width + TOUR_PAD + TOUR_GAP, top: sideTop };
  if (rect.left - TOUR_PAD - TOUR_GAP - cw >= TOUR_EDGE) return { left: rect.left - TOUR_PAD - TOUR_GAP - cw, top: sideTop };
  return { left: (vp.w - cw) / 2, top: vp.h - ch - TOUR_EDGE };
}


// Überdeckt die Erklärkarte (an pos, Größe card) das Ziel rect?
export function overlaps(pos, card, rect) {
  return pos.left < rect.left + rect.width && pos.left + card.w > rect.left && pos.top < rect.top + rect.height && pos.top + card.h > rect.top;
}
