import { useEffect, useRef, useState } from "react";
import { Copy, DownloadSimple, LinkSimple, ShareNetwork, X } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useI18n } from "../i18n";
import { track } from "../lib/usage";
import { inviteLink, shareInvite } from "./CrewRequests";
import { paintWeek, weekRows, weekText } from "../lib/weekShare";

const action = "flex items-center justify-center gap-2 min-h-11 px-3 text-sm font-bold border border-[#444] hover:border-[#CCFF00]";
const primary = action + " bg-[#CCFF00] text-black disabled:opacity-40";

function Invite() {
  const { t, locale } = useI18n();
  const [inv, setInv] = useState(null);
  const [attempt, retry] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => {
    let alive = true;
    // Avoid creating two different codes on a StrictMode remount.
    const timer = setTimeout(() => {
      api.get("/me/invite").then(({ data }) => {
        if (alive) setInv(data);
      }).catch(() => { if (alive) setInv(false); });
    }, 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [attempt]);

  if (inv === false) return <div className="space-y-3">
    <p role="alert">{t("common.error")}</p>
    <button className={action} onClick={() => { setInv(null); retry(attempt + 1); }}>{t("common.retry")}</button>
  </div>;
  if (!inv) return <p role="status">…</p>;

  async function send(linkOnly) {
    if (Date.parse(inv.expires_at) <= Date.now()) { setInv(false); return; }
    setMessage("");
    const status = await shareInvite(inv.code, t, { linkOnly });
    if (status === "copied" || status === "shared") track("invite_shared");
    if (status === "copied") setMessage(t("crew.copied"));
    if (status === "failed") setMessage(t("common.copyFailed"));
  }
  return <>
    <p className="text-sm text-ink-2">{t("sharing.private")}</p>
    <div className="bg-black border border-[#303030] p-3">
      <code className="block break-all select-all text-sm text-[#CCFF00]" data-testid="private-link">{inviteLink(inv.code)}</code>
      <p className="mt-2 text-xs text-ink-2">{t("sharing.until", { date: new Date(inv.expires_at).toLocaleString(locale, {dateStyle:"medium", timeStyle:"short"}) })}</p>
    </div>
    <button className={primary} onClick={() => send(false)} data-testid="send-invite">
      <ShareNetwork size={18}/>{navigator.share ? t("crew.share") : t("sharing.copyInvite")}
    </button>
    <button className={action} onClick={() => send(true)} data-testid="copy-link"><Copy size={18}/>{t("sharing.copyLink")}</button>
    <p className="text-sm" role="status">{message}</p>
  </>;
}

function Results({ rows, week }) {
  const { t } = useI18n();
  const title = t("sharing.week", { week });
  const prompt = t("sharing.prompt");
  const canvas = useRef(null);
  const [excluded, setExcluded] = useState([]);
  const [file, setFile] = useState(null);
  const [message, setMessage] = useState("");
  const selected = rows.filter(r => !excluded.includes(r.key));
  const text = weekText(title, selected);
  useEffect(() => {
    let alive = true;
    const el = canvas.current;
    if (!el) return;
    document.fonts.ready.then(() => {
      if (!alive) return;
      paintWeek(el, title, rows.filter(r => !excluded.includes(r.key)), prompt);
      el.toBlob(blob => {
        if (alive && blob) setFile(new File([blob], "WeekUp-" + week + ".png", { type: "image/png" }));
      }, "image/png");
    });
    return () => { alive = false; };
  }, [rows, excluded, title, week, prompt]);

  function download() {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  async function share() {
    setMessage("");
    try {
      await navigator.share(navigator.canShare?.({ files: [file] }) ? { files: [file] } : { text });
    } catch (e) {
      if (e.name !== "AbortError") setMessage(t("common.error"));
    }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(text); setMessage(t("sharing.copied")); }
    catch { setMessage(t("common.copyFailed")); }
  }
  return <>
    <p className="text-sm text-ink-2">{t("sharing.preview")}</p>
    <div className="flex flex-wrap gap-2">
      {rows.map(r => <button key={r.key} aria-pressed={!excluded.includes(r.key)}
        className="px-3 py-2 border border-[#444] text-xs break-all aria-pressed:border-[#CCFF00] aria-pressed:text-[#CCFF00]"
        onClick={() => {
          setFile(null); setMessage("");
          setExcluded(excluded.includes(r.key) ? excluded.filter(k => k !== r.key) : [...excluded, r.key]);
        }}>{!excluded.includes(r.key) && "✓ "}{r.label}</button>)}
    </div>
    {selected.length ? <>
      <canvas ref={canvas} width="1080" height="1350" aria-label={text} role="img"
        className="mx-auto w-full max-w-[min(100%,36vh)] border border-[#333]" />
      {navigator.share && <button className={primary} disabled={!file} onClick={share} data-testid="share-week"><ShareNetwork size={18}/>{t("crew.share")}</button>}
      <button className={navigator.share ? action : primary} disabled={!file} onClick={download} data-testid="download-week"><DownloadSimple size={18}/>{t("sharing.download")}</button>
      <button className={action} onClick={copy} data-testid="copy-week"><Copy size={18}/>{t("sharing.copyText")}</button>
      <p role="status" className="text-sm">{message}</p>
    </> : <p role="status">{t("sharing.select")}</p>}
  </>;
}

export default function CrewShare({ me }) {
  const { t, locale } = useI18n();
  const dialog = useRef(null);
  const [mode, setMode] = useState(null);
  const rows = weekRows(me, locale);
  function open(type) {
    // Freeze the preview while live board updates arrive.
    setMode({ type, rows, week: me.week_number });
    dialog.current.showModal();
  }
  return <>
    <div className="flex flex-wrap gap-2 mb-5">
      <button className={action + " flex-auto text-[#CCFF00]"} onClick={() => open("invite")} data-testid="invite-crew">
        <LinkSimple size={18} weight="bold"/>{t("sharing.invite")}
      </button>
      {rows.length > 0 && <button className={action + " flex-auto"} onClick={() => open("results")} data-testid="week-results">
        <ShareNetwork size={18}/>{t("sharing.results")}
      </button>}
    </div>
    <dialog ref={dialog} onClose={() => setMode(null)} aria-labelledby="crew-share-title"
      className="m-auto w-[min(92vw,420px)] max-h-[90dvh] overflow-y-auto overscroll-contain border border-[#333] bg-[#121212] p-0 text-white backdrop:bg-black/80">
      {mode && <div className="flex flex-col gap-3 p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 id="crew-share-title" className="font-anton text-2xl uppercase">{t(mode.type === "invite" ? "sharing.invite" : "sharing.results")}</h2>
          <button className="shrink-0 p-3" aria-label={t("common.close")} onClick={() => dialog.current.close()}><X size={20}/></button>
        </div>
        {mode.type === "invite" ? <Invite/> : <Results rows={mode.rows} week={mode.week}/>}
      </div>}
    </dialog>
  </>;
}
