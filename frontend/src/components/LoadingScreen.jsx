import { useEffect, useState } from "react";
import { useI18n } from "../i18n";

// EIN Ladebildschirm für die ganze App (Dean 2026-11-30: „einer reicht“). Login-Prüfung und Dashboard
// (Board laden) melden sich mit useLoadingScreen(true) an; GlobalLoadingScreen liegt einmal in App.jsx
// und bleibt stehen, solange irgendwer lädt – ohne neu zu starten, wenn die eine Phase in die nächste
// übergeht. Der Text erscheint erst, wenn die Schrift Anton geladen ist (sonst kurz dünne Ersatzschrift),
// spätestens nach 3 s.
const holders = new Set();
const subs = new Set();
const emit = () => subs.forEach((f) => f());

export function useLoadingScreen(active) {
  useEffect(() => {
    if (!active) return undefined;
    const id = {};
    holders.add(id);
    emit();
    return () => { holders.delete(id); emit(); };
  }, [active]);
}

let antonReady = typeof document !== "undefined" && !!document.fonts?.check?.("1em Anton");

export function GlobalLoadingScreen() {
  const { t } = useI18n();
  const [shown, setShown] = useState(holders.size > 0);
  const [ready, setReady] = useState(antonReady);

  useEffect(() => {
    let hideTimer = null;
    const update = () => {
      if (holders.size > 0) {
        clearTimeout(hideTimer);
        hideTimer = null;
        setShown(true);
      } else if (!hideTimer) {
        // kurz warten: zwischen Login-Prüfung und Dashboard ist die Liste einen Moment leer
        hideTimer = setTimeout(() => { hideTimer = null; if (holders.size === 0) setShown(false); }, 120);
      }
    };
    subs.add(update);
    update();
    return () => { subs.delete(update); clearTimeout(hideTimer); };
  }, []);

  useEffect(() => {
    if (ready || !shown) return undefined;
    let alive = true;
    const show = () => { antonReady = true; if (alive) setReady(true); };
    const timer = setTimeout(show, 3000);
    try {
      document.fonts.load("1em Anton").then(show, show);
    } catch {
      show();
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [ready, shown]);

  if (!shown) return null;
  return (
    <div className="fixed inset-0 z-[90] bg-[#0A0A0A] flex items-center justify-center" data-testid="app-loading">
      <p
        className="text-[#CCFF00] font-anton text-3xl tracking-widest animate-pulse uppercase"
        style={ready ? undefined : { visibility: "hidden" }}
      >
        {t("common.loading")}
      </p>
    </div>
  );
}

// Platzhalter an der Stelle der Seite: meldet „lädt“ an, zeichnet selbst nur den dunklen Hintergrund.
export default function LoadingScreen({ testid }) {
  useLoadingScreen(true);
  return <div className="min-h-screen bg-[#0A0A0A]" data-testid={testid} />;
}
