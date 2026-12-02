import { PersonSimpleRun, PersonSimpleBike, PersonSimpleSwim, PersonSimpleHike, PersonSimpleWalk, PersonSimpleTaiChi, BoxingGlove } from "@phosphor-icons/react";

// Eigene Figuren im Stil der Phosphor-„PersonSimple“-Icons (Laufen, Rad, Wandern, Schwimmen):
// kräftige runde Linien, gefüllter Kopf, die Figur füllt das Feld (Dean 2026-11-30).
const Stroke = ({ children, size = 24 }) => (
  <svg viewBox="0 0 32 32" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
);
const Head = ({ x, y, r = 2.9 }) => <circle cx={x} cy={y} r={r} fill="currentColor" stroke="none" />;

// Liegestütz, seitlich (Kopf rechts), gestreckte Arme.
const PushupSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={26.5} y={11.5} />
    <polyline points="23,14 13,17.5 3.5,21" />
    <line x1="21.5" y1="14.6" x2="21.5" y2="24" />
    <line x1="3.5" y1="21" x2="3.5" y2="24" />
  </Stroke>
);

// Klimmzug: Stange, Arme im V, Kopf zwischen den Armen. Hände greifen über die Stange (kleine Hubbel, Dean 2026-12-01).
// 2026-12-03: Hände ragen weniger über die Stange, Körper höher (Arme wirken nicht so lang).
const PullupSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <line x1="3" y1="4" x2="29" y2="4" />
    <polyline points="8.8,2.7 12.4,12 16,13.5 19.6,12 23.2,2.7" />
    <Head x={16} y={8.4} />
    <line x1="16" y1="13.5" x2="16" y2="20.5" />
    <polyline points="16,20.5 13,27.5" />
    <polyline points="16,20.5 19,27.5" />
  </Stroke>
);

// Burpee (Dean 2026-12-03, Variante F1): Liegestütz halten (genau das Liegestütz-Icon, verkleinert) -> Pfeil -> Strecksprung.
const BurpeeSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <circle cx="15.1" cy="22.3" r="2" fill="currentColor" stroke="none" />
    <polyline points="13.15,23.7 7.65,25.6 2.4,27.55" strokeWidth="2.3" />
    <line x1="12.3" y1="24.05" x2="12.3" y2="29.2" strokeWidth="2.3" />
    <line x1="2.4" y1="27.55" x2="2.4" y2="29.2" strokeWidth="2.3" />
    <path d="M12.5 19 Q14.5 11 19.6 10.6" strokeWidth="1.9" />
    <polyline points="17.4,8.5 19.8,10.6 17.6,12.9" strokeWidth="1.9" />
    <line x1="22.6" y1="1.8" x2="23.3" y2="8.6" strokeWidth="2.3" />
    <line x1="27.4" y1="1.8" x2="26.7" y2="8.6" strokeWidth="2.3" />
    <circle cx="25" cy="6.4" r="2.1" fill="currentColor" stroke="none" />
    <line x1="25" y1="9.2" x2="25" y2="17" strokeWidth="2.3" />
    <line x1="25" y1="17" x2="23.3" y2="23" strokeWidth="2.3" />
    <line x1="25" y1="17" x2="26.7" y2="23" strokeWidth="2.3" />
  </Stroke>
);

// Kniebeuge, seitlich: Hüfte hinten, Oberschenkel waagrecht, Arme nach vorn.
const SquatSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    {/* Dean 2026-12-01 (Variante „D kurz“): tiefer, Oberkörper aufrechter, kurzer Fuß */}
    <Head x={17.2} y={4.6} />
    <line x1="8.5" y1="20" x2="15" y2="8.8" />
    <line x1="14.6" y1="10.6" x2="27" y2="10.6" />
    <polyline points="8.5,20 19.5,19 17,28.2 20.4,28.2" />
  </Stroke>
);

// Dips (Dean 2026-12-03): seitlich am Barren, Barren als waagrechte Stange mit zwei Füßen, Oberarm nach hinten,
// Unterarm senkrecht auf der Stange, Beine angewinkelt nach hinten.
const DipSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <line x1="4" y1="17" x2="28" y2="17" />
    <line x1="6.5" y1="17" x2="6.5" y2="29.5" />
    <line x1="25.5" y1="17" x2="25.5" y2="29.5" />
    <Head x={18.6} y={7.4} />
    <line x1="17.6" y1="10.8" x2="15.4" y2="20.4" />
    <polyline points="17,12.4 11.8,13.4 14.2,17" />
    <polyline points="15.4,20.4 17.6,25 13.2,27.4" />
  </Stroke>
);

