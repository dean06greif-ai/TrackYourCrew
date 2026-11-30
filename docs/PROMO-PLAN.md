# TrackYourCrew – Werbeplan (Stand 2026-11-30)

Baut auf `UMSETZUNGSPLAN.md` 6.4–6.6 auf. Grundregel bleibt: **Claude veröffentlicht nichts ohne Deans Freigabe
pro Beitrag.** Gepostet wird von Deans eigenen Konten (Claude in Chrome mit Deans Login oder Dean selbst).

## 0. Vorher erledigen (Dean)
- [ ] Alte Schlüssel erneuern: DB-Passwort, Google-Secret, Telegram-Token, OpenAI-Schlüssel (standen im Chat).
- [ ] Benutzernamen sichern, überall gleich: `@trackyourcrew` auf TikTok, Instagram, YouTube, X. Reddit: eigenes
      Konto ist ok, aber **echtes, schon etwas genutztes** Konto nehmen (neue Konten mit Eigenwerbung werden gesperrt).
- [ ] Optional: `trackyourcrew.com` prüfen/kaufen, Weiterleitung auf `.de`.
- [ ] Google: in der Search Console „Indexierung beantragen“ (neuer Titel + Logo).

## 0b. Vorher erledigen (Claude, nach Freigabe)
- Herkunft messen: Links mit `?ref=reddit`, `?ref=tiktok` … und Neuanmeldungen je Quelle im Wochenbericht.
  (Gibt es noch nicht – kleiner Umbau in `lib/usage.js` + `backend/usage.py`.)
- Demo-Daten im Testmodus aufhübschen (Namen, Bilder, Fortschritt), damit Aufnahmen echt aussehen.

## 1. Worum es geht (Botschaft)
- **Ein Satz:** „Wochenziele, die mitwachsen – und deine Freunde sehen live, ob du lieferst.“
- **Was anders ist als bei anderen Apps:** die Crew (soziale Verpflichtung ohne Social-Media-Druck), Ziele steigen
  von selbst ein bisschen, verfehlt wird nicht bestraft, Eintragen per Sprache in 2 Sekunden, kostenlos, keine Werbung.
- **Zielgruppe:** Leute, die zu Hause/draußen trainieren (Liegestütze, Klimmzüge, Laufen) und mit Freunden
  dranbleiben wollen. Alter grob 16–35. Deutsch zuerst, Englisch über Reddit/X.

## 2. Tonfall („wie ein Mensch“)
- Ich-Form, Dean als Entwickler: „ich hab das für mich und meine Kumpels gebaut“. Ehrlich, was noch fehlt.
- Kurz, locker, keine Werbewörter („revolutionär“, „ultimativ“, „game changer“), kaum Emojis, keine Hashtag-Wände.
- Erst Mehrwert/Geschichte, Link am Ende oder erst in den Kommentaren, wenn der Subreddit das verlangt.
- Auf Kommentare antworten wie im Gespräch, Kritik annehmen („guter Punkt, schau ich mir an“).
- **Nicht:** Fake-Konten, gekaufte Upvotes/Kommentare, so tun, als wäre man ein zufriedener Fremder,
  Bot-Erkennung austricksen, denselben Text in viele Subreddits kopieren.

## 3. Kanäle
### Reddit (Claude schreibt, Dean gibt frei)
Vor jedem Beitrag die **aktuellen Regeln des Subreddits lesen** (Eigenwerbung, Wochentage, Flair). Kandidaten:
| Subreddit | Wie | Hinweis |
|---|---|---|
| r/SideProject | Entwickler-Geschichte + Link | Eigenprojekte ausdrücklich erwünscht |
| r/webdev | nur im „Showoff Saturday“-Faden | Technik-Blick (React, FastAPI, iOS-Mikro-Bug) |
| r/calisthenics, r/bodyweightfitness | nur wenn erlaubt (oft nur in Wochen-Fäden) | eher Frage/Feedback statt Werbung |
| r/getdisciplined, r/DecidingToBeBetter | Geschichte „mit Freunden dranbleiben“ | Eigenwerbung oft verboten → prüfen |
| deutschsprachige Subs (z. B. r/de) | nur mit echtem Bezug | streng, eher nicht |

