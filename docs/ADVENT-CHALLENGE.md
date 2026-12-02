# TrackYourCrew Advent Challenge (Dezember 2026)

Jeden Tag öffnet sich ein Türchen mit einer Aufgabe. Unter der Woche kurz und für jeden machbar, am Wochenende
länger oder mit etwas Planung (Schwimmen, Rad). Jede Aufgabe lässt sich in TrackYourCrew eintragen, als Übung oder
als Aktivität. Videos auf Englisch, Posting jeden Tag um 0:00 Uhr.

Wochentage 2026: 1. Dez. = Dienstag. Wochenenden: 5./6., 12./13., 19./20. Dezember. 24. = Donnerstag (Finale).

| Tag | Wochentag | Aufgabe (Video-Text) | In der App | Eigenes im Video (Öffnen, Licht, Funken) |
|---|---|---|---|---|
| 1 | Di | 30 push-ups | Übung Push-ups | schwingt nach links, Gold-Licht, Sterne |
| 2 | Mi | 10 pull-ups (too hard? slow negatives) | Übung Pull-ups | klappt nach oben, Eis-Licht, Schnee |
| 3 | Do | 50 squats | Übung Squats | schwingt nach rechts, Rosa-Licht, Konfetti |
| 4 | Fr | 40 sit-ups | Übung Sit-ups | Lebkuchenhaus-Fenster |
| 5 | Sa | 5 km run | Übung Running | Stern |
| 6 | So | Go to the gym | Aktivität Gym | Nikolausstiefel |
| 7 | Mo | 20 burpees | Übung Burpees | Schneeflocke |
| 8 | Di | 40 lunges | Übung Lunges | Zuckerstange |
| 9 | Mi | 2:30 min plank | Übung Plank | Glocke |
| 10 | Do | 50 push-ups | Übung Push-ups | Tannenbaum |
| 11 | Fr | 1:30 min plank | Übung Plank | Kerze |
| 12 | Sa | 20 km bike ride | Übung Cycling | Schlitten |
| 13 | So | Swim 500 m | Aktivität Swimming | Eiswürfel / Iglu |
| 14 | Mo | 75 squats | Übung Squats | Mütze |
| 15 | Di | 300 jumps (no rope? pogo jumps #noexcuses) | Übung Jump rope | Socke |
| 16 | Mi | 60 sit-ups | Übung Sit-ups | Lebkuchenmann |
| 17 | Do | 100 push-ups (split as you like) | Übung Push-ups | Schneekugel |
| 18 | Fr | 100 sit-ups (split as you like) | Übung Sit-ups | Laterne |
| 19 | Sa | 10 km run | Übung Running | Rentier |
| 20 | So | Push day at the gym | Aktivität Push Day | Polarstern |
| 21 | Mo | 30 burpees | Übung Burpees | Kristall |
| 22 | Di | 4 min plank | Übung Plank | Tresor |
| 23 | Mi | 100 squats | Übung Squats | Kamin |
| 24 | Do | Finale: 100 push-ups + 100 sit-ups + 10 km run | Übungen | goldenes Tor |

## Video-Aufbau (8 bis 10 Sekunden, 1080 × 1920)
1. Kalender mit 24 Türchen, die heutige Nummer leuchtet (0–1,5 s)
2. Türchen öffnet sich in seiner eigenen Form, Licht strahlt heraus (1,5–3 s)
3. Aufgabe groß im Neon-Stil, z. B. „30 PUSH-UPS“ (3–6 s)
4. Kleine Zeile: „Track it with your crew · trackyourcrew.de“ (6–8 s)
5. Sound: Tür-Knarzen/Glöckchen beim Öffnen, „Whoosh“ bei der Aufgabe; Musik leise darunter
   (Musik nur aus der TikTok-Bibliothek oder CC0/eigene, keine Fremdmusik in der Datei)

Tag 15 (Seilspringen): hohe Stückzahl statt Zeit. Beschreibung: „No rope? Do pogo jumps. #noexcuses“

Alle Beschreibungen für TikTok und YouTube (Tag 1 bis 24, aktuelles Format): `promo/advent/BESCHREIBUNGEN.md`.

Alte Beschreibung (Beispiel Tag 1, überholt):
> Door 1 of 24 🎄 30 push-ups today. Who's in? Track it with your crew, link in bio.
> #adventchallenge #fitnesschallenge #pushups #calisthenics #fitnesstracker

## Videos bauen (Stand 2026-12-01, Türchen 1 fertig)
Projekt `promo/advent/` (HyperFrames). Ein Tag = ein Eintrag in `DAYS` in `make_day.py`
(Zahl, Wort, Zeile, Icon der Website, `open` = wie die Tür aufgeht, `flair` = was herausfliegt).
```
cd promo/advent
python make_day.py 2            # schreibt index.html + compositions/
HYPERFRAMES_NO_TELEMETRY=1 node <skills>/hyperframes/scripts/plugin-cli.mjs render --output tuer-02.mp4
```
Festgelegt mit Dean: Titel „Fitness Advent Challenge“, Kalender wie in `LAYOUT` (24 hochkant mit Bogen und
als einzige Doppeltür, Größe nach Schwierigkeit, Farben/Muster je Platz, Ausnahmen in `LOOK_FIXED`),
Vorderseite verziert mit Zahl, Rückseite einfarbig. Ablauf: ruhiger Start mit Schnee, Kalender wackelt in
Stößen wie ein schlüpfendes Ei (`EGG`, Karton-Rascheln), Zoom, Tür geht auf mit Glöckchen (`DOOR_SOUND` „klang“),
Kamera fliegt ins Licht, Zahl zählt hoch (Ticks synchron), Abspann „See you tomorrow for door X!“.
Öffnen-Arten: swing-left, swing-right, flip-up, flip-down (24: double); Funken: stars, snow, confetti.
Icons: `node tools/export-icons.mjs` (aus `frontend/src/components/ExerciseIcon.jsx`).
Geräusche: Kenney CC0 + eigene (`python tools/make_rustle.py`). Musik nur in TikTok dazu.
Beschreibung: 5 Hashtags, z. B. `#adventchallenge #fitnesschallenge #<übung> #adventcalendar #christmasworkout`.
Unten im Bild je Tag eine eigene Szene (`SCENES` in make_day.py: Tannen, Rentiere, Geschenke, reihum; weitere
dazu bauen, Stil gleich lassen). Offene Türchen zeigen Icon, Menge (`PLAN_AMOUNT`, mit × bzw. Einheit) und Haken.
