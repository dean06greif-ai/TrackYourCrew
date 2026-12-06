"""Gemeinsamer Look für alle RepNinja-Renders: Umrisse im Compositor, Kamera-Blickwinkel.

Umrisse (Dean 2026-12-06: keine Zufallslinien, aber immer eine Linie, wo sich Körperteile überdecken oder berühren).
Drei Quellen, alle hart (an/aus), unabhängig von Bewegung und Blickwinkel:
  1. Außenrand: Kante der Deckkraft (Alpha).
  2. Feste Teile ("fest"-Farbe je Objekt: Stirnband, Knoten, Bänder): immer eine Linie zum Nachbarn.
  3. Haut ("ruhe" = Ort jedes Hautpunktes in der Ruhepose, wandert mit der Haut mit): Linie dort, wo im Bild zwei
     Stellen nebeneinander liegen, die in der Ruhepose mindestens RUHE_SPRUNG Körperhöhen auseinander sind. Das trifft
     jede Überdeckung und Berührung (Ferse am Po, Bein vor Bein, Arm vor Rumpf, Fuß vor dem Schienbein), aber nie
     ein Gelenk oder eine Falte, denn dort liegen Nachbarn nebeneinander. Die Tiefe wird nicht mehr gefragt.
"""
import math

import bpy

INK = (0.0030, 0.0030, 0.0030)  # #0B0B0B linear
DICHTE = 0.16       # Anteil Linie im Umkreis, darunter gilt ein Stück als Rest und fällt weg
RUHE_SPRUNG = 0.025  # ab diesem Abstand in der Ruhepose (in Körperhöhen) gibt es eine Linie

BLICK = {"vorn": 0, "seite": 90, "hinten": 180, "schraeg": 35, "seite_links": -90, "schraeg_hinten": 145}


def _menu(node, name, value):
    try:
        node.inputs[name].default_value = value
    except Exception as e:  # Namen der Auswahl-Felder ändern sich zwischen Blender-Versionen
        print(f"[stil] {node.bl_idname}.{name}={value!r} nicht gesetzt: {e}")


def setup_outline(scene, size, cam_dist=8.0, width=None, hals_getrennt=False):
    """size = Körperhöhe H. width = halbe Linienbreite in Pixeln (Standard: 0,17 % der kürzeren Bildkante)."""
    vl = scene.view_layers[0]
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
    stark = edge(rl.outputs["ruhe"], RUHE_SPRUNG * 0.3, RUHE_SPRUNG * 0.3 * 1.1, kind="Laplace", vec=True)
    schwach = edge(rl.outputs["ruhe"], RUHE_SPRUNG * 0.12, RUHE_SPRUNG * 0.12 * 1.1, kind="Laplace", vec=True)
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
    linie = op("MAXIMUM", op("MAXIMUM", aussen, fest), innen)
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
