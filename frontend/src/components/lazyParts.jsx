// Schnellerer Start (Dean 2026-11-29): selten gebrauchte Teile erst laden, wenn man sie öffnet.
// Kurz nach dem Start holt prefetchParts() sie im Leerlauf nach, damit sie sofort aufgehen und auch
// offline da sind (der Service-Worker speichert geladene Dateien).
import { Suspense, lazy, useState } from "react";

const loaders = {
  Ranking: () => import("./Ranking"),
  Insights: () => import("./Insights"),
  GuidedTour: () => import("./GuidedTour"),
  Workout: () => import("./Workout"),
  FeedbackDialog: () => import("./FeedbackDialog"),
  InstallSheet: () => import("./InstallSheet"),
  AdventCalendar: () => import("./AdventCalendar"),
};

export const Ranking = lazy(loaders.Ranking);
export const Insights = lazy(loaders.Insights);
export const GuidedTour = lazy(loaders.GuidedTour);
export const Workout = lazy(loaders.Workout);
export const FeedbackDialog = lazy(loaders.FeedbackDialog);
export const InstallSheet = lazy(loaders.InstallSheet);
export const AdventCalendar = lazy(loaders.AdventCalendar);

let prefetched = false;
export function prefetchParts() {
  if (prefetched || typeof window === "undefined") return;
  prefetched = true;
  const run = () => Object.values(loaders).forEach((load) => load().catch(() => {}));
  if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 5000 });
  else window.setTimeout(run, 2500);
}

// Erst einhängen, wenn gebraucht – danach eingehängt lassen (Schließen-Animationen bleiben)
export function LazyWhen({ when, children }) {
  const [used, setUsed] = useState(!!when);
  if (when && !used) setUsed(true);
  return used || when ? <Suspense fallback={null}>{children}</Suspense> : null;
}
