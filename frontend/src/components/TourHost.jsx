import { Suspense, useCallback, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { api } from "../lib/api";
import { TOUR_STEPS } from "../lib/tour";
import { GuidedTour } from "./lazyParts";

// Zeigt die Tour auf der Seite, auf der der aktuelle Schritt spielt (Dashboard oder Einstellungen),
// und wechselt beim Weiter/Zurück selbst die Seite. Fortschritt liegt am Konto (gilt auf allen Geräten).
export default function TourHost({ page, onNeed, ready = true, joinNotice }) {
  const { user, setUser } = useAuth();
  const navigate = useNavigate();
  const step = user?.tour_step;
  const active = !!user && user.onboarding_done !== false && Number.isInteger(step) && step >= 0;

  const save = useCallback((n) => {
    setUser((u) => (u ? { ...u, tour_step: n } : u));
    api.put("/me/tour", { step: n }).catch(() => {});
  }, [setUser]);

  // Alter Fortschritt aus der längeren Tour (mehr Schritte als heute): Tour gilt als erledigt.
  useEffect(() => {
    if (active && step >= TOUR_STEPS.length) save(-1);
  }, [active, step, save]);

  if (!active || !ready) return null;
  const cfg = TOUR_STEPS[step];
  if (!cfg || cfg.page !== page) return null;

  const go = (n) => {
    const target = TOUR_STEPS[n];
    save(n);
    if (target && target.page !== page) navigate(target.page === "settings" ? "/settings" : "/dashboard");
  };

  return (
    <Suspense fallback={null}>
      <GuidedTour step={step} onStep={go} onEnd={() => save(-1)} onNeed={onNeed} joinNotice={joinNotice} />
    </Suspense>
  );
}
