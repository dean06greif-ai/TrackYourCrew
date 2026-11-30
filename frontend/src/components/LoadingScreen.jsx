import { useEffect, useState } from "react";
import { useI18n } from "../i18n";

// Gemeinsamer Ladebildschirm (Login-Prüfung + Dashboard). Der Text erscheint erst, wenn die Schrift
// Anton geladen ist – sonst zeigte der Browser kurz eine dünne Ersatzschrift und tauschte dann
// (Dean 2026-11-30: „zwei unterschiedliche Schriftarten“). Nach spätestens 3 s wird er trotzdem gezeigt.
let antonReady = typeof document !== "undefined" && !!document.fonts?.check?.("1em Anton");

export default function LoadingScreen({ testid }) {
  const { t } = useI18n();
  const [ready, setReady] = useState(antonReady);
  useEffect(() => {
    if (ready) return undefined;
    let alive = true;
    const show = () => { antonReady = true; if (alive) setReady(true); };
    const timer = setTimeout(show, 3000);
    try {
      document.fonts.load("1em Anton").then(show, show);
    } catch {
      show();
    }
    return () => { alive = false; clearTimeout(timer); };
  }, [ready]);
  return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center" data-testid={testid}>
      <p
        className="text-[#CCFF00] font-anton text-3xl tracking-widest animate-pulse uppercase"
        style={ready ? undefined : { visibility: "hidden" }}
      >
        {t("common.loading")}
      </p>
    </div>
  );
}
