# RepNinja: Strichmännchen-Videos in Serie (Plan, 2026-12-03)

## Leitlinie von Dean (2026-12-03, gilt vor allem anderen)
Alles einfach und aufgeräumt (wenige, schlichte Objekte, nichts überfüllt), aber was gezeigt wird, ist richtig gut:
hochwertig, physikalisch richtig, korrekte Bewegungen, und schnell wiederholbar. Dafür ein festes Grundgerüst.
**Umstellung auf 3D (2026-12-03):** Vektor-Puppe und 2D-Ausschnitt-Rig verworfen (Look falsch bzw. Schulter
unnatürlich). RepNinja wird in Blender als 3D-Figur gebaut (durchgehendes Netz, Toon-Shader mit zwei Stufen, dicker
schwarzer Rand über umgedrehte Hülle, orthografische Kamera vorne/seitlich = wirkt 2D), Bewegungen später aus Mixamo,
Stirnband als Stoff. Die Abschnitte unten zur Vektor-Puppe sind damit überholt.

## Ablauf für Clips (Stand 2026-12-06): so wird jedes Video gebaut
Drei Ebenen, jede wird nur angefasst, wenn sich dort etwas ändert:
1. **Figur** (selten): `python promo/repninja/mach_clip.py --figur` baut aus dem Meshy-Rig (`bibliothek/rig2/`) die
   fertige `bibliothek/repninja.blend` (Körper, Kopf, Augen, Stirnband, Körperteil-Farben für die Umrisse, alle
   Bewegungen). Neue Bewegung = Skelett-GLB nach `bibliothek/bewegungen/<name>_….glb` legen und neu bauen.
2. **Bewegungs-Clip** (pro Bewegung + Blickwinkel einmal): kleine Beschreibung `clips/<name>.json` (Bewegung, Blick,
   Größe, Augen, Stirnband; Felder in `blender/clip.py`), dann `python promo/repninja/mach_clip.py clips/<name>.json`.
   Ergebnis in `clips/out/<name>/`: durchsichtiges `.webm` (Schleife), Vorschau-`.mp4`, `bogen.png` und PNG-Folge.
   `--probe` rendert nur 6 Bilder + Bogen. Rund 1 Minute je Clip, kein neuer Blender-Code.
3. **Video** (jedes Mal): Schnitt in HyperFrames aus den fertigen Clips + Text, Hintergrund, Zähler, Ton. Mehrere
   Figuren, Spuren, Farben und Wiederholungen entstehen dort, nicht in Blender.