// Handstand: Hände unten, Kopf zwischen den Armen, Beine oben.
const HandstandSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <polyline points="8.5,29 13,19 19,19 23.5,29" />
    <Head x={16} y={23.5} r={2.6} />
    <line x1="16" y1="19.5" x2="16" y2="10" />
    <polyline points="16,10 12.5,3" />
    <polyline points="16,10 19.5,3" />
  </Stroke>
);

const BikeSvg = ({ size = 24 }) => (
  <PersonSimpleBike size={size} weight="bold" />
);

const SwimSvg = ({ size = 24 }) => (
  <PersonSimpleSwim size={size} weight="bold" />
);

const RunSvg = ({ size = 24 }) => (
  <PersonSimpleRun size={size} weight="bold" />
);

// ============ Weitere eigene Figuren (gleicher Stil) ============

// Sit-up / Bauch: aufgerichteter Oberkörper, Knie angewinkelt, Arme zu den Knien.
const SitupSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={6.5} y={10} />
    <line x1="8.5" y1="13.5" x2="14.5" y2="22" />
    <line x1="10" y1="15.5" x2="18" y2="17" />
    <polyline points="14.5,22 21.5,14 26.5,22" />
    <line x1="12" y1="25" x2="29" y2="25" />
  </Stroke>
);

// Sprung / Hampelmann: Arme und Beine gespreizt (Seilspringen, Burpees, HIIT).
const JumpSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={16} y={5} />
    <line x1="16" y1="8.5" x2="16" y2="18" />
    <polyline points="8,3.5 16,11 24,3.5" />
    <polyline points="9,28.5 16,18 23,28.5" />
  </Stroke>
);

const WalkSvg = ({ size = 24 }) => (
  <PersonSimpleWalk size={size} weight="bold" />
);

const HikeSvg = ({ size = 24 }) => (
  <PersonSimpleHike size={size} weight="bold" />
);

const YogaSvg = ({ size = 24 }) => (
  <PersonSimpleTaiChi size={size} weight="bold" />
);

const BoxSvg = ({ size = 24 }) => (
  <BoxingGlove size={size} weight="bold" />
);

// Unterarmstütz, seitlich (Kopf links), Unterarm auf dem Boden.
const PlankSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={5.5} y={12.5} />
    <line x1="8.5" y1="14" x2="28" y2="19.5" />
    <polyline points="10.5,14.6 10.5,21.5 5,21.5" />
    <line x1="28" y1="19.5" x2="28" y2="22.5" />
  </Stroke>
);

// Rudern am Ergometer: sitzend, leicht zurückgelehnt, Griff zur Brust.
const RowSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={6.5} y={8} />
    <line x1="7.5" y1="11.5" x2="10" y2="21" />
    <polyline points="10,21 16.5,17 22,21" />
    <polyline points="8.5,14 12.5,17.5 15.5,16.5" />
    <line x1="15.5" y1="16.5" x2="24" y2="16.5" strokeDasharray="2 2.2" strokeWidth="1.8" />
    <circle cx="26.5" cy="18" r="3" />
    <line x1="3" y1="25.5" x2="29" y2="25.5" />
  </Stroke>
);

// Klettern: von hinten an der Wand, Hände und Füße an Griffen.
const ClimbSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <g fill="currentColor" stroke="none">
      <rect x="5" y="2" width="5" height="2.8" rx="1.2" />
      <rect x="22.5" y="5" width="5" height="2.8" rx="1.2" />
      <rect x="23.5" y="24.5" width="5" height="2.8" rx="1.2" />
      <rect x="5" y="28" width="5" height="2.8" rx="1.2" />
    </g>
    <Head x={16} y={9.5} />
    <line x1="16" y1="13" x2="16" y2="20" />
    <polyline points="16,14 11,11.5 8,5.5" />
    <polyline points="16,14 21.5,12.5 24.5,8.5" />
    <polyline points="16,20 10.5,22.5 8,27" />
    <polyline points="16,20 22,18.5 25.5,23.5" />
  </Stroke>
);

