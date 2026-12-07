"""Aussehen einer Figur im Clip, modular pro Figur (Dean 2026-12-07).

Voreinstellung über "figur" in der Clip-Beschreibung, jede Einzeloption darin überschreibbar:
  "repninja" (Hauptfigur): Stirnband + Schleife, weiche Schattierung, Neon-Glow, Bodenschatten
  "neben"   (Nebenfiguren): schlichtes Strichmännchen, kein Stirnband, keine Schattierung, kein Glow, Bodenschatten
Optionen: linien ("freestyle" | "kompositor" = alte Bild-Umrisse), schattierung, glow (Farbe als Hex oder false),
  bodenschatten, stirnband, schleife, linie_aussen / linie_innen (Pixel bei 2160 px Bildhöhe).
Ausgabe bleibt durchsichtig; Glow und Bodenschatten (beide in mach_clip.py ins Bild gezeichnet) sind halbdurchsichtig und passen auf hellen und dunklen Grund.

Linien: Standard sind die Bild-Umrisse aus stil.py mit kräftigem Außenrand (aussen_faktor). Freestyle (in Blender
eingebaut) ist als Option da, braucht aber ein sauberes, einteiliges Modell: an unserer Figur überlappen Hals, Kopf
und Füße, dort zeichnet Freestyle Kritzel (Test 2026-12-07).
"""
import bpy
from mathutils import Vector

from look_vor import optionen  # noqa: F401

INK = (0.0033, 0.0033, 0.0033)  # linear = sRGB #0B0B0B


def _lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def _lineset(fs, name, dicke, aussen, k):
    ls = fs.linesets.new(name)
    ls.select_by_visibility = True; ls.visibility = "VISIBLE"
    ls.select_by_edge_types = True
    for e in ("select_silhouette", "select_border", "select_crease", "select_contour", "select_external_contour",
              "select_material_boundary", "select_suggestive_contour", "select_ridge_valley", "select_edge_mark"):
        setattr(ls, e, False)
    if aussen:
        ls.select_external_contour = True
    else:
        ls.select_silhouette = True; ls.select_border = True
    st = ls.linestyle
    st.color = INK; st.thickness = dicke * k; st.caps = "ROUND"; st.thickness_position = "CENTER"
    st.use_chaining = True; st.chaining = "PLAIN"; st.use_same_object = False
    m = st.thickness_modifiers.new("Spitz", "ALONG_STROKE")
    m.mapping = "CURVE"; m.blend = "MULTIPLY"
    pts = m.curve.curves[0].points
    pts[0].location = (0, 0.55); pts[1].location = (1, 0.55)
    pts.new(0.5, 1.0); m.curve.update()
    return ls


def freestyle(scene, o, ohne_linien=()):
    """Bild-Umrisse aus, Freestyle-Linien an. ohne_linien: Objekte ohne eigene Linien (z. B. Bodenschatten)."""
    t = scene.compositing_node_group
    if t:
        rl = next(nd for nd in t.nodes if nd.bl_idname == "CompositorNodeRLayers")
        go = next(nd for nd in t.nodes if nd.bl_idname == "NodeGroupOutput")
        t.links.new(rl.outputs["Image"], go.inputs[0])
    r = scene.render
    r.use_freestyle = True; r.line_thickness_mode = "ABSOLUTE"
    fs = scene.view_layers[0].freestyle_settings
    fs.as_render_pass = False
    for ls in list(fs.linesets):
        fs.linesets.remove(ls)
    k = r.resolution_y / 2160
    ohne = bpy.data.collections.get("ohne_linien") or bpy.data.collections.new("ohne_linien")
    for ob in ohne_linien:
        if ob.name not in ohne.objects:
            ohne.objects.link(ob)
    for name, d, aussen in (("innen", o["linie_innen"], False), ("aussen", o["linie_aussen"], True)):
        ls = _lineset(fs, name, d, aussen, k)
        ls.select_by_collection = True; ls.collection = ohne; ls.collection_negation = "EXCLUSIVE"
    # Hals-Zylinder doppelt den Halsstumpf des Körpers (der reicht schon bis in den Kopf): sonst zwei Linien am Hals
    hals = bpy.data.objects.get("Hals")
    if hals:
        hals.hide_render = True


def schattierung(scene):
    """Weiche Schattierung: Schattenseite unten rechts, kleiner Glanz, Licht immer von links oben (zur Kamera)."""
    farben = {"Haut": ((0.80, 0.74, 0.64), (0.965, 0.933, 0.863), (0.965, 0.933, 0.863)),
              "Kopf": ((0.80, 0.74, 0.64), (0.965, 0.933, 0.863), (0.99, 0.97, 0.92)),
              "Neon": ((0.55, 0.75, 0.0), (0.80, 1.0, 0.0), (0.80, 1.0, 0.0)),
              "NeonBlitz": ((0.55, 0.75, 0.0), (0.80, 1.0, 0.0), (0.80, 1.0, 0.0))}
    for nm, (dark, light, hi) in farben.items():
        mat = bpy.data.materials.get(nm)
        ramp = mat and next((nd for nd in mat.node_tree.nodes if nd.bl_idname == "ShaderNodeValToRGB"), None)
        if not ramp:
            continue
        cr = ramp.color_ramp; cr.interpolation = "EASE"
        while len(cr.elements) > 2:
            cr.elements.remove(cr.elements[-1])
        cr.elements[0].position = 0.22; cr.elements[0].color = (*_lin(dark), 1)
        cr.elements[1].position = 0.40; cr.elements[1].color = (*_lin(light), 1)
        cr.elements.new(0.80).color = (*_lin(light), 1)
        cr.elements.new(0.98).color = (*_lin(hi), 1)
    sun = bpy.data.objects.get("Sonne")
    if sun:
        d = (scene.camera.matrix_world.to_3x3() @ Vector((-0.85, 0.45, 0.35))).normalized()
        sun.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); sun.data.energy = 3.0


def flach():
    """Ohne Schattierung: eine Farbe je Material (Nebenfiguren)."""
    for mat in bpy.data.materials:
        ramp = mat.use_nodes and next((nd for nd in mat.node_tree.nodes if nd.bl_idname == "ShaderNodeValToRGB"), None)
        if ramp:
            hell = tuple(ramp.color_ramp.elements[-1].color)
            for e in ramp.color_ramp.elements:
                e.color = hell