Prüfen: immer zuerst `bogen.png` ansehen (ein Bild statt vieler Einzelbilder), Einzelbilder nur bei Verdacht.
**Umrisse** (`blender/stil.py`, gilt für jede Bewegung und jeden Blickwinkel): Außenrand + feste Teile (Stirnband,
Knoten, Bänder) immer. Auf der Haut dort, wo im Bild zwei Stellen nebeneinander liegen, die in der Ruhepose auseinander
sind (jeder Hautpunkt trägt seinen Ruhe-Ort mit). Sehr weit auseinander (`RUHE_WEIT`, z. B. Ferse am Po, Hand am Bein):
immer, auch bei bloßer Berührung. Näher (`RUHE_SPRUNG`, z. B. Oberarm vor Rumpf, Bein vor Bein): nur, wenn ein Teil
wirklich vor dem anderen liegt (Tiefensprung). Gelenke und Falten (Kniekehle, Hüfte) bekommen keine Linie. Der Saum am
Außenrand zählt nicht mit (sonst wachsen Stummel nach innen, z. B. am Hals). Angefangene Linien laufen durch (zwei
Schwellen), kurze Reste fallen weg, Linien werden geglättet.
Linienform (2026-12-06): Innenlinien 30 % schmaler als der Rand (`INNEN_BREITE`), Stärke wächst mit der Überdeckung (Fuß schiebt sich vor: Linie wächst aus einer Spitze statt aufzublitzen), zum Außenrand hin spitz statt Keil (`RAND_SPITZ`), Splitter in einem schmalen Randstreifen fallen weg (`SAUM`, z. B. Haken an der Schulter), Lücken werden nur rund um Innenlinien geschlossen (sonst schwarze Keile in Achsel-Ecken).
Nach dem Rendern (`mach_clip.py`, braucht `scipy`): kleine, ringsum eingeschlossene Lücken (Zwickel zwischen Fuß und Bein) werden schwarz gefüllt statt als Schlaufe zu blitzen; einzelne Tintenpünktchen auf der Haut fallen weg. Verworfen: dasselbe im Compositor (füllt auch offene Ecken zu Keilen bzw. zerlegt Linien in Punkte).
Aufblitzen: `clip.py` schreibt je Bild den Ruhe-Ort als `r_####_ruhe.exr`, `mach_clip.py` vergleicht jedes Linienstück über den Ruhe-Ort (Stelle am Körper) mit dem vorigen und nächsten Bild und entfernt Stücke, die nur in einem Bild vorkommen (`--pops-zeigen` markiert sie rot in `pops/`). Braucht `scipy` und `OpenEXR` (pip). Stand 2026-12-06: in den 4 Clips kein solches Stück gefunden; ein Vergleich über Bildpositionen meldet bei schnellen Armen/Beinen fälschlich Aufblitzen.
Prüfen mit Codex: `python promo/repninja/pruef_codex.py clips/out/<name>` baut Übersicht + Nahaufnahmen und lässt Codex (aus der Codex-App, nur lesen) gegen eine feste Checkliste prüfen, ~20 s, Antwort in `codex.txt`. Codex meldet auch Geschmacksfragen streng; jede Meldung selbst in der Nahaufnahme gegenprüfen.
**Posen-Korrekturen** (`blender/clip.py`, gelten für jede Bewegung, Dean 2026-12-06): Die Bewegung wird erst ausgerechnet,
dann korrigiert, dann gerendert. `arme_ab` (Standard 22°): hängende Arme halten Abstand zum Rumpf wie in der Vorlage,
sonst versinken sie bei Meshy-Bewegungen im Körper („Beule“ an der Brust). `schichten` (Standard 0.04): die
kamera-nahe Körperhälfte unterhalb der Taille rückt in Blickrichtung nach vorn, die andere nach hinten (das Bild bleibt
gleich, nur wer vorn liegt wird eindeutig).
**Gesichter** (`gesichter.py`, Ordner `gesichter/`): Bilder, die von vorn auf dem Kopf liegen (böse, zu, froh, rund,
müde); jede weitere PNG dort wird ein wählbares Gesicht (`"augen": "<name>"`), Wechsel pro Bild möglich.
**Hals** (Dean 2026-12-06): keine Linie zwischen Kopf und Hals (`"hals": "verbunden"` ist Standard).
**Mixamo-Bewegungen** (kostenlos, Dean 2026-12-07): FBX ("Without Skin") nach `promo/Bewegungen/` legen, `--figur`
neu bauen. `blender/mixamo.py` überträgt sie (T-Pose -> unsere A-Pose ausgeglichen, Schlüssel auf ganzen Bildern),
`blender/kontakt.py` stellt aufliegende Armenden/Füße fest auf den Boden (IK, Hüfte rückt nach, wenn ein Bein nicht reicht).
**Jede Bewegung erst am Skelett prüfen** (Dean 2026-12-07): `python pruef_bewegung.py <name>` (oder `--alle`) ->
`clips/out/skelett/<name>.png` + Bericht (steckt etwas im Boden, rutscht etwas, schwebt die Figur). Nur rendern, wenn
OK; sonst anpassen oder eine bessere Bewegung suchen. Offen: `walking` (Meshy) meldet rutschende Füße.
**Keine Hände:** Handgelenk ist immer steif (`handgelenk_steif` in clip.py), das Armende knickt nie ab.
**Stirnband-Bänder als Stoff** (`blender/stoff.py`): behalten die Form aus der Vorlage, drehen sich bei geneigtem Kopf
zum Boden (SCHWER 0.8) und schwingen nach; stoßen nicht in Kopf, Körper, Boden.
**Look je Figur** (Dean 2026-12-07, `blender/look.py` + `blender/look_vor.py`): `"figur": "repninja"` = kräftiger
Außenrand (aussen_faktor 2), weiche Schattierung, Neon-Glow, Bodenschatten, Stirnband mit Schleife (Variante D, in
grundgeruest.py), Augen "boese". `"figur": "neben"` = schlichtes Strichmännchen ohne Stirnband/Glow/Schattierung,
Augen "oval" (oder "ohne" = gesichtslos, "punkt", "normal", "strich"). Jede Option einzeln überschreibbar (z. B.
`"glow": false` für hellen Hintergrund). Ausgabe immer durchsichtig, Glow/Bodenschatten zeichnet mach_clip.py.
Freestyle-Linien als Option (`"linien": "freestyle"`), zeichnet an den überlappenden Teilen der Figur aber Kritzel.
Alte Umriss-Version: Git-Tag `repninja-umriss-kompositor`.
Offen: Bewegungsbibliothek (weitere Mixamo-Downloads).
Beine (Dean 2026-12-06): unterhalb des Schritts hört jede Beinhälfte nur auf die eigenen Bein-Knochen (sonst verdreht
sich die Haut am Schritt und die Linie wird wellig). Der obere Hals hat denselben Ruhe-Ort wie der Kopf (kein Strich).
Verworfen: eigene Naht-Linie zwischen den Beinen (gab einen Klecks am Schritt), Innenlinien am Rand kappen (Lücken).

