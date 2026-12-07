# WeekUp (früher TrackYourCrew) – Arbeitsgrundlage

> Seit 2026-12-06 heißt die Website **WeekUp**, Adresse **weekup.fit** (API api.weekup.fit). trackyourcrew.de leitet nur noch weiter, nirgends mehr nennen. Details: `docs/DEPLOYMENT.md` oben. Interne Namen (Render-Dienste, Repo, localStorage-Schlüssel `tyc_…`) bleiben.

Diese Datei zuerst lesen. Sie ersetzt das erneute Erkunden des Projekts.
Stand: 2026-11-24 (Ende Sitzung 1). Bei größeren Änderungen hier nachziehen.

## Was das ist
Fitness-Tracker-Website. Jeder Nutzer hat Übungen mit Wochenzielen, die pro Woche
um einen Prozentsatz steigen ("Progression", optional "Boost" +25 %). Die "Crew"
(Freunde, hinzugefügt über Name + 5-stelliges Handle) sieht sich gegenseitig auf
einem Board, live per WebSocket. Dazu Streaks, Ränge, All-Time-Ranking, Animationen, Sounds.
Leitidee seit der Überarbeitung (2026-11-24): "entspannt nebenbei" – nichts ist gesperrt,
alles anpassbar, Verfehlen wird nicht bestraft.
UI-Sprachen: Englisch (Standard), Deutsch, Spanisch, Französisch – nie Texte fest einbauen,
immer `t("…")` + Eintrag in allen vier Dateien. Design: dunkel, Neon (#CCFF00), Schrift Anton/Manrope.

## Spielregeln (so ist es gedacht)
- **Start:** neue Nutzer starten sofort mit den Standard-Übungen (Lauf 5 km, Liegestütze 150, Klimmzüge 20, +5 %).
  Kein eigener Einrichtungs-Dialog mehr (Dean 2026-11-30, `Onboarding.jsx` gelöscht): das Dashboard ruft
  `POST /me/onboarding` still mit `start: "now"` auf, danach kommt direkt die Tour. 0–7 Übungen (keine Pflicht-Übung, Dean 2026-12-01),
  alle jederzeit löschbar. Neue Übungen bekommen vom Server einen nie benutzten Schlüssel.
- **Progression** (`_compute_progression`, einzige Rechenstelle; die Einstellungen holen
  ihre Vorschau über `POST /goals/me/preview`): Ziel steigt je Woche um `progression_pct`
  (0–10 %, ab dieser Woche via `progression_overrides`). "Ziel jetzt" in den Einstellungen
  setzt `goal_overrides` ab dieser Woche (Vergangenheit bleibt). Startwert ist nur in der
  Startwoche der Übung änderbar. Rundung: km auf 0,1, sonst ganze Zahlen.
- **Verfehlt = eingefroren:** verfehlte Woche (0,5 % Toleranz) -> nächste Woche gleiches Ziel.
  Nach 4 verfehlten Wochen am Stück: Ziel x 0,9. Beides gilt erst ab `rules_from_week`
  (Update-Woche je Bestandsnutzer, neue Nutzer ab 1); davor die alte Rechnung.
- **Pausieren/Abschließen** (`POST /goals/me/exercises/{key}/status`): pausierte Wochen zählen
  nicht (kein Ziel, kein Verfehlen, keine Streak-Wirkung), danach geht es mit dem letzten
  Ziel weiter – mit Formverlust (`PAUSE_LOSS`: bis 2 Wo. 100 %, 3 Wo. 95 %, 4 Wo. 90 %, 5–6 Wo. 85 %, ab 7 Wo. 80 %;
  Bestandsnutzer erst ab `pause_loss_from_week`; Tabelle `components/PauseLossInfo.jsx`). Abgeschlossen = pausiert + `archived`: Historie bleibt, Freunde sehen sie auf
  der Kartenrückseite ("Archiv", `archived_exercises` im Board).
- **Alle pausieren** (`POST /goals/me/pause-all`, ersetzt Urlaub/Krank seit 2026-11-25): Knopf bei den pausierten Übungen,
  erst sichtbar, wenn eine pausiert ist. Alle Übungen dürfen pausiert sein (nur nicht alle abgeschlossen); Wochen ohne
  aktive Übung unterbrechen die Streak nicht; Board-Feld `all_paused`, Karte `PausedPanel`, Dashboard „Alle fortsetzen“.
- **Boost:** optional (Einstellung "Boost aktivieren", neue Nutzer: aus). 1× pro Woche. Seit 2026-11-30 (v3):
  doppelte eigene Steigerung statt der normalen (5 % -> 10 %), 0 %-Übungen nicht boostbar; alte Boosts (v1/v2) bleiben
  +25 %. Board-Feld `boost_pct`. Verfehlte Boost-Woche: Boost verfällt.
- **Varianten** (`POST /goals/me/exercises/{key}/upgrade`, leere Variante = zurück zur Grundübung): z. B. „Liegestütze · +10 kg“. Alte Übung wird
  abgeschlossen, Variante startet neu (Startwert-Vorschlag 60 %). Rang-Schwellen × Faktor
  (+5 kg 80 %, +10 kg 60 %, +20 kg 40 %, ab 30 kg 30 %, ohne Gewicht 60 %). Variante bestehender
  Übungen ändert sich nur über diesen Endpunkt.
- **Meilensteine** (`docs/MEILENSTEINE.md`): Frontend rechnet aus `all_time`, Server speichert Zeitpunkt
  (`POST /me/milestones`, `users.milestones`, erstes Melden still), Toast je Betrachter 1× (`seen-effects` Typ `milestone`).
- **Aktivitäten** (seit 2026-11-26, Feld `type: "activity"` an der Übung, `lib/activities.js`): z. B. „Gym 2× pro Woche“.
  Ziel = Mal pro Woche (1–7, `base_value`), Einheit „×“, erledigter Tag = Tageswert 1. Keine Steigerung, kein Abzug,
  kein Formverlust, kein Boost, keine Variante, kein Ziel-Vorschlag, kein Rang; eigene Obergrenze 7. Einstellungen:
  Umschalter Übungen/Aktivitäten + Glühbirne -> Ideen-Fenster (ACTIVITY_IDEAS / EXERCISE_IDEAS); Karte `card/ActivityRow.jsx` (7 Kästchen Mo–So, gefüllt = echter Tag aus `days`, Dean 2026-11-29); Eintragen `ActivityLog.jsx`
  (Tage abhaken); Sprache „heute war ich im Gym“. Ranking/Meilensteine/Prozent/Challenges/Radar/Insights nur Übungen.
- **Zeitzone (2026-11-27):** Frontend schickt `X-Timezone`, `get_current_user` merkt sie in `users.tz` + `user_goals.tz`;
  `_calc_week_number(sd, tz)` rechnet „heute“ in Ortszeit (Woche endet So 24:00 dort), Start-Montag bleibt UTC. Herausforderungen ebenso: `monday` + `tz` des Erstellers (`_this_monday(tz)`, `_week_end`, seit 2026-12-02).
- **Nutzungsstatistik + Wochenbericht (2026-11-27):** `lib/usage.js` (`track("…")`, Seitenzeit), `POST /api/usage`
  (nur Namen aus `usage.EVENTS`/`PAGES`, `db.usage` je Woche+Nutzer, 12 Monate), `backend/usage.py` schickt Montag 0:00 Berlin
  den Bericht der Vorwoche per Telegram (Schleife bei gesetztem TELEGRAM_*, sonst `POST /api/cron/weekly-report`).
- **Verhörer (de):** `HEARD_AS`/`SESSION` in voiceLog.js (auch einteilige Namen wie „Pull“, „Leg“), `pickTranscript` wählt den
  besten der 3 Browser-Vorschläge. iPhone (bei Dean jeder Browser + Home-Bildschirm-App): Erkennung hört nur EINMAL pro App-Start (iOS-Fehler, WebKit 225298; Deans Tests
  2026-11-29, Trick mit stummer Tonspur hilft nicht). `iosWebApp`/`spent` in voiceHub.js: kein tauber Neustart, später Hinweis `sw.err.ios-once`. Automatisches Neuladen und Unterfenster (iframe)
  ausprobiert und verworfen (Dean: nervt, hilft nur manchmal). Solange das Mikro an bleibt, hört es beliebig oft.
  **Lösung: Server-Erkennung** (`lib/voiceServer.js` + `backend/transcribe.py`): mit `GROQ_API_KEY` am iPhone VON ANFANG AN eigene Aufnahme (nach der iPhone-Erkennung liefert
  auch getUserMedia nur Stille – „erst iPhone, dann Groq“ war taub)
  (MediaRecorder ohne Filter, Satzende = 0,85 s Stille), `POST /api/voice/transcribe` -> Groq `whisper-large-v3` (gratis, Hinweis = Beispielsatz
  in App-Sprache + Übungsnamen, sonst rutscht Whisper in fremde Sprachen), nichts gespeichert, Zähler `db.voice_usage`
  (80/Nutzer/Tag, 1800 gesamt). Ohne Schlüssel bleibt es bei der Browser-Erkennung. Datenschutz nennt Groq. Mikrotest: nur noch „Mikro (3×)“ + „Groq“ (mit Zeiten).
  Echte Lösung nur über eigene Erkennung am Server (Kosten/Datenschutz – Dean entscheiden lassen). Testseite `/mikrotest` (`pages/MicTest.jsx`,
  Text nur Deutsch, Link bei den Mikro-Einstellungen; Wochenbericht zeigt Groq-Aufnahmen + Warnung nahe Limit).
- **Sprache Nachfrage + Lernen:** nur mit Zahl und plausiblen Kandidaten (`ambiguous` aus `parseVoiceLog`), Prüfen-Ansicht
  fragt „welche Übung?“; nach 2× gleicher Wahl gemerkt (`lib/voiceAlias.js`, localStorage `tyc_voice_alias`).
- **Sprache Aufzählungen:** „10 Klimmzüge, Liegestütze und HSPU“ (Zahl gilt für alle gleicher Art), mehrere Zahlen ohne „und“
  trennt `splitAmounts`; mehrere Aktivitäten in einem Satz („Push Pull und Leg Day“).
- **Sprache Tage:** Tageslisten („Freitag und Sonntag“), „jeden Tag“, Bereiche, „außer …“ (`daysIn`, nur bis heute; Menge je Tag).
- **Sprache smart (2026-11-29):** Teilwörter („Züge“ -> Klimmzüge, nur wenn eindeutig), „Handstand … Liegestütze“ = HSPU (ohne
  HSPU nichts raten), „Übung 2“/„erste Übung“/„rote Übung“/„Übung Rot“ (4 Sprachen, Nummer = Reihenfolge in den Einstellungen).
- **Sprache sammeln/korrigieren/Zahlen lernen (2026-12-05):** Sätze werden mit `appendSpeech` gesammelt („|“ trennt Sätze,
  Aufzählungs-Zahlen und Korrekturen gelten nur im eigenen Satz), ausgewertet erst bei Ruhe (`afterQuiet`/`voiceBusy` in voiceHub,
  wartet auch auf Groq). Prüfen-Ansicht hört weiter zu und nimmt neue Sätze dazu. Bloßes „nochmal/weiter/warte/trag ein“ wirft
  beim Eintragen nichts mehr weg (`stopwatchWins`). Selbstkorrektur `applyCorrections` („20 …, nein ich meinte 10“, 4 Sprachen,
  Schimpfwörter = schwach). Zahlen lernen `lib/voiceNumbers.js` (localStorage `tyc_voice_numbers`): Menge in der Prüfen-Ansicht
  antippen und ändern -> nach 2× gleich gilt z. B. „50“ als 15; Wort statt Zahl („zwanzisch Liegestütze“) -> Nachfrage „Wie viele?“,
  nach 2× gelernt; feste Verhörer `HEARD_NUM` (for=4 …) nur direkt vor Übung/Einheit. Tests `voiceCorrect.test.js`.
  Korrektur nach dem Eintragen (2026-12-06): `rememberVoice`/`recentVoice` (20 s) + `correctionDiff` -> nur der Unterschied
  („ne, nur 3“ nach 10 km = −7, `fix: true`, Rückmeldung „korrigiert auf“). „ne/doch/nur/only …“ schwach, andere Einheit = keine Korrektur.
  Anzeige überall der ganze Text: `heardLine` (voiceHub), offene Chrome-Stücke zusammen (`joinInterim`).
  Neuer Satz („|“) nur nach 2,5 s Pause (`SENTENCE_GAP_MS`), sonst Stücke desselben Satzes. Nackte Zahl („3“, „es waren 3“)
  bis 20 s nach einem Spracheintrag = Korrektur der letzten Übung, bei mehreren Übungen Nachfrage (`replace`).
  Runde 5 (2026-12-06): Stille-Frist (`useSilenceTimeout`) schaltet nicht ab, solange gesprochen/erkannt wird (`voiceBusy`);
  Groq-Antworten in Sprechreihenfolge (Warteschlange in voiceServer); `dropQuestion` entfernt ?/¿ aus allem Erkannten.
  Mikro aus nach dem Eintragen (Dean 2026-12-06): `micOffAfterEntry` (Dashboard onItems + VoiceLog applyNow) schaltet das Dashboard-Mikro
  ab, sobald Ruhe ist (`voiceBusy`, auch Chrome-Zwischenstücke < 0,8 s) und danach nichts mehr kam; sonst bleibt es an und nimmt den Satz mit.
  Nicht bei laufendem Workout/Stoppuhr. Ruhe vor dem Eintragen 2 s (`SILENCE_MS`). Korrektur danach: Mikro neu antippen (recentVoice 20 s).
- **Sprache löschen/keine:** „keine Liegestütze heute“ = Tag 0; „lösch alles von heute“ = alle Übungen Tag 0, immer über
  die Prüfen-Ansicht (`clear`); ganze Woche per Sprache abgelehnt (`refused: "week"`).
- **Streak:** aufeinanderfolgende Wochen, in denen alle aktiven Übungen und Aktivitäten geschafft sind.
- **Ränge F–S+** (`frontend/src/lib/ranks.js`, Tabelle `docs/RANG-TABELLE.md`): nur aus dem Serverwert `best_goals`
  (seit 2026-11-30 gedeckelt durch `rank_cap` = aktuelles Ziel bzw. Ziel nach der Pause -> Rang fällt bei Formverlust)
  (bester Wochenwert, gedeckelt aufs Wochenziel) -> auf allen Geräten gleich. Übungsart wird
  am Namen erkannt, Einheiten umgerechnet. Browser speichert nur "Rang-Up schon gezeigt". Pyramide (`PyramidPopup` in card/Rank.jsx, 2026-11-30): erreichte Stufen gefüllt,
  kommende gestrichelt, eigene Stufe mit Fortschrittsbalken + „DU · Wert“ (nur eigene Karte), darunter „noch X bis D“.
- **Workout-Modus (Intervall-Timer, 2026-11-26):** Symbol im Eintrage-Formular zwischen Zahnrad und Mikro, `components/Workout.jsx` (Logik `lib/workout.js`):
  Coach-Stimme + Sprache im Zahnrad (gleiche Einstellung wie Stoppuhr), Runden-/Pausen-Ansagen als Aufnahmen `wr*`/`wn*`/`wlast`/`wrestlast`/`wdone` (bis Runde 30).
  Vorlagen/Arbeit/Pause/Runden, Wdh. je Runde per Tippen oder Sprache, Zeit-Übungen zählen die Arbeitszeit selbst, Ende -> `applyVoiceItems`.
  Sperrbildschirm/Benachrichtigung (iOS + Android, Media Session): Runde/Phase/Balken, Play/Pause, Vor = nächste Phase, Zurück = Phase neu;
  ohne eigene Musik hält `public/sounds/silence.mp3` die Anzeige wach (Schalter „Sperrbildschirm“ im Zahnrad, `claim/restoreMediaSession` in musicPlayer).
  Live für die Crew: `PUT/DELETE /api/me/live` (nur im Speicher, `LIVE_TTL_S` 120 s, Lebenszeichen alle 45 s), Board-Feld `live`, WS `live_workout`.
- **Workout-Musik (2026-11-26):** 3 Mixe in `frontend/public/music/` (CC BY 4.0, Credits-Datei daneben), Kapitel je Lied in
  `playlists.json` (aus den Kapitelmarken + Credits erzeugt). Player `lib/musicPlayer.js` (ein `<audio>` für die ganze App,
  merkt sich Playlist/Stelle, Media Session, leiser bei „tyc:duck“), Oberfläche `components/MusicPlayer.jsx` (Symbol oben rechts,
  Wellen beim Spielen, Fenster schließt bei Scroll/Klick daneben). Credits des laufenden Lieds immer anzeigen (Lizenzpflicht).
  Service-Worker lässt /music/ und Range-Anfragen in Ruhe.
- **Eigene Musik nicht unterbrechen:** `lib/audioSession.js` (Safari ≥ iOS 17: „transient“ = andere Musik leiser während Coach/Ansagen).
  App-Musik (2026-12-06): Mikro an (`tyc:mic` aus voiceHub) pausiert sie, danach läuft sie weiter (nicht im Workout/bei laufender Stoppuhr);
  von außen angehalten (andere App) bleibt sie aus, bis man selbst Play drückt (`outside` in musicPlayer).
  Hintergrund: `quietInBackground()` (audioSession) = App versteckt und kein Training (`markTraining` von Workout/Stoppuhr) -> keine
  Effekte, Coach-Ansagen, Gerätestimme.
- **Herausforderung = Ready-Check (2026-11-26, Fristen 2026-11-29):** Einladung gilt 24 h (höchstens bis Wochenende);
  sobald sie in der sichtbaren App erscheint (`POST /challenges/{id}/seen`), laufen `CHALLENGE_ACCEPT_SECONDS` (60 s, +5 s Kulanz),
  danach `missed`; `expires_in`/`seen` im Challenge-Objekt. Push an Eingeladene mit eingeschalteten Erinnerungen. Fenster `components/ChallengeReadyCheck.jsx`
  (ablaufender Balken; Sound seit 2026-12-03 „Puls A“: Film-Herzschlag alle 1,3 s + dunkle Fläche, in den letzten Sekunden gleichmäßig und schneller, `challengePulse`/`heartLoop` in utils/soundEffects, alles erzeugt). Angenommen = verbindlich.
  Im Herausfordern-Dialog grüner Punkt = online.
  Seit 2026-12-01: kein Popup von selbst, erst Meldung unten (`challenge-notice`) bzw. „Öffnen“ in der Kachel, erst dann `seen` + 60 s.
  Annehmen nur mit derselben Übung (gleiches Icon, sonst gleiche Einheit; `lib/challengeMatch.js` + `accept_challenge`).
  Schalter „Herausforderungen erhalten“ (`/me/challenges-setting`, `users.accept_challenges`, Board `accepts_challenges`).
  Board `challenge_stats` {won,total} -> Rekorde „wins“/„winrate“ (ab 3)/„boosts“. Bereich einklappbar (`tyc_chal_closed`), Logo `VsIcon` (CardActions).
  Boost in den Einstellungen aus -> Boost dieser Woche fällt weg (`_drop_current_boost`).
- **Emojis + Herausfordern auf der Karte:** fremde Karten haben unten Sprechblasen-Knopf (`components/CardActions.jsx`)
  und „Herausfordern“; `POST /api/emoji`, Live-Event `emoji`, verpasste über `/me/emojis/unseen`, Animation `EmojiBurst`.
- **Prozent-Vergleiche:** nur echte Daten, je Übungsart erst ab `STATS_MIN_USERS` (50) Nutzern (`/me/stat-kinds`,
  `/me/percentiles`, `hooks/usePercentiles.js`); Werte rechnet der Server aus den Einträgen.
- **Ranking** (`Ranking.jsx`, Titel „Crew Ranking“ seit 2026-11-30, Reiter „Gesamt“ = Punkte für die Crew): All-Time-Summe je Übungsart in der Crew, aus Board-Daten. Reiter „Rekorde“ (`crewRecords` in lib/score.js): Serien,
  geschaffte/verfehlte Wochen (`streak.failed_weeks`), Erfolgsquote. Auswertung zeigt Aktivitäten (`activityStats`); Wochen-Diagramm „Deine Entwicklung“ entfernt (Dean 2026-11-30).
- **Betreiber-Insights (2026-12-02):** Seite `/admin` (`pages/Admin.jsx`, nur Deutsch, Link oben in den Einstellungen) nur für
  `ADMIN_EMAILS` (Env, Komma-Liste; `/auth/me` liefert dann `is_admin`). Besucher der Login-Seite anonym gezählt (`lib/visits.js`,
  `POST /api/visit`, `db.visits` Tagessummen; nicht gezählt: localhost und Geräte mit früherem Login, `isOwnDevice`, Merker `tyc_member`: Seite login/join, Herkunft, Gerät, Sprache, Zeit bis Klick, Verweildauer; nichts im
  Browser gespeichert). `GET /api/admin/insights` (`backend/admin.py`): Trichter, Tagesreihe, neue Accounts mit `users.last_seen`
  (alle 5 Min in `get_current_user`). Telegram bei jedem neuen Account (`_notify_signup` in core.py). Datenschutztext nennt es.
- **Direkter Google-Login (2026-11-28):** mit `REACT_APP_GOOGLE_CLIENT_ID` (+ Redirect-URI `<website>/auth/callback`)
  Website -> Google -> `/auth/callback` -> `POST /auth/google/exchange` (`lib/googleAuth.js`); ohne Variable alter Weg.
- **Tutorial (im Code „tour“, neu 2026-11-30):** reine Runde durch die App, nichts erzwingen, kurze motivierende Texte.
  8 Schritte in `lib/tour.js` (Begrüßung, Karte, Doppeltippen mit Finger-Vorführung, Kopfzeile, Übungen anlegen
  in den Einstellungen, Eintragen, Formular, Crew). `page` je Schritt: `components/TourHost.jsx` zeigt die Tour auf
  Dashboard bzw. Einstellungen und wechselt die Seite selbst. Ein weißer Rahmen, Erklärkarte per `placeCard`
  unter/über/neben dem Ziel. Ziele per `data-tour`-Attribut. Neustart in den Einstellungen.
- **App installieren (Plan 10):** `lib/install.js` (Regeln, localStorage `tyc_install`), `InstallSheet.jsx`;
  Hinweis von selbst nur, wo man installieren kann (iPhone: nur echtes Safari, Android: normaler Browser).
- **Offline (2026-11-26):** `public/sw.js` speichert die App-Dateien (Seite: erst Netz, `/assets/`: Cache), registriert
  nur im Produktions-Build (Test: `.claude/launch.json` `frontend-alt-prod`). `lib/offline.js`: Snapshots `tyc_off_me`/`tyc_off_board`,
  Postausgang `tyc_outbox` (je Woche ein ganzer Wochenstand + Basis), senden beim Start/online/alle 30 s (Web Lock, ein Tab);
  409 -> `alreadyApplied` (Antwort verloren) sonst `mergeDays` (eigene Änderung auf Server-Stand). Netzfehler loggen nie aus.
- **Crew/Freunde (Plan 4b):** Hinzufügen per Name + Code ist eine Anfrage, die der andere annimmt (optional
  „zurück hinzufügen“). Einladungslink `/join/CODE` verbindet sofort gegenseitig; CODE = 10 Zeichen aus `GET /me/invite`
  (`users.invite`, gilt `INVITE_DAYS` 7 Tage, danach 410; Link nur in den Einstellungen, Teilen nur Titel + URL wegen Vorschaubild). Freundschaft bleibt technisch
  einseitig (`users.friends`), Anfragen in `users.friend_requests_in`, Schalter `accept_friend_requests`.
- **Crew-Board:** Live-Events gehen nur an Betroffene (`_notify`/`_audience`), WebSocket nur
  mit Login. `week_completed` kommt beim Speichern von Fortschritt; "Woche verfehlt" erkennt
  das Frontend aus `missed_weeks` der Vorwoche. Animationen 1× pro Betrachter (`seen_effects`),
  der eigene Fail-Ton kommt mit der Animation nach dem ersten Antippen (Browser-Regel).
- **Erinnerungen (Plan 5):** Web Push nur am Handy (`backend/webpush.py`, `components/ReminderCard.jsx`, `public/sw.js`),
  `db.push_subscriptions`, `users.reminder`; Env `VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT`, optional `CRON_SECRET`.
  Testmodus erzeugt eigene Schlüssel. Telegram nur für den Admin: Feedback + Fehler (`_alert_admin`, gedrosselt).
- **Eintragen:** Wochensumme oder pro Tag (Mo–So), optional Live-Speichern, eigene Schrittweiten
  für die +/–-Knöpfe. **Per Sprache** (Mikro im Formular, `components/VoiceLog.jsx`, Erkennung `lib/voiceLog.js`):
  Übung/Zahl/Einheit/Tag in 4 Sprachen, Ende bei „das war’s“ oder 1,4 s Stille, Bestätigung, dann normales Speichern.
  Mikrofon-Funktionen pro Gerät abschaltbar (`lib/mic.js`, localStorage `tyc_mic`).
  **Eine** Erkennung für alles (`lib/voiceHub.js`: Abnehmer melden sich an, Füllwörter raus). Dashboard-Mikro neben
  „Fortschritt eintragen“ (`components/GlobalVoice.jsx`, 10 s Stille = aus) schaltet Formular- (30 s) und Stoppuhr-Mikro (60 s) mit;
  „starte die Stoppuhr (für X)“ -> Ereignis `tyc:sw`, sonst Rückfrage „Für welche Übung?“. „fertig“ trägt direkt ein,
  Einstellung „Erst bestätigen“ (localStorage `tyc_voice_confirm`) zeigt vorher die Prüfen-Ansicht.
- **Speichern:** Profil (Name/Bild) speichert automatisch 0,9 s nach der letzten Änderung (kein Knopf, Dean 2026-11-26); Schalter speichern sofort; Übungen per Leiste unten (Dean 2026-11-26: so lassen).
- **Sprachcoach (Stoppuhr):** Ansagen mit fester ID in `lib/coachClips.js`; KI-Stimmen als Pakete `<stimme>-<stil>`
  in `public/coach/<paket>/<lang>/` + `packs.json` (erzeugt mit `node tools/gen-coach-voice.mjs`, Deans 6 Stimmen, Standard `de,en`; `ash-beast` voreingestellt;
  harte Ansagen `coach.hard.*` in `<lang>-hart` bei Stilen hart/beast, Schalter „Hart“; Coach-Sprache wählbar, Standard App-Sprache;
  Probe `--probe [--styles]`; Schlüssel fragt das Skript verdeckt ab), Auswahl in der Stoppuhr, Abspielen `lib/coachAudio.js`;
  ohne Aufnahmen oder bei Wahl „Gerätestimme“ spricht das Gerät.

- **Nachladen (2026-11-29):** Ranking, Auswertung, Onboarding, Tour, Workout, Feedback, Install-Fenster über
  `components/lazyParts.jsx` (`LazyWhen`, `prefetchParts` im Leerlauf, damit offline weiter alles da ist).
- **Sprachdateien nachladen (2026-11-30):** nur Englisch fest im Paket, de/es/fr per `loadLang` (index.jsx lädt die aktuelle vor dem
  ersten Bild, `setLang` schaltet erst nach dem Laden um, Coach-Sprache via `useLangLoaded`). Bibliotheken in eigenen Paketen
  (`manualChunks` in vite.config.js: react, motion, icons, vendor) -> Hauptpaket 706 -> 344 KB.
- **Fitness-Adventskalender (2026-12-01):** nur im Dezember, schwebendes Geschenk rechts unter der Kopfzeile (`components/AdventGift.jsx`, Punkt = heutiges Türchen offen) -> `components/AdventCalendar.jsx`
  (Anordnung/Farben wie in den Advent-Videos, `lib/advent.js`), Backend `backend/advent.py` (`ADVENT_TASKS`, `db.advent`).
  Türchen von heute und früher gehen auf. Kalender und Fortschritt sind verbunden (2026-12-03): ein offenes Türchen zählt alle Tageswerte
  der passenden Übung (gleiches Icon) ab seinem Datum bis heute + Einträge nur im Türchen; „Eintragen“ im Türchen schreibt bei passender
  Übung einen normalen Eintrag von heute (auch beim Nachholen), sonst nur im Türchen. Abhaken erst ab Ziel, verpasst = doppelte Menge. Eingabe wie beim Fortschritt (− Zahl + Speichern, `POST /advent/{day}/set`, setzt den Stand, auch nach unten). Videos: `promo/advent/make_day.py` (Anleitung docs/ADVENT-CHALLENGE.md).
- **Rückgängig (2026-11-29):** Meldung nach Spracheintrag hat „Rückgängig“ (`undoVoiceRef` im Dashboard).

## Aufbau
```
backend/server.py            setzt die App zusammen + exportiert alle Namen weiter (Routen unter /api)
backend/core.py              Konfiguration, DB, App/Router, Modelle, Live-Verbindungen (_notify), Login-Helfer, Admin-Meldungen
backend/goals.py             Ziele + Progression (_compute_progression), Übungen, Pausen, Varianten, Boost
backend/social.py            Freunde/Anfragen, Emojis, Challenges
backend/routes_auth.py       Google-Login, Konto, Einstellungen, Profil, Daten-Export/Löschen
backend/board.py             Fortschritt, Crew-Board (_board_entry), Ziel-Vorschläge, Animationen, Meilensteine, Insights
backend/push.py, stats.py    Erinnerungen (Web Push) + WebSocket; Prozent-Vergleiche
backend/dev_server.py        Testmodus: Spiel-DB im Speicher + Test-Login (siehe unten)
backend/tests/               Offline-Tests (mongomock, kein Netz) – test_smoke.py, test_progression.py
backend/tests/legacy_emergent/  alte, nicht lauffähige Tests (nur Ideensammlung)
frontend/src/App.js          Routen: / (Login), /dashboard, /settings
frontend/src/lib/api.js      axios-Instanz, Token-Speicher, WebSocket-URL
frontend/src/contexts/AuthContext.jsx   Login-Zustand, Wake-Screen für Render-Kaltstart
frontend/src/pages/Dashboard.jsx (2000 Z.), Settings.jsx (1800 Z.), Login.jsx
frontend/src/components/UserCard.jsx  Karte (Vorder-/Rückseite drehen, Animationen); Teile in components/card/
  (MetricRow, Rank = Pyramide/Badge, RadarChart, RankUpToast, CardBack = Rückseite/Archiv/Meilensteine)
frontend/src/components/NumInput.jsx  Eingabefeld beim Eintragen (+/–, Schrittweiten, Stoppuhr)
frontend/src/components/Ranking.jsx, Onboarding.jsx, Insights.jsx
frontend/src/lib/ranks.js    Rang-Schwellen, Einheiten-Umrechnung, Varianten-Faktor (reine Funktionen)
frontend/src/lib/exercises.js Übungserkennung aus dem Namen (Art + Icon, 4 Sprachen), exerciseLabel()
frontend/src/lib/*.test.js   Vitest-Tests (laufen in tools/check.sh frontend)
frontend/vite.config.js      Vite (seit 2026-11-25 statt Create React App): Port aus PORT, Ausgabe build/, Env weiter REACT_APP_… (im Code import.meta.env)
frontend/src/components/IconPicker.jsx  Icon-Knopf mit Auswahl (Einstellungen)
  Icons (`ExerciseIcon.jsx`, 2026-11-30): 26 Stück (inkl. Split-Tage pushday/pullday/legday/upper/lower/fullbody, Erkennung in exercises.js vor den Standard-Übungen) im Stil der Phosphor-„PersonSimple“-Figuren (dick, gefüllter Kopf);
  Bankdrücken/Kreuzheben/Schulterdrücken -> „Gym & Gewichte“, Ausfallschritte -> Kniebeuge (ALIASES für alte Daten)
frontend/src/lib/milestones.js  Meilensteine + Crew-Ziele (reine Funktionen), hooks/useMilestones.js, components/MilestoneToast.jsx
tools/                       Hilfsskripte (siehe unten)
docs/BACKLOG.md              offene Punkte nach Priorität
docs/DEPLOYMENT.md           Render + Domain trackyourcrew.de + Google + Telegram, Schritt für Schritt
render.yaml                  Render-Blueprint (api.trackyourcrew.de + trackyourcrew.de)
frontend/src/i18n/           Sprachen (en Standard, de, es, fr), useI18n() -> t("schluessel")
backend/i18n_messages.py     Server-Meldungen + Standard-Übungsnamen je Sprache
docs/UMSETZUNGSPLAN.md       Runde 1 (umgesetzt): (Sperren/Tiers raus, Pausieren, Ranking)
docs/PLAN-RUNDE-2.md         **NÄCHSTE ARBEIT**: Ränge/Icons/Varianten, Tour, Verlauf, Lesbarkeit, Autosave, Leistung
```
Datenbank (MongoDB): `users`, `user_sessions`, `user_goals`, `progress_entries`,
`oauth_states`, `seen_effects`, `migrations`, `emojis` (Plan 12c, ersetzt `reactions`), `challenges` (Plan 12e), `push_subscriptions` (Plan 5), `voice_usage` (Zähler Server-Spracherkennung).

Auth: Google OAuth (Redirect-Flow über das Backend). Session-Token liegt als
HttpOnly-Cookie UND in localStorage (`tracker_session_token`, als Bearer-Header),
weil Frontend und Backend auf verschiedenen Domains laufen und Cross-Site-Cookies
oft blockiert werden.

Ziel-Deployment: `render.yaml` + `docs/DEPLOYMENT.md` (Website trackyourcrew.de, Backend api.trackyourcrew.de).
Wachhalten: `backend/keepawake.py` pingt auf Render (`RENDER_EXTERNAL_URL`) 6:00–0:20 Berlin alle 10 Min. sich selbst; aus mit `KEEP_AWAKE=0`.
Google/Teilen: Titel, Beschreibung, JSON-LD, OG-Tags in `frontend/index.html`, `public/robots.txt` + `sitemap.xml`.
Impressum/Datenschutz: `/impressum`, `/datenschutz` (`pages/Legal.jsx`, vor dem Login-Gate, Text nur Deutsch),
Betreiberdaten in `frontend/src/lib/legal.js` (Platzhalter bis Dean sie einträgt). Neuer Drittdienst -> Datenschutztext nachziehen.
Schriften lokal über `@fontsource` (kein Google Fonts, DSGVO).
Deployment bisher: Frontend als manuell hochgeladener Build auf Netlify
(trackyourfriends.netlify.app), Backend auf Render. Ziel: beides auf Render.
Es gibt zwei Render-Backends: der Live-Build nutzt `trackerapp-fr8f.onrender.com`,
die zuletzt genannte Backend-Konfiguration `tracker-07uz.onrender.com`. Klären, welches bleibt.
Lokal: `start-local.bat` (Backend :5000, Frontend :3000). `backend/.env` zeigt auf die
ECHTE Datenbank – lokale Änderungen sind live sichtbar.
Umgebungsvariablen: siehe `backend/.env.example` und `frontend/.env.example`.

## Werkzeuge (immer benutzen statt von Hand)
| Befehl | Zweck |
|---|---|
| `bash tools/check.sh [backend\|frontend]` | Lint + Tests + Build. Vor jeder Abgabe. Backend ~2 s, Frontend ~40 s |
| `python tools/outline.py <datei>` | Inhaltsverzeichnis einer großen Datei mit Zeilennummern |
| `python tools/outline.py backend/server.py --routes` | alle API-Routen |
| `python tools/outline.py <datei> --grep <text>` | Volltextsuche, zeigt je Treffer die umgebende Funktion |
| `bash tools/pack-src.sh` | Quellcode ohne node_modules/Secrets nach `.cache/src.tgz` packen |
| `start-local.bat` (Windows) | Website lokal starten, Backend + Frontend |
| `bash tools/container-setup.sh` | frische Linux-Umgebung vorbereiten (venv + npm ci) |
| Testmodus neben `start-local.bat`: in `.claude/launch.json` `backend-dev-alt` (5055) + `frontend-alt` (3055) | läuft parallel zum echten lokalen Server, ohne dessen Ports/DB (`DEV_PORT` im dev_server) |
| `backend\.venv\Scripts\python backend\dev_server.py` | **Testmodus** auf :5000 ohne echte DB. Login: `http://localhost:5000/api/dev/login?as=dean` (anton, mia, leo, neu). Zeitreise: `/api/dev/shift?days=7`. In `.claude/launch.json` als `backend-dev` |

## Arbeitsweise für Claude
1. Große Dateien nie komplett lesen. Erst `outline.py`, dann nur den Bereich.
2. Lokal unter Windows (Claude Code): Ordner `C:\Users\dean0\Desktop\Claude\Fit-Tracker`.
   Backend-Tests: `backend\.venv\Scripts\python -m pip install -r backend\requirements-dev.txt`
   (einmalig), dann `cd backend && .venv\Scripts\python -m pytest tests -q`.
   Frontend-Build: `cd frontend && npm run build`. `tools/check.sh` braucht Git Bash.
   `find`/`du` ohne Ausschluss von `node_modules` vermeiden (90.000 Dateien).
   Arbeit über die Cloud-Umgebung: `tools/pack-src.sh` -> `.cache/src.tgz` -> entpacken ->
   `tools/container-setup.sh` -> `tools/check.sh`.
3. Jede Backend-Änderung bekommt einen Test in `backend/tests/`. Fixtures:
   `client` (anonym), `auth` (eingeloggt), `make_user(name, handle=...)`, `db`.
   Werte/Funktionen in Tests ersetzen: `patch_everywhere(monkeypatch, "NAME", wert)` (wirkt in allen Modulen).
4. Bekannte, noch offene Fehler als IST-Zustand in einer Klasse `TestKnownIssues` festhalten.
   Wird einer behoben, schlägt der Test fehl -> auf das richtige Verhalten umstellen
   und den Punkt in `docs/BACKLOG.md` abhaken. (S3/S4/B1 sind behoben -> `TestSecurity`.)
5. Zum Ausprobieren im Browser immer den Testmodus nehmen, nie `start-local.bat` (echte DB).
6. Bei wichtigen Produktentscheidungen vorher kurz mit Dean abstimmen.
7. Nie Secrets lesen, ausgeben oder committen (`.env`, `.env.local`). Nur Schlüsselnamen.
8. Kein Push, kein Deployment, keine Änderung an Produktionsdaten ohne ausdrückliche Freigabe.
   Achtung: Push auf den Deploy-Branch löst bei Vercel/Render ein Live-Deployment aus.

## Aktueller Stand (2026-11-24)
- Lokal lauffähig: `start-local.bat` -> Backend :5000 (Python 3.15 in `backend\.venv`), Frontend :3000.
  Google-Login lokal eingerichtet (Weiterleitungs-URI in der Google Console eingetragen).
- Lokaler Code = neuester Stand (Frontend identisch mit Netlify-Live-Build, Backend neuer als GitHub).
- Überarbeitung laut `docs/UMSETZUNGSPLAN.md` umgesetzt (lokal committet, nicht deployt).
- Danach: 4 Sprachen, Feedback→Telegram, Render-Blueprint, optischer Feinschliff (alles lokal committet).
- **Als Nächstes: `docs/PLAN-RUNDE-2.md` abarbeiten** – oben steht „START HIER“. Punkte 1, 1e (ohne Prozent-Vergleiche), 3 und 4 ✅, weiter mit Punkt 5.
  Freigegebene Vorlagen: `docs/RANG-TABELLE.md`, `docs/MEILENSTEINE.md`; Figur-Skizzen in `docs/skizzen/`.
  Danach (nicht jetzt): Deploy/Git-Umzug, Promo (UMSETZUNGSPLAN 6.4–6.6), App-Release (6.7).
  Übersetzungen: neue Schlüssel in alle 4 Dateien `frontend/src/i18n/*.js`, Prüfung `python tools/check-i18n.py`
  (läuft auch in `tools/check.sh frontend`).
- Git-Umzug erledigt (2026-11-26, siehe Abschnitt Git). Nächste Schritte laut `docs/BACKLOG.md`:
  1. ~~Git-Umzug~~ ✅
  2. Sicherheit S1/S1b (DB-Passwort + Google-Secret erneuern)
  3. Deployment komplett auf Render (D1-D3)

## Stolperfallen im Code
- `_load_goals` schreibt einmalig `rules_from_week` (Umstellung Bestandsnutzer), sonst liest das Board nur.
- Das Frontend lädt bei fast jedem WebSocket-Event das komplette Board neu (`fetchBoard`).
- Profilbilder liegen als data:-URL im User-Dokument (neue Uploads 256×256, ~15 KB). Board/Freunde bekommen
  einen Link `/api/users/{id}/avatar?v=…` (`_picture_ref`), im Frontend über `avatarSrc()` auflösen.
- Farben bleiben bei der Übung (`_normalize_exercise_colors` / `assignColors`, gleiche Palette in beiden).
- Alte Felder in der DB (`tier_state`, `last_streak`, `pending_failed_week`) werden nicht mehr gelesen.
- Wochenlogik: `_calc_week_number` in goals.py (Woche beginnt montags, zählt ab `start_date`).
- Emergent ist komplett entfernt (Skripte, PostHog, Visual Edits, Health-Check, Login-Bild liegt jetzt in `frontend/public/login-hero.webp`).
- In `App.js` steht die Warnung, keine Backend-URL fest einzutragen: nur `REACT_APP_BACKEND_URL`.

## Git
Repo: https://github.com/dean06greif-ai/TrackYourCrew (öffentlich, ein Repo für Backend + Frontend, Zweig `main`).
Seit 2026-11-26 (Git-Umzug) gibt es nur noch das Wurzel-Repo, ohne alte Historie. Alte Repos (`Tracker`,
`TrackerAPP`, `Frontend`) liegen lokal als Bundles + `.git`-Ordner in `_archiv/git-alt/`, die alte Wurzel-Historie
zusätzlich im lokalen Zweig `alt-main` (nie pushen: TrackerAPP-Historie enthält das alte DB-Passwort).
Render ist mit dem Repo verbunden (Auto-Deploy, geprüft 2026-12-07): jeder Push auf `main` geht live (Website trackyourcrew-web, API trackyourcrew-api; Render baut nur, wenn sich im jeweiligen Ordner frontend/ bzw. backend/ etwas ändert).
Öffentlich -> vor jedem Commit an Secrets denken (`.env*` sind ignoriert).
Commit-Nachrichten: kurz, deutsch, was und warum (nicht "hjklö").
