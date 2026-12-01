// Betreiber-Insights (Dean 2026-12-02), nur für Admins (ADMIN_EMAILS), Text nur Deutsch wie /mikrotest.
// Trichter Besucher -> Login geklickt -> Account -> erste Eintragung, Tagesverlauf, Herkunft/Gerät/Sprache,
// Liste der neuen Accounts. Besucher sind nur anonym gezählt (lib/visits.js, backend/admin.py).
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft } from "@phosphor-icons/react";
import { api } from "../lib/api";
import { useAuth } from "../contexts/AuthContext";

const RANGES = [7, 30, 90];
const SRC = { tiktok: "TikTok", youtube: "YouTube", instagram: "Instagram", google: "Google", facebook: "Facebook", whatsapp: "WhatsApp", invite: "Einladungslink", direct: "Direkt / unbekannt", other: "Andere" };
const DEVICE = { iphone: "iPhone", android: "Android", desktop: "PC / Mac", other: "Andere" };
const LANG = { de: "Deutsch", en: "Englisch", es: "Spanisch", fr: "Französisch", other: "Andere" };

const pct = (a, b) => (b ? `${Math.round((a / b) * 100)} %` : "-");
const fmtSecs = (s) => (s == null ? "-" : s < 90 ? `${Math.round(s)} s` : `${(s / 60).toFixed(1).replace(".", ",")} min`);
const fmtDate = (iso) => {
  if (!iso) return "-";
  const d = new Date(iso);
  return d.toLocaleString("de-DE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
};
const ago = (iso) => {
  if (!iso) return "nie";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 2) return "gerade eben";
  if (m < 60) return `vor ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `vor ${h} h`;
  return `vor ${Math.round(h / 24)} Tagen`;
};
const fmtMin = (m) => (m == null ? "-" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`);

function Tile({ label, value, sub, accent }) {
  return (
    <div className="border border-[#222] bg-[#111] p-4">
      <p className="text-[10px] uppercase tracking-[0.25em] text-ink-3">{label}</p>
      <p className={`font-anton text-4xl leading-none mt-2 tabular-nums ${accent ? "text-[#CCFF00]" : "text-white"}`}>{value}</p>
      {sub && <p className="text-xs text-ink-2 mt-1.5">{sub}</p>}
    </div>
  );
}

function Funnel({ steps }) {
  const max = Math.max(1, ...steps.map((s) => s.n));
  return (
    <div className="space-y-2.5" data-testid="admin-funnel">
      {steps.map((s, i) => (
        <div key={s.label} title={`${s.label}: ${s.n}`}>
          <div className="flex items-baseline justify-between text-sm">
            <span className="text-ink-2">{s.label}</span>
            <span className="tabular-nums"><span className="font-anton text-lg text-white">{s.n}</span>
              {i > 0 && <span className="text-ink-3 text-xs ml-2">{pct(s.n, steps[i - 1].n)} vom Schritt davor</span>}</span>
          </div>
          <div className="h-2.5 bg-[#1A1A1A] mt-1"><div className="h-full bg-[#CCFF00] rounded-r-[4px]" style={{ width: `${(s.n / max) * 100}%` }} /></div>
        </div>
      ))}
    </div>
  );
}