## Meshy-Pro-Monat (ab 2026-12-03): alles holen, was wir danach brauchen
Dean holt Meshy Pro für einen Monat. Ziel: danach ohne Meshy weitermachen können (Blender + Mixamo bleiben kostenlos).
1. Endgültiges Modell: Multi-View aus `meshy/1_vorn.png`, `2_seite.png`, `3_hinten.png`, A- oder T-Pose, private
   Lizenz; GLB + FBX herunterladen, dazu eine reduzierte Fassung (wenige Flächen) für Rig und Render.
2. Rigging über die Meshy-Schnittstelle (liefert Gehen/Laufen gleich mit).
3. Bewegungsbibliothek aus dem Meshy-Katalog, alles lokal speichern: stehen/atmen, gehen, joggen, rennen, springen,
   hocken/Kniebeuge, Liegestütz, Klimmzug/hängen, Situp, Burpee, Plank, heben, fallen, aufstehen, Salto, jubeln,
   schlafen, sitzen. Fehlendes später aus Mixamo (kostenlos) auf dasselbe Skelett.
4. Requisiten aus Meshy (schlicht, im selben Toon-Stil): Klimmzugstange, Hantel, Langhantel, Bank, Wecker, Bett,
   Spitzhacke, Treppe, Shaker, Handtuch.
5. Alles mit Katalog in `promo/repninja/bibliothek/` (Name, Zweck, Quelle, Lizenz). Credits sparsam: erst ein Test je
   Art, dann der Rest.
Danach: Toon-Look (zwei Farbstufen, dicker Rand) und Stirnband-Bänder als Stoff in Blender selbst gebaut.

## Baukasten (Entscheidung 2026-12-03, Dean: "wechseln können, ohne alles neu zu machen")
Ein Körper, ein Skelett, alles andere steckbar:
- **Körper:** `bibliothek/figur_ohne/model.glb` (ohne Hände, A-Pose). Stirnband und Augen werden aus dem Meshy-Netz
  entfernt (Haut übermalt) und als eigene Teile neu gebaut.
- **Hände:** eigene Teile am Handgelenk-Knochen: keine (Standard) / dezent / Faust / offen. Reserve: Finger-Modell
  `bibliothek/figur/`, Faust-Modell `bibliothek/figur_v3/` (Vorderansicht der Faust noch falsch, Dean).
- **Stirnband:** eigenes Teil, an/aus, Farbe frei (neon, schwarz, weiß, rot, blau), Bänder als Stoff (Physik).
- **Augen/Mimik:** Bilder auf dem Kopf, austauschbar (böse, zu, froh, überrascht, müde, traurig, entschlossen,
  schmerz); Wechsel am Takt.
- **Körperfarbe:** frei (creme = RepNinja, weiß/grau = Nebenfiguren, rot/blau leuchtend wie in den Sauna-Videos,
  dunkle Schattenfigur für "You vs You").
