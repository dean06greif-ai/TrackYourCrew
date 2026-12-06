"""Gemeinsamer Look für alle RepNinja-Renders: Umrisse im Compositor, Kamera-Blickwinkel.

Umrisse (Dean 2026-12-06: keine Zufallslinien, aber immer eine Linie, wo sich Körperteile überdecken oder berühren).
Drei Quellen, alle hart (an/aus), unabhängig von Bewegung und Blickwinkel:
  1. Außenrand: Kante der Deckkraft (Alpha).
  2. Feste Teile ("fest"-Farbe je Objekt: Stirnband, Knoten, Bänder): immer eine Linie zum Nachbarn.
  3. Haut ("ruhe" = Ort jedes Hautpunktes in der Ruhepose, wandert mit der Haut mit): Linie dort, wo im Bild zwei
     Stellen nebeneinander liegen, die in der Ruhepose weit auseinander sind.
     - mindestens RUHE_WEIT Körperhöhen: immer (Ferse am Po, Hand am Bein), auch wenn sich die Teile nur berühren.
     - zwischen RUHE_SPRUNG und RUHE_WEIT: nur mit Tiefensprung, also wenn ein Teil wirklich vor dem anderen liegt
       (Oberarm vor dem Rumpf, Bein vor Bein, Fuß vor dem Schienbein). Falten, in denen sich Haut nur berührt
       (Kniekehle, Hüfte), bleiben ohne Linie.
     Der Saum direkt am Außenrand zählt nicht (dort springt alles, sonst wachsen Stummel nach innen).
     Gelenke bekommen nie eine Linie, denn dort liegen Nachbarn nebeneinander.
Danach: angefangene Linien laufen weiter (zwei Schwellen), kurze Reste fallen weg, Linien werden geglättet und auf
eine feste Breite gebracht.
"""
import math

import bpy

INK = (0.0030, 0.0030, 0.0030)  # #0B0B0B linear
DICHTE = 0.16       # Anteil Linie im Umkreis, darunter gilt ein Stück als Rest und fällt weg
GLATT = 7           # Glättung der Innenlinien in Pixeln (bei 1800 px Bildkante)
RUHE_WEIT = 0.22    # ab diesem Abstand in der Ruhepose immer eine Linie (auch bei bloßer Berührung); 0.10 war zu
                    # wenig: die Hüftfalte zählte als "weit" und bekam eine zackige Linie
TIEFE = 0.02        # so weit (in Körperhöhen) muss ein Teil vor dem anderen liegen, damit es als Überdeckung zählt
RUHE_SPRUNG = 0.035  # ab diesem Abstand in der Ruhepose (in Körperhöhen) gibt es eine Linie

BLICK = {"vorn": 0, "seite": 90, "hinten": 180, "schraeg": 35, "seite_links": -90, "schraeg_hinten": 145}


def _menu(node, name, value):
    try:
        node.inputs[name].default_value = value
    except Exception as e:  # Namen der Auswahl-Felder ändern sich zwischen Blender-Versionen
        print(f"[stil] {node.bl_idname}.{name}={value!r} nicht gesetzt: {e}")