function DayBars({ series, field, label }) {
  const max = Math.max(1, ...series.map((d) => d[field]));
  const total = series.reduce((a, d) => a + d[field], 0);
  return (
    <div>
      <div className="flex items-baseline justify-between mb-2">
        <p className="text-[10px] uppercase tracking-[0.25em] text-ink-3">{label} pro Tag</p>
        <p className="text-xs text-ink-2 tabular-nums">gesamt {total} · max {max}</p>
      </div>
      <div className="flex items-end gap-[2px] h-20 border-b border-[#2a2a2a]">
        {series.map((d) => (
          <div key={d.day} className="flex-1 h-full flex items-end group relative" title={`${d.day.slice(8, 10)}.${d.day.slice(5, 7)}.: ${d[field]}`}>
            <div className="w-full bg-[#CCFF00] group-hover:bg-white rounded-t-[3px] transition-colors" style={{ height: d[field] ? `${Math.max(4, (d[field] / max) * 100)}%` : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-ink-3 mt-1 tabular-nums">
        <span>{series[0] && `${series[0].day.slice(8, 10)}.${series[0].day.slice(5, 7)}.`}</span>
        <span>heute</span>
      </div>
    </div>
  );
}

function Breakdown({ title, data, names }) {
  const rows = Object.entries(data || {}).sort((a, b) => b[1] - a[1]);
  const total = rows.reduce((a, [, n]) => a + n, 0);
  return (
    <div className="border border-[#222] bg-[#111] p-4">
      <p className="text-[10px] uppercase tracking-[0.25em] text-ink-3 mb-3">{title}</p>
      {rows.length === 0 ? <p className="text-sm text-ink-3">Noch keine Daten</p> : (
        <div className="space-y-2">
          {rows.map(([k, n]) => (
            <div key={k} title={`${names[k] || k}: ${n}`}>
              <div className="flex justify-between text-sm"><span className="text-ink-2">{names[k] || k}</span><span className="tabular-nums text-white">{n} <span className="text-ink-3 text-xs">{pct(n, total)}</span></span></div>
              <div className="h-1.5 bg-[#1A1A1A] mt-1"><div className="h-full bg-[#CCFF00]/80" style={{ width: `${(n / total) * 100}%` }} /></div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Person({ p }) {
  const active = p.weeks_with_entries > 0;
  return (
    <div className="border border-[#222] bg-[#111] p-4" data-testid="admin-person">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-anton text-xl tracking-tight truncate">{p.name} <span className="text-ink-3 font-sans text-xs tracking-widest">#{p.handle}</span></p>
          <p className="text-xs text-ink-2 mt-0.5">Account seit {fmtDate(p.created_at)} · {LANG[p.language] || p.language || "-"}{p.tz ? ` · ${p.tz}` : ""}</p>
        </div>
        <span className={`shrink-0 text-[10px] uppercase tracking-widest px-2 py-1 border ${active ? "border-[#CCFF00] text-[#CCFF00]" : "border-[#444] text-ink-3"}`}>{active ? "aktiv" : "noch nichts eingetragen"}</span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 mt-3 text-sm">
        <Fact k="Zuletzt da" v={ago(p.last_seen)} />
        <Fact k="Erste Eintragung" v={p.minutes_to_first_entry == null ? "-" : `nach ${fmtMin(p.minutes_to_first_entry)}`} />
        <Fact k="Zeit in der App" v={fmtMin(p.minutes_in_app)} />
        <Fact k="Wochen mit Einträgen" v={p.weeks_with_entries} />
        <Fact k="Übungen" v={p.exercises} />
        <Fact k="Freunde" v={p.friends} />
        <Fact k="Tour" v={p.tour_done ? "fertig" : "nicht fertig"} />
        <Fact k="Erinnerungen" v={p.push ? "an" : "aus"} />
      </div>
    </div>
  );
}
const Fact = ({ k, v }) => (
  <div><p className="text-[10px] uppercase tracking-widest text-ink-3">{k}</p><p className="text-white tabular-nums">{v}</p></div>
);

export default function Admin() {
  const { user } = useAuth();
  const [days, setDays] = useState(30);
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    if (!user?.is_admin) return;
    let alive = true;
    setErr(null);
    api.get(`/admin/insights?days=${days}`)
      .then(({ data: d }) => { if (alive) setData(d); })
      .catch((e) => { if (alive) setErr(e.response?.data?.detail || "Fehler beim Laden"); });
    return () => { alive = false; };
  }, [days, user?.is_admin]);

  if (!user?.is_admin) {
    return <div className="min-h-screen bg-[#0A0A0A] text-white flex items-center justify-center p-6"><p className="text-ink-2">Kein Zugriff. <Link to="/dashboard" className="text-[#CCFF00] underline">Zurück</Link></p></div>;
  }
  const t = data?.totals;
  const views = t ? (t.views.login || 0) + (t.views.join || 0) : 0;
  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white" data-testid="admin-page">
      <div className="max-w-5xl mx-auto px-4 md:px-8 py-6 md:py-10">
        <div className="flex items-center justify-between gap-4">
          <Link to="/settings" className="flex items-center gap-2 text-xs uppercase tracking-widest text-ink-2 hover:text-[#CCFF00]"><ArrowLeft size={16} /> Einstellungen</Link>
          <div className="flex gap-1" role="group" aria-label="Zeitraum">
            {RANGES.map((r) => (
              <button key={r} type="button" onClick={() => setDays(r)} data-testid={`admin-range-${r}`}
                className={`px-3 py-1.5 text-xs uppercase tracking-widest border ${days === r ? "border-[#CCFF00] text-[#CCFF00]" : "border-[#333] text-ink-2"}`}>{r} Tage</button>
            ))}
          </div>
        </div>
        <p className="text-[10px] uppercase tracking-[0.35em] text-[#CCFF00] mt-8">/ Nur für dich</p>
        <h1 className="font-anton text-5xl md:text-6xl uppercase leading-none mt-2">Insights</h1>
        <p className="text-sm text-ink-2 mt-2">Besucher ohne Account sind nur anonym gezählt (Summen je Tag). Zeiten in deiner Ortszeit.</p>

        {err && <p className="mt-6 text-[#FF3B30]">{err}</p>}
        {!data && !err && <p className="mt-6 text-ink-3">Lädt …</p>}
        {data && (<>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-8">
            <Tile label="Besucher Login-Seite" value={views} sub={t.views.join ? `davon ${t.views.join} über Einladung` : null} />
            <Tile label="Neue Accounts" value={t.signups} sub={`${pct(t.signups, views)} der Besucher`} accent />
            <Tile label="Aktiv (24 h / 7 Tage)" value={`${data.active_1d} / ${data.active_7d}`} sub={`von ${data.users_total} Nutzern gesamt`} />
            <Tile label="Bis zum Login-Klick" value={fmtSecs(t.avg_click_secs)} sub={`Ø auf der Login-Seite ${fmtSecs(t.avg_login_stay_secs)}`} />
          </div>

          <div className="grid md:grid-cols-2 gap-3 mt-3">
            <div className="border border-[#222] bg-[#111] p-4">
              <p className="text-[10px] uppercase tracking-[0.25em] text-ink-3 mb-3">Trichter · letzte {data.days} Tage</p>
              <Funnel steps={[
                { label: "Login-Seite besucht", n: views },
                { label: "Auf „Mit Google“ getippt", n: t.clicks },
                { label: "Account erstellt", n: t.signups },
                { label: "Etwas eingetragen", n: t.activated },
              ]} />
            </div>
            <div className="border border-[#222] bg-[#111] p-4 space-y-5">
              <DayBars series={data.series} field="views" label="Besucher" />
              <DayBars series={data.series} field="signups" label="Neue Accounts" />
            </div>
          </div>

          <div className="grid md:grid-cols-3 gap-3 mt-3">
            <Breakdown title="Herkunft" data={t.src} names={SRC} />
            <Breakdown title="Gerät" data={t.device} names={DEVICE} />
            <Breakdown title="Sprache des Browsers" data={t.lang} names={LANG} />
          </div>

          <h2 className="font-anton text-3xl uppercase mt-10">Neue Accounts <span className="text-ink-3 text-xl">{data.new_users.length}</span></h2>
          <div className="space-y-3 mt-4">
            {data.new_users.length === 0 ? <p className="text-ink-3 text-sm">In diesem Zeitraum keine neuen Accounts.</p>
              : data.new_users.map((p) => <Person key={p.handle + p.created_at} p={p} />)}
          </div>
        </>)}
      </div>
    </div>
  );
}