### X (Twitter)
Build-in-public: kurze Fortschritts-Posts mit Clip/Screenshot (z. B. „iOS 27 hört im Browser nur einmal zu – so hab
ich’s gelöst“). 2–3× pro Woche, von Hand freigegeben. Kein automatisches Posten.

### TikTok / YouTube Shorts / Instagram Reels (zusammen)
- Claude: Bildschirmaufnahmen aus dem Testmodus, Schnitt im Hochformat (HyperFrames + ffmpeg), Text-Einblendungen,
  Untertitel, Skripte und Hooks, Posting-Plan.
- Dean: echte Szenen (Training, Einsprechen), Stimme oder Musik aus der Plattform-Bibliothek, Hochladen.
- Jedes Video überall hochladen (TikTok, Shorts, Reels), Text/Hashtags je Plattform leicht anpassen.

## 4. Erste Video-Ideen (je 15–30 s, Hochformat)
1. **„10 Klimmzüge“** – Hook: „Ich trag mein Training ein, ohne das Handy anzufassen.“ Sprechen → Karte füllt sich →
   Freund kriegt es live mit.
2. **„Mein Kumpel sieht, dass ich heute nichts gemacht hab“** – Crew-Board, Fortschrittsbalken, Emoji vom Freund.
3. **Rang-Aufstieg** – von F bis S+, Animation + Ton. Hook: „Welcher Rang bist du bei Liegestützen?“
4. **Herausforderung** – Ready-Check mit 60-s-Balken. Hook: „Mein Freund hat mich herausgefordert. 60 Sekunden.“
5. **Die Figur** (6.5) – gesichtslose Silhouette beim Training, ruhiger Beat, Ende `trackyourcrew.de`.
Pro Idee zwei Hooks testen (nur eine Sache ändern).

## 5. Erste Entwürfe (zum Freigeben, noch nicht gepostet)
**r/SideProject (EN):**
> **I built a workout tracker where your friends see live if you actually trained**
> My friends and I kept saying "100 push-ups a day" and nobody did it. So I built TrackYourCrew: you set weekly
> goals (push-ups, pull-ups, running…), they grow a little each week, and your crew sees everyone's progress live.
> Miss a week? No penalty, the goal just stays. You can log by voice ("10 pull-ups") in two seconds.
> It's free, no ads, works as a home-screen app. Still rough in places – would love honest feedback on what's
> confusing or missing. trackyourcrew.de

**X (DE):**
> Hab ’ne Trainings-App gebaut, weil meine Kumpels und ich nie durchgezogen haben. Jetzt sieht jeder live, wer
> diese Woche liefert. Eintragen per Sprache: „10 Klimmzüge“, fertig. Kostenlos → trackyourcrew.de

## 6. Ablauf der ersten 4 Wochen
- **Woche 1:** Konten/Handles, Herkunft messen, 3 Videos fertig, Reddit-Regeln sammeln.
- **Woche 2:** r/SideProject + erstes Video auf allen drei Plattformen, X 2–3 Posts. Kommentare beantworten.
- **Woche 3:** nach Zahlen: besten Hook wiederholen, zweite Video-Runde, ein Fitness-Sub (wenn erlaubt).
- **Woche 4:** Auswertung (Skill „promo-analyse“, siehe 6.6), Plan für Monat 2.

## 7. Messen
- Wochenbericht (Telegram): Neuanmeldungen, aktive Nutzer, Herkunft (`?ref=`), Groq-Nutzung.
- Plattform-Statistiken: Aufrufe, Zuschauerbindung nach 3 s, Profilbesuche, Link-Klicks.
- Pro Video notieren: Hook, Länge, Uhrzeit, Ergebnis → daraus die nächsten Videos ableiten.

## 8. Skills (nur bauen, wenn Dean zustimmt)
- **„werbebeitrag“:** Tonfall, Kernbotschaften, Subreddit-Regeln, Checkliste je Plattform → jeder Entwurf klingt gleich.
- **„promo-analyse“:** Zahlen einsammeln → vergleichen → Bericht mit Vorschlägen (6.6).
- Vorhandene Skills: HyperFrames (Videos), Claude in Chrome (Posten mit Deans Login nach Freigabe).
