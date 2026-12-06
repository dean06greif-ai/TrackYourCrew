"""Gemeinsamer Look für alle RepNinja-Renders: Umrisse im Compositor, Kamera-Blickwinkel.

Umrisse (Dean 2026-12-06: keine Zufallslinien mehr am Hals und in der Bewegung). Vier Quellen, alle hart (an/aus):
  1. Außenrand: Kante der Deckkraft (Alpha).
  2. Feste Teile ("fest"-Farbe je Objekt: Kopf, Stirnband, Knoten, Bänder): immer eine Linie zum Nachbarn.
  3. Körperteil-Grenzen ("teil"-Farbe: Rumpf, Ober-/Unterarm, Ober-/Unterschenkel): Linie nur, wenn dort auch die
     Tiefe springt, also ein Glied wirklich vor einem anderen liegt. An Gelenken (Tiefe läuft durch) keine Linie.
  4. Großer Tiefensprung innerhalb eines Teils (z. B. Band faltet sich über sich selbst).
Falten im Netz erzeugen keine Linien mehr, weil die Flächenrichtung gar nicht mehr gefragt wird.
"""
import math

import bpy

INK = (0.0030, 0.0030, 0.0030)  # #0B0B0B linear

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
    for nm in ("teil", "fest"):
        if nm not in [a.name for a in vl.aovs]:
            a = vl.aovs.add(); a.name = nm; a.type = "COLOR"
    ms = scene.world.mist_settings
    ms.start = cam_dist - size; ms.depth = size * 2; ms.falloff = "LINEAR"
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
    teil = grow(edge(rl.outputs["teil"], 0.5, 0.6, vec=True), 2)
    tief_klein = edge(rl.outputs["Mist"], 0.0007, 0.0008, kind="Laplace")
    tief_gross = edge(rl.outputs["Mist"], 0.010, 0.011, kind="Laplace")
    innen = op("MAXIMUM", op("MINIMUM", teil, tief_klein), tief_gross)
    # Lücken schließen (Linie durchgehend statt gestrichelt), dann einzelne Pünktchen entfernen:
    # weichzeichnen und nur behalten, wo im Umkreis genug Linie liegt
    innen = grow(grow(innen, 3), -3)
    bl = N("CompositorNodeBlur"); bl.inputs["Size"].default_value = (7, 7)
    L(innen, bl.inputs["Image"])
    dicht = N("ShaderNodeMapRange"); dicht.clamp = True
    dicht.inputs["From Min"].default_value = 0.20; dicht.inputs["From Max"].default_value = 0.22
    L(bl.outputs["Image"], dicht.inputs["Value"])
    innen = op("MINIMUM", grow(innen, 1), dicht.outputs["Result"])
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
