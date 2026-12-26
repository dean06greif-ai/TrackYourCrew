import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { api } from "../lib/api";
import { pendingJoin, rememberJoin } from "../lib/pendingJoin";
import { useI18n } from "../i18n";

export function useCrewJoin(user, fetchFriends, fetchBoard) {
  const { t } = useI18n();
  const location = useLocation();
  const [notice, setNotice] = useState(null);
  const started = useRef(null);
  const join = useCallback(async () => {
    const handle = pendingJoin();
    if (!handle) return;
    setNotice({ key: "join.working" });
    try {
      const { data } = await api.post("/friends/join", { handle });
      if (pendingJoin() === handle) rememberJoin(null);
      setNotice({ key: "crew.joined", name: data.friend.name });
      fetchFriends();
      fetchBoard();
    } catch (e) {
      const status = e.response?.status;
      const retry = ![400, 404, 410].includes(status);
      if (!retry && pendingJoin() === handle) rememberJoin(null);
      setNotice({ key: retry ? "crew.addFailed" : status === 400 ? "join.self" : "join.invalid", retry });
    }
  }, [fetchFriends, fetchBoard]);

  useEffect(() => {
    if (!user || started.current === location.key) return;
    started.current = location.key;
    if (location.state?.joinError) setNotice({ key: location.state.joinError });
    else join();
  }, [user, location, join]);

  if (!notice) return null;
  const welcome = user?.tour_step === 0;
  return <div role="status" data-testid="join-notice" className={welcome ? "min-w-0" : "mx-auto max-w-7xl px-4 py-3 flex items-center gap-3 text-sm"}>
    <span className="min-w-0 break-words text-[#CCFF00]">{t(notice.key, { name: notice.name })}</span>
    {notice.retry && <button type="button" className="underline p-2" onClick={join}>{t("common.retry")}</button>}
    {(!welcome || notice.retry) && notice.key !== "join.working" &&
      <button type="button" aria-label={t("common.close")} className="ml-auto px-3 py-2" onClick={() => {
        if (notice.retry) rememberJoin(null);
        setNotice(null);
      }}>×</button>}
  </div>;
}
