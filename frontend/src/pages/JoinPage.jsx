import { useEffect } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import { useI18n } from "../i18n";
import { rememberJoin, validInvite } from "../lib/pendingJoin";

export default function JoinPage() {
  const { handle } = useParams();
  const { user } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();

  useEffect(() => {
    const saved = rememberJoin(handle);
    const joinError = !validInvite(handle) ? "join.invalid" : !saved ? "join.storage" : null;
    navigate(user ? "/dashboard" : "/", { replace: true, state: { joinError } });
  }, [handle, navigate, user]);
  return (
    <div className="min-h-screen bg-[#0A0A0A] flex items-center justify-center" data-testid="join-page">
      <div className="text-[#CCFF00] font-anton text-3xl tracking-widest animate-pulse">{t("join.working")}</div>
    </div>
  );
}