- **Nebenfiguren** (Motivation, Disziplin, Ego, Talent, Boss, Worker …) = gleicher Körper ohne Stirnband, andere
  Farbe/Augen, Name als Schild darüber.

## Was 3D wird und was nicht
- **3D (Kontakt, Perspektive, Bewegung):** Figur; Klimmzugstange, Kurzhantel, Langhantel mit Scheiben, Bank,
  Handy, Shaker, Wecker, Bett, Spitzhacke, Kiste/Stufe, Münzen/Goldstapel, Saunabank, Laufbahn-Hürde.
  Schlichte Formen in Blender selbst (Boden, Wand, Lampe, Stange, Kiste); Meshy nur für Dinge mit eigener Form
  (Hantel, Shaker, Handy, Wecker, Spitzhacke, Bett, Jacke).
- **Physik in Blender:** Stirnband-Bänder, Handtuch (Stoff), Schweißtropfen (Partikel), Kapuzenjacke (Meshy-Modell
  + Stoff, später), fallende Münzen.
- **2D im Schnitt (HyperFrames):** Texte, Namensschilder, Timer/Zähler/Temperatur, Hintergründe (Verlauf, Lichtkegel,
  Stadt-Silhouette), Effekte (Blitz, Speedlines, Glühen), Untertitel.

## Formate aus der Inspiration (inspiration/, inspiration/neu)
Spuren übereinander mit 4 Figuren (Motivation/Ego/Disziplin/Obsession rennen, einer fällt), Klimmzug-Trio "wer
lässt zuerst los", Worker vs Boss mit Goldstapel, Sauna "der Letzte gewinnt" mit Timer/Temperatur und rot/blau
leuchtenden Figuren, Day 1/30/365. Gebraucht: Laufzyklus seitlich, hängen/loslassen, sitzen, schwitzen, umfallen,
aufstehen, jubeln, arbeiten (Kurbel/Hacke), Glühen.

Kanal „RepNinja“ (@trackyourcrew.de bleibt): Fitness-Motivation/Disziplin gemischt mit Werbung für TrackYourCrew.
Figur: Deans Maskottchen, Vorlagen in `promo/figur/` (profilbild-final.png, posen-v2.png, character-sheet-ccff00.png).
Farben: Figur #F6EEDC, Rand #0B0B0B (dick), Neon #CCFF00, Grau #2A2A2A/#4A4A4A.

## Was wir aus dem Fitness-Kanal (Big Li, Nov. 2026) gelernt haben
Dort wurden gezeichnete KI-Bilder bewegt. Funktioniert hat erst ein Rig (eine Zeichnung pro Körperteil, Knochen in
Blender), vieles andere nicht:
- Ganze KI-Bilder hintereinander (Daumenkino) ruckeln, Geräte wackeln.
- Ober- und Unterarm getrennt geben Kanten und Kugeln am Ellbogen.
- Mehrere Zeichnungen desselben Teils oder Überblenden ergeben Sprünge und Geisterbilder.
- KI-Varianten (Gesicht, Kopf) weichen jedes Mal ein paar Pixel ab, die Figur „verändert sich“.
- Überschwingen über eine Gelenkgrenze lässt Gelenke schnappen; absichtliches Zittern wirkt falsch.
- Ohne Schatten wirkt alles eingeklebt; nur Arme bewegen wirkt starr.
- Video-KI zeigt Übungen oft falsch und das Gesicht driftet.
Gute Regeln von dort: Regie zuerst (ist die Bewegung glaubwürdig?), feste Geräte, Bibliothek mit allem, was schon
gebaut ist, Fehlerliste führen, erst Standbild, dann Testszene, dann Video, automatisch auf Sprünge prüfen.

## Der entscheidende Unterschied bei uns
RepNinja und die Strichmännchen sind **flache Grafik**. Wir brauchen keine KI-Bilder, kein Blender und kein
Verformen von Pixeln: Wir bauen die Figur einmal **als Vektor-Puppe im Code** nach (SVG). Jede Pose ist dann nur
eine Liste von Gelenkwinkeln, die Figur sieht in jedem Bild exakt gleich aus, alles ist gestochen scharf, und neue
Bewegungen kosten nur Zahlen. Damit fallen fast alle Big-Li-Probleme von selbst weg.

