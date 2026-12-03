# RepNinja: Strichmännchen-Videos in Serie (Plan, 2026-12-03)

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