def setup_outline(scene, size, cam_dist=8.0, width=None, hals_getrennt=False):
    """size = Körperhöhe H. width = halbe Linienbreite in Pixeln (Standard: 0,17 % der kürzeren Bildkante)."""
    vl = scene.view_layers[0]
    vl.use_pass_mist = True
    ms = scene.world.mist_settings
    ms.start = cam_dist - size * 2; ms.depth = size * 4; ms.falloff = "LINEAR"
    for nm in ("ruhe", "fest"):
        if nm not in [a.name for a in vl.aovs]:
            a = vl.aovs.add(); a.name = nm; a.type = "COLOR"
    res = min(scene.render.resolution_x, scene.render.resolution_y) * scene.render.resolution_percentage / 100
    width = width if width is not None else max(1, round(res * 0.0017))

    old = bpy.data.node_groups.get("Rand")
    if old:
        bpy.data.node_groups.remove(old)
    t = bpy.data.node_groups.new("Rand", "CompositorNodeTree")
    t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = t
    N, L = t.nodes.new, t.links.new
    rl = N("CompositorNodeRLayers")

    def edge(sock, lo, hi, kind="Sobel", vec=False):
        """Kantenstärke eines Passes -> 0/1."""
        f = N("CompositorNodeFilter"); _menu(f, "Type", kind)
        L(sock, f.inputs["Image"])
        src = f.outputs["Image"]
        if vec:  # Farbe: Länge über alle Kanäle
            ln = N("ShaderNodeVectorMath"); ln.operation = "LENGTH"
            L(src, ln.inputs[0]); src = ln.outputs["Value"]
        else:
            ab = N("ShaderNodeMath"); ab.operation = "ABSOLUTE"
            L(src, ab.inputs[0]); src = ab.outputs[0]
        m = N("ShaderNodeMapRange"); m.clamp = True
        m.inputs["From Min"].default_value = lo; m.inputs["From Max"].default_value = hi
        L(src, m.inputs["Value"])
        return m.outputs["Result"]

    def grow(sock, px):
        d = N("CompositorNodeDilateErode"); d.inputs["Size"].default_value = int(px); _menu(d, "Type", "Distance")
        L(sock, d.inputs["Mask"])
        return d.outputs["Mask"]

    def op(kind, a, b):
        m = N("ShaderNodeMath"); m.operation = kind
        L(a, m.inputs[0]); L(b, m.inputs[1])
        return m.outputs[0]

    aussen = edge(rl.outputs["Alpha"], 0.5, 0.6)
    fest = edge(rl.outputs["fest"], 0.5, 0.6, vec=True)
    # Sprung im Ruhe-Ort: zwei Stellen, die in der Ruhepose weit auseinander liegen, treffen im Bild aufeinander.
    # Zwei Schwellen: eine Linie beginnt nur bei einem klaren Sprung (stark), läuft dann aber weiter, solange noch
    # ein kleiner Sprung da ist (schwach). So wird nichts gestrichelt und es bleiben keine einzelnen Reste.
    k = res / 1800  # alle Pixelmaße gelten für 1800 px und wachsen mit der Auflösung
    px = lambda v: max(1, round(v * k))
    def ruhe(j):  # Sprung im Ruhe-Ort von mindestens j Körperhöhen
        return edge(rl.outputs["ruhe"], j * 0.3, j * 0.33, kind="Laplace", vec=True)

    def tiefe(d):  # Tiefensprung von mindestens d Körperhöhen (Nebel-Pass reicht über 4 Körperhöhen)
        return edge(rl.outputs["Mist"], d / 4 * 0.3, d / 4 * 0.33, kind="Laplace")

    # Weit auseinander (Ferse am Po, Hand am Bein): immer eine Linie, auch bei bloßer Berührung.
    # Nah beieinander (Nachbar-Glieder: Kniekehle, Hüftfalte, Achsel): nur, wenn das eine Teil wirklich VOR dem
    # anderen liegt. Wo sich Haut in einer Falte nur berührt oder durchdringt, gibt es keine Linie, denn diese
    # Schnittkanten sind zackig und sehen wie Fehler aus (Dean 2026-12-06).
    # Am Außenrand springen beide Pässe immer (dahinter ist nichts). Dieser Saum zählt nicht als Innenlinie, sonst
    # wachsen vom Rand überall kurze Stummel nach innen (Hals, Ansatz der Beinlinie; Dean 2026-12-06).
    voll = N("ShaderNodeMapRange"); voll.clamp = True
    voll.inputs["From Min"].default_value = 0.98; voll.inputs["From Max"].default_value = 0.99
    L(rl.outputs["Alpha"], voll.inputs["Value"])
    drin = grow(voll.outputs["Result"], -px(4))
    _ruhe, _tiefe = ruhe, tiefe
    ruhe = lambda j: op("MINIMUM", _ruhe(j), drin)
    tiefe = lambda d: op("MINIMUM", _tiefe(d), drin)
    weit = ruhe(RUHE_WEIT)
    stark = op("MAXIMUM", weit, op("MINIMUM", ruhe(RUHE_SPRUNG), grow(tiefe(TIEFE), px(1))))
    schwach = op("MAXIMUM", weit, op("MINIMUM", ruhe(RUHE_SPRUNG * 0.45), grow(tiefe(TIEFE * 0.5), px(1))))
    schwach = grow(grow(schwach, px(2)), -px(2))
    innen = op("MINIMUM", schwach, grow(stark, px(14)))
    innen = op("MINIMUM", schwach, grow(innen, px(14)))
    # kurze Reste entfernen: weichzeichnen und nur behalten, wo im Umkreis genug Linie liegt
    bl = N("CompositorNodeBlur"); bl.inputs["Size"].default_value = (px(10), px(10))
    L(innen, bl.inputs["Image"])
    dicht = N("ShaderNodeMapRange"); dicht.clamp = True
    dicht.inputs["From Min"].default_value = DICHTE; dicht.inputs["From Max"].default_value = DICHTE * 1.1
    L(bl.outputs["Image"], dicht.inputs["Value"])
    innen = op("MINIMUM", innen, grow(dicht.outputs["Result"], px(6)))
    # Linie glätten und auf eine feste Breite bringen: dick machen, weichzeichnen, hart schneiden, wieder verschlanken.
    # Kleine Wellen (z. B. wo sich Haut in einer Falte durchdringt) verschwinden, die Linie wird ein ruhiger Strich.
    b2 = N("CompositorNodeBlur"); b2.inputs["Size"].default_value = (px(GLATT), px(GLATT))
    L(grow(innen, px(GLATT)), b2.inputs["Image"])
    hart = N("ShaderNodeMapRange"); hart.clamp = True
    hart.inputs["From Min"].default_value = 0.48; hart.inputs["From Max"].default_value = 0.52
    L(b2.outputs["Image"], hart.inputs["Value"])
    innen = grow(hart.outputs["Result"], -px(GLATT - 1))
    linie = op("MAXIMUM", op("MAXIMUM", aussen, fest), innen)
    linie = grow(grow(linie, px(3)), -px(3))  # winzige helle Einschlüsse zwischen zwei Linien schließen
    linie = grow(linie, width)

    # Tinte über das Bild legen; die Deckkraft wächst um die Linie mit (für durchsichtigen Hintergrund)
    mix = N("ShaderNodeMix"); mix.data_type = "RGBA"; mix.inputs["B"].default_value = (*INK, 1)
    L(linie, mix.inputs["Factor"]); L(rl.outputs["Image"], mix.inputs["A"])
    alpha = op("MAXIMUM", rl.outputs["Alpha"], linie)
    sa = N("CompositorNodeSetAlpha"); _menu(sa, "Type", "Replace Alpha")
    L(mix.outputs["Result"], sa.inputs["Image"]); L(alpha, sa.inputs["Alpha"])
    out = N("NodeGroupOutput")
    L(sa.outputs["Image"], out.inputs[0])

    # Hals: getrennt = Kopf ist ein festes Teil (Kreis immer geschlossen); verbunden = Kopf zählt zum Körper
    for ob in bpy.data.objects:
        if ob.type == "MESH" and ob.get("fest_kopf") is not None:
            a = ob.data.color_attributes.get("fest")
            col = tuple(ob["fest_kopf"]) if hals_getrennt else (0.0, 0.0, 0.0)
            a.data.foreach_set("color", [c for _ in a.data for c in (*col, 1.0)])
    return t


def place_camera(scene, blick, mitte, ausschnitt, dist=8.0, neigung=0.0):
    """Orthografische Kamera. blick = Name aus BLICK oder Winkel in Grad (0 = von vorn, 90 = von der Seite)."""
    cam = scene.camera
    ang = math.radians(BLICK.get(blick, blick) if isinstance(blick, str) else blick)
    el = math.radians(neigung)
    cam.data.type = "ORTHO"; cam.data.ortho_scale = ausschnitt
    cam.location = (mitte[0] + dist * math.sin(ang) * math.cos(el), mitte[1] - dist * math.cos(ang) * math.cos(el),
                    mitte[2] + dist * math.sin(el))
    cam.rotation_euler = (math.radians(90) - el, 0, ang)