## Bausteine
1. **Puppe (Skelett + Zeichnung)**
   - Skelett: Becken, Rumpf, Hals, Kopf, je Arm Oberarm/Unterarm/Hand, je Bein Ober-/Unterschenkel/Fuß.
   - Gliedmaßen werden in jedem Bild als **ein** durchgehender Strich durch die Gelenke gezeichnet
     (unten dicker schwarzer Strich als Rand, darüber der helle): keine Nähte am Ellbogen.
   - Kopf mit austauschbaren Augenformen aus dem Character Sheet (böse, geschlossen, fröhlich, überrascht,
     müde, wütend), dazu Schweißtropfen, Ärger-Zeichen, „Zz“. Nur die Augen wechseln, der Kopf bleibt.
   - Stirnband mit wehenden Enden und Blitz: Enden schwingen mit Verzögerung nach (Feder).
   - Zwei Ansichten: Seite (für Übungen) und vorn (für Posen, Sprüche). Pro Ansicht eigene Regeln.
2. **Bewegung**
   - Vorwärts-Kinematik (Winkel je Gelenk) plus einfache Zwei-Knochen-IK, damit Hände an der Stange und Füße am
     Boden kleben bleiben.
   - Weiches Anfahren und Bremsen, nie über Gelenkgrenzen, Atmen im Stand, Kopf und Stirnband schwingen nach.
   - Posen-Bibliothek: stehen, Arme verschränkt, Bizeps zeigen, Liegestütz oben/unten, Klimmzug hängen/oben,
     Kniebeuge, Plank, Burpee, Laufzyklus, sitzen, schlafen, graben, fallen, aufstehen.
3. **Requisiten** als feste Grafiken: Klimmzugstange, Hantel, Langhantel, Shaker, Handtuch, Hoodie, Wecker, Bett,
   Spitzhacke, Treppe. Einmal zeichnen, nie im Bild neu.
4. **Zwei Figurentypen aus demselben Code**
   - **RepNinja**: Deans Look (helle Figur, dicker Rand, Neon-Stirnband), die Hauptfigur.
   - **Normale Strichmännchen**: dünnere, schlichte Linien in Grau/Weiß (für „Motivation“, „Talent“, „Ego“ usw.),
     damit RepNinja als die eine Figur heraussticht, die durchzieht.
5. **Szenen-Vorlagen in HyperFrames** (Daten rein, Video raus):
   - „Who lets go last?“ (Stange, 4 Figuren, Uhr, einer nach dem anderen fällt)
   - „Day 1 / 30 / 100 / 365“ (drei Zimmer übereinander, Zähler)
   - „The alarm rang for all three“
   - „They all stopped. He kept digging.“
   - „You ⚡ You“ (RepNinja gegen seine dunkle Version)
   - Werbe-Vorlage: RepNinja trägt seine Woche in die App ein (echte App-Bilder aus dem Testmodus).
6. **Ton**: Geräusche erzeugen oder lizenzfrei (Schritte, Aufprall, Wecker, Herzschlag aus der App), leise Musik.
7. **Abnahme**: Sprünge zwischen Bildern messen, Standbilder an Gelenken und Händen ansehen, erst dann zeigen.

## Reihenfolge
1. RepNinja als Vektor-Puppe, Seite + vorn, 5 Standposen als Standbilder neben Deans Vorlage legen (Freigabe Dean).
2. Testszene 5 s: Liegestütze in Seitenansicht (Freigabe Dean).
3. Normale Strichmännchen + erste Vorlage „Who lets go last?“ als ganzes Video.
4. Weitere Vorlagen, Bibliothek füllen; pro neuem Video nur noch Text, Reihenfolge und Zeiten ändern.

## Grenzen (offen sagen)
- Die glänzende 3D-Optik aus dem Profilbild wird im Video flacher (Vektor mit einfachem Lichtrand). Für Strichmännchen-
  Videos ist das gewollt.
- Ganz neue Körperlagen (z. B. Salto) brauchen jeweils neue Posen; einfache Übungen sind schnell.
- Video-KI (Kling) höchstens für einzelne Spezial-Szenen, braucht Guthaben, vorher Testclip.


## Rivalen (Vorlagen von Dean, 2026-12-03, `promo/figur/`)
- **FlexRogue** (`repninja_flexrogue.png`): gleiche Statur wie RepNinja -> derselbe saubere Körper + Skelett.
  Neu: dunkelrotes Stirnband, Narbe auf der Wange (Textur, animierbar z. B. Aufleuchten), eigene Mimik (fieses
  Grinsen, Lachen, wütend, "…"), zerfetzter roter Umhang mit X auf dem Rücken (Stoff-Physik in Blender).
- **BlazeBulk** (`rivale_blazebulk.png`): andere Statur (riesige Arme/Fäuste, breite Schultern) -> eigenes Modell
  über Meshy (Multi-View aus seinem Turnaround). Erst den Körper OHNE Weste bauen (wiederverwendbar für weitere
  Muskel-Figuren), Weste mit Flammen-Logo als eigenes Teil. Orange Stirnband mit Flamme, Mimik mit offenem Mund.
- Beide bekommen wie RepNinja steckbare Teile (Stirnband, Augen/Mund, Kleidung, Farbe).

## Gesichter universell (Dean 2026-12-03)
Eine gemeinsame Gesichts-Bibliothek für ALLE Figuren (RepNinja, Nebenfiguren, Rivalen): Augen und Mund getrennt,
als Bilder mit festem Ankerpunkt auf dem Kopf (Mitte unter dem Stirnband), gleiche Größe je Kopfradius. So passt jedes
Gesicht auf jeden Kopf; Figur-Eigenheiten (Narbe, Farbe) liegen in einer eigenen Schicht darüber.
- Augen: böse, entschlossen, zu, froh (^^), überrascht, zusammengekniffen (><), müde, traurig, fies (schräg), Schmerz.
- Mund (optional, sonst ohne Mund wie RepNinja): offen schreien, lachen, Zähne zusammenbeißen, Grinsen, "o".
- Extras als Bildchen über dem Kopf: Ausrufezeichen-Striche, "!!", Funkeln, Ärger-Zeichen, Schweißtropfen, "…".
- Wechsel im Video per Zeitmarke (z. B. "1,2 s: Augen=entschlossen, Extra=Funkeln"), weiche Blinzel-Übergänge.
Quelle der Formen: Deans Sheets (`promo/figur/`); als saubere Vektor/PNG-Vorlagen einmal zeichnen lassen.

## Animation "Stirnband aufsetzen" (Dean-Wunsch)
Intro-/Signatur-Moment: RepNinja hält das Band vor sich, legt es um die Stirn, Hände gehen nach hinten, Knoten wird
fest gezogen (kurzer Ruck, Bänder schnellen nach hinten), Augen wechseln auf "entschlossen", Blitz leuchtet auf.
Umsetzung: Arm-Bewegung von Hand im Rig (Keyframes), Stirnband über Formschlüssel (offen -> um den Kopf -> Knoten),
Bänder mit Stoff-Physik. Wiederverwendbar als Einstieg für Motivationsvideos.**Eigene Posen ohne Bewegungsdatei** (Dean 2026-12-07, erstes Video "jeden Tag hängen"): `"pose": {"art": "haengen" | "stehen", …}`
in der Clip-Beschreibung (`blender/posen.py`, braucht `"bilder"`). Hängen: Arme in V (griff 34°) und 1,4× länger (`strecken`,
sonst reicht der Arm wegen des großen Kopfs nicht drüber), Rumpf und Arm sauber getrennt (`schulter_starr`, sonst Beule an
der Schulter), Pendeln, Zittern, Loslassen mit Fall und Landung. Achtung: die Knochen-Spitzen (tail) dieses Rigs liegen weit
daneben, immer Köpfe benutzen. `"punkte": true` schreibt die Bildposition von Körperstellen je Bild (`punkte.json`) für
Effekte im Schnitt. Video: `promo/repninja/videos/haengen/make.py` (baut index.html aus Clips + punkte.json).
Offen: Hände reichen nur bis Kopfhöhe (Stange läuft hinter dem Kopf), Stirnband-Bänder springen am Schleifenende leicht.