// Treppensteigen: Figur auf Stufen.
const StairsSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <polyline points="3,29.5 10,29.5 10,24 17,24 17,18.5 24,18.5 24,13 29,13" strokeWidth="2.2" />
    <Head x={15.5} y={3.8} />
    <line x1="15" y1="7.3" x2="14" y2="13" />
    <polyline points="14,13 18,15 18.5,18.5" />
    <polyline points="14,13 11.5,18.5 11,24" />
    <polyline points="11.5,10.5 15,8.5 18,10.5" />
  </Stroke>
);

// Gym & Gewichte (Hantel): steht für alle Übungen mit Gewicht (Bankdrücken, Kreuzheben, Schulterdrücken …).
const GymSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <line x1="10" y1="16" x2="22" y2="16" />
    <rect x="5.5" y="9.5" width="4.5" height="13" rx="1.2" fill="currentColor" />
    <rect x="22" y="9.5" width="4.5" height="13" rx="1.2" fill="currentColor" />
    <line x1="2.5" y1="13" x2="2.5" y2="19" />
    <line x1="29.5" y1="13" x2="29.5" y2="19" />
  </Stroke>
);

// Kettlebell: Griff oben, runde Kugel mit flachem Boden.
const KettlebellSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <path d="M10 15.5 C9 9.5 11 5 16 5 C21 5 23 9.5 22 15.5" />
    <path d="M10.4 28 h11.2 a8.2 8.2 0 1 0 -11.2 0 Z" fill="currentColor" />
  </Stroke>
);

// ── Split-Tage für Aktivitäten (Dean 2026-11-30) ──
// Push Day (Dean 2026-12-03): Bankdrücken seitlich, liegt auf der Bank, Stange mit Scheibe über der Brust.
const PushDaySvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <circle cx="11" cy="7" r="4.2" fill="currentColor" stroke="none" />
    <line x1="11" y1="7" x2="11" y2="18.5" />
    <Head x={5.2} y={17.6} r={2.7} />
    <line x1="8" y1="18.5" x2="19" y2="18.5" />
    <polyline points="19,18.5 24,14.5 27.5,21" />
    <line x1="3" y1="22.3" x2="22" y2="22.3" />
    <line x1="6" y1="22.3" x2="6" y2="28.5" />
    <line x1="19" y1="22.3" x2="19" y2="28.5" />
  </Stroke>
);

// Pull Day (Dean 2026-12-03): Latzug seitlich, leicht zurückgelehnt, zieht eine breite Stange (schräg = breit) zur Brust;
// Pull Day (Dean 2026-12-03, nach Foto): Latzug seitlich, zurückgelehnt, Ellbogen zieht nach unten hinten,
// Hände vor dem Kinn, Seil fast senkrecht nach oben; Sitz und Knie-Polster als kleine Rolle.
const PullDaySvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <line x1="20.3" y1="1.2" x2="19.2" y2="9.4" strokeWidth="1.6" />
    <Head x={12.4} y={6.6} />
    <line x1="13.4" y1="10" x2="16.6" y2="20" />
    <polyline points="14,11.8 12.8,17 19,11" />
    <circle cx="19.2" cy="10.4" r="1.6" fill="currentColor" stroke="none" />
    <polyline points="16.6,20 24.6,19.6 24.6,27.8" />
    <circle cx="23" cy="16.7" r="1.5" strokeWidth="1.7" />
    <line x1="13.4" y1="22.8" x2="20.8" y2="22.8" strokeWidth="2" />
  </Stroke>
);

// Leg Day: von vorn, tiefe Hocke mit Knien nach außen. Langhantel liegt hinten auf den Schultern, durchgehende Stange,
// der Kopf sitzt tiefer davor (Dean 2026-12-03), damit es sich klar vom Push Day abhebt.
const LegDaySvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <line x1="4" y1="10.5" x2="28" y2="10.5" />
    <rect x="2" y="7.5" width="3.2" height="6" rx="1" fill="currentColor" />
    <rect x="26.8" y="7.5" width="3.2" height="6" rx="1" fill="currentColor" />
    <Head x={16} y={8} r={2.7} />
    <polyline points="10.5,10.5 12,15 16,13.5" />
    <polyline points="21.5,10.5 20,15 16,13.5" />
    <line x1="16" y1="11.5" x2="16" y2="19.5" />
    <polyline points="16,19.5 9.5,23 10,29" />
    <polyline points="16,19.5 22.5,23 22,29" />
  </Stroke>
);

// Oberkörper: von vorn, Doppel-Bizeps mit Bogen am Oberarm, Oberkörper als gefülltes V (Dean 2026-12-01).
const UpperSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={16} y={5.6} />
    <path d="M5.5,13.5 L7.5,6.5" />
    <path d="M26.5,13.5 L24.5,6.5" />
    <path d="M11,11.2 Q8,9 5.5,13.5" />
    <path d="M21,11.2 Q24,9 26.5,13.5" />
    <path d="M11,11.2 L21,11.2 L18,19 L14,19 Z" fill="currentColor" />
    <polyline points="14.5,19 13,28" />
    <polyline points="17.5,19 19,28" />
  </Stroke>
);

// Unterkörper: Ausfallschritt seitlich, Hände an der Hüfte.
const LowerSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={14.5} y={4.4} />
    <line x1="14.5" y1="8" x2="14.5" y2="17" />
    <polyline points="14.5,10.5 18,13 14.8,15" />
    <polyline points="14.5,17 22.5,18 22.5,27.5 26.5,27.5" />
    <polyline points="14.5,17 9.5,24.5 4.5,27.5" />
  </Stroke>
);

// Ganzkörper: von vorn, Arme und Beine weit (alles wird trainiert).
const FullBodySvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <Head x={16} y={5.5} />
    <line x1="16" y1="9" x2="16" y2="19" />
    <polyline points="4,10.5 16,12.5 28,10.5" />
    <polyline points="7,28.5 16,19 25,28.5" />
    <circle cx="16" cy="16" r="14" strokeWidth="1.6" strokeDasharray="2.5 3" />
  </Stroke>
);

// Sauna: Dampfwellen über einer Bank.
const SaunaSvg = ({ size = 24 }) => (
  <Stroke size={size}>
    <path d="M9 3.5c-2 2 2 4 0 6.5M16 3.5c-2 2 2 4 0 6.5M23 3.5c-2 2 2 4 0 6.5" />
    <line x1="4" y1="17" x2="28" y2="17" />
    <line x1="4" y1="23" x2="28" y2="23" />
    <line x1="7" y1="17" x2="7" y2="28.5" />
    <line x1="25" y1="17" x2="25" y2="28.5" />
  </Stroke>
);

// ============ Registry ============

// Reihenfolge = Reihenfolge in der Icon-Auswahl (Settings): erst die häufigsten.
const REGISTRY = {
  run: RunSvg,
  walk: WalkSvg,
  hike: HikeSvg,
  bike: BikeSvg,
  swim: SwimSvg,
  pushup: PushupSvg,
  dip: DipSvg,
  pullup: PullupSvg,
  squat: SquatSvg,
  situp: SitupSvg,
  plank: PlankSvg,
  handstand: HandstandSvg,
  jump: JumpSvg,
  burpee: BurpeeSvg,
  stairs: StairsSvg,
  row: RowSvg,
  climb: ClimbSvg,
  box: BoxSvg,
  yoga: YogaSvg,
  gym: GymSvg,
  kettlebell: KettlebellSvg,
  pushday: PushDaySvg,
  pullday: PullDaySvg,
  legday: LegDaySvg,
  upper: UpperSvg,
  lower: LowerSvg,
  fullbody: FullBodySvg,
  sauna: SaunaSvg,
};

// Alte Daten / ausgemistete Icons (2026-11-27, 2026-11-30): gespeicherte Übungen zeigen das ähnlichste verbleibende Icon.
const ALIASES = {
  sprint: "handstand",
  hspu: "handstand",
  legraise: "situp",
  jumprope: "jump",
  hollow: "situp",
  deadhang: "pullup",
  wallsit: "squat",
  mountainclimber: "plank",
  // 2026-11-30: weniger, dafür universelle Icons
  bench: "gym",
  deadlift: "gym",
  ohp: "gym",
  lunge: "lower",
};

export const ICON_KEYS = Object.keys(REGISTRY);

export default function ExerciseIcon({ icon = "pushup", size = 20, className = "" }) {
  const resolved = ALIASES[icon] || icon;
  const Cmp = REGISTRY[resolved] || REGISTRY.pushup;
  return <span className={className}><Cmp size={size} /></span>;
}