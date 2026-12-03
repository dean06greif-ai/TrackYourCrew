"""RepNinja als 3D-Figur in Blender bauen (Dean 2026-12-03): einfache Formen, Toon-Look wie Deans 2D-Vorlage.

  "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" -b --factory-startup -P build_repninja.py -- <ausgabeordner>

Erzeugt:
  repninja.blend           Figur in T-Pose mit Materialien (für alles Weitere)
  repninja_tpose.fbx       nur die Figur (ein Netz) für Mixamo
  look_vorn.png, look_seite.png, look_34.png   Toon-Render zum Prüfen
Maße: Figur ca. 2 Einheiten hoch, Kopf = knapp ein Viertel der Höhe (wie im Character Sheet).
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(sys.argv[sys.argv.index("--") + 1]) if "--" in sys.argv else Path.cwd()
OUT.mkdir(parents=True, exist_ok=True)

SKIN = (0.965, 0.933, 0.863)       # #F6EEDC
SKIN_DARK = (0.87, 0.81, 0.71)     # Schattenstufe
NEON = (0.80, 1.0, 0.0)            # #CCFF00
NEON_DARK = (0.60, 0.80, 0.0)
INK = (0.043, 0.043, 0.043)        # #0B0B0B


def lin(c):  # sRGB -> linear für Materialfarben
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


# ---------- Szene leeren ----------
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------- Materialien ----------
def toon(name, light, dark, cut=0.45):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    dif = nt.nodes.new("ShaderNodeBsdfDiffuse")
    s2r = nt.nodes.new("ShaderNodeShaderToRGB")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    emi = nt.nodes.new("ShaderNodeEmission")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*lin(dark), 1)
    ramp.color_ramp.elements[1].position = cut
    ramp.color_ramp.elements[1].color = (*lin(light), 1)
    nt.links.new(dif.outputs[0], s2r.inputs[0])
    nt.links.new(s2r.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], emi.inputs[0])
    nt.links.new(emi.outputs[0], out.inputs[0])
    return m


def flat(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    if bsdf:
        nt.nodes.remove(bsdf)
    emi = nt.nodes.new("ShaderNodeEmission")
    emi.inputs[0].default_value = (*lin(color), 1)
    nt.links.new(emi.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m


M_SKIN = toon("Haut", SKIN, SKIN_DARK, cut=0.78)
M_NEON = toon("Neon", NEON, NEON_DARK)
M_INK = flat("Tinte", INK)
M_OUTLINE = flat("Rand", INK)
M_OUTLINE.use_backface_culling = True  # umgedrehte Hülle: nur die Rückseite ist sichtbar = Rand


def add_outline(obj, thickness=0.018):
    """Dicker schwarzer Rand über eine nach außen geschobene, umgedrehte Hülle."""
    obj.data.materials.append(M_OUTLINE)
    mod = obj.modifiers.new("Rand", "SOLIDIFY")
    mod.thickness = thickness
    mod.offset = 1.0
    mod.use_flip_normals = True
    mod.use_rim = False
    mod.material_offset = len(obj.data.materials) - 1


# ---------- Körper: Skelettlinien mit dem Skin-Modifier (ein durchgehendes Netz) ----------
# Punkte (x links/rechts, y vorn(-)/hinten(+), z hoch) und Radius
P = {
    "becken": ((0, 0, 0.92), 0.075),
    "bauch": ((0, 0, 1.08), 0.074),
    "brust": ((0, 0, 1.26), 0.08),
    "hals_u": ((0, 0, 1.40), 0.05),
    "hals_o": ((0, 0, 1.50), 0.045),
    "schulter_r": ((0.13, 0, 1.33), 0.06), "ellbogen_r": ((0.44, 0, 1.33), 0.052),
    "hand_r": ((0.72, 0, 1.33), 0.05), "faust_r": ((0.78, 0, 1.33), 0.062),
    "schulter_l": ((-0.13, 0, 1.33), 0.06), "ellbogen_l": ((-0.44, 0, 1.33), 0.052),
    "hand_l": ((-0.72, 0, 1.33), 0.05), "faust_l": ((-0.78, 0, 1.33), 0.062),
    "huefte_r": ((0.06, 0, 0.88), 0.06), "knie_r": ((0.075, 0, 0.48), 0.055),
    "knoechel_r": ((0.085, 0, 0.09), 0.05), "zeh_r": ((0.09, -0.10, 0.06), 0.06),
    "huefte_l": ((-0.06, 0, 0.88), 0.06), "knie_l": ((-0.075, 0, 0.48), 0.055),
    "knoechel_l": ((-0.085, 0, 0.09), 0.05), "zeh_l": ((-0.09, -0.10, 0.06), 0.06),
}
E = [("becken", "bauch"), ("bauch", "brust"), ("brust", "hals_u"), ("hals_u", "hals_o"),
     ("brust", "schulter_r"), ("schulter_r", "ellbogen_r"), ("ellbogen_r", "hand_r"), ("hand_r", "faust_r"),
     ("brust", "schulter_l"), ("schulter_l", "ellbogen_l"), ("ellbogen_l", "hand_l"), ("hand_l", "faust_l"),
     ("becken", "huefte_r"), ("huefte_r", "knie_r"), ("knie_r", "knoechel_r"), ("knoechel_r", "zeh_r"),
     ("becken", "huefte_l"), ("huefte_l", "knie_l"), ("knie_l", "knoechel_l"), ("knoechel_l", "zeh_l")]
names = list(P)
mesh = bpy.data.meshes.new("Koerper")
mesh.from_pydata([P[n][0] for n in names], [(names.index(a), names.index(b)) for a, b in E], [])
body = bpy.data.objects.new("Koerper", mesh)
scene.collection.objects.link(body)
skin = body.modifiers.new("Skin", "SKIN")
for i, n in enumerate(names):
    r = P[n][1]
    body.data.skin_vertices[0].data[i].radius = (r, r)
body.data.skin_vertices[0].data[0].use_root = True
sub = body.modifiers.new("Glatt", "SUBSURF")
sub.levels = sub.render_levels = 2
bpy.context.view_layer.objects.active = body
body.select_set(True)
bpy.ops.object.modifier_apply(modifier="Skin")
bpy.ops.object.modifier_apply(modifier="Glatt")
bpy.ops.object.shade_smooth()
body.data.materials.append(M_SKIN)

# ---------- Kopf ----------
HEAD_C = Vector((0, 0, 1.74))
HEAD_R = 0.25
bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=HEAD_R, location=HEAD_C)
head = bpy.context.active_object
head.name = "Kopf"
bpy.ops.object.shade_smooth()
head.data.materials.append(M_SKIN)

# Augen: böse Mandelform = abgeflachte, gekippte Kugel, knapp über der Kopfoberfläche
def eye(side):
    x = 0.095 * side
    z = HEAD_C.z - 0.055
    y = -math.sqrt(max(HEAD_R ** 2 - x ** 2 - (z - HEAD_C.z) ** 2, 0)) + 0.012
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=1, location=(x, y, z))
    e = bpy.context.active_object
    e.name = f"Auge_{'r' if side > 0 else 'l'}"
    e.scale = (0.095, 0.025, 0.05)
    e.rotation_euler = (math.radians(-8), 0, 0)
    e.rotation_euler.y = math.radians(16 * side)  # innen tiefer = böser Blick
    bpy.ops.object.shade_smooth()
    e.data.materials.append(M_INK)
    # obere Kante gerade abschneiden: Boolean mit einer Kiste über dem Auge
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, y, z + 0.036))
    cut = bpy.context.active_object
    cut.scale = (0.26, 0.12, 0.05)
    cut.rotation_euler.y = math.radians(16 * side)
    b = e.modifiers.new("oben_gerade", "BOOLEAN")
    b.object = cut
    b.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = e
    bpy.ops.object.modifier_apply(modifier="oben_gerade")
    bpy.data.objects.remove(cut)
    return e


eyes = [eye(1), eye(-1)]

# ---------- Stirnband ----------
bpy.ops.mesh.primitive_cylinder_add(vertices=96, radius=HEAD_R * 1.02, depth=0.12,
                                    location=(0, 0, HEAD_C.z + 0.06))
band = bpy.context.active_object
band.name = "Stirnband"
band.rotation_euler.x = math.radians(-4)
bpy.ops.object.shade_smooth()
band.data.materials.append(M_NEON)
# Deckel weg (nur der Ring zählt), sonst sieht man ihn von oben
import bmesh
bm = bmesh.new(); bm.from_mesh(band.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.9], context="FACES")
bm.to_mesh(band.data); bm.free()
band.modifiers.new("Dicke", "SOLIDIFY").thickness = 0.01


# Bänder hinten rechts (flache Streifen) mit Blitz
def ribbon(name, tip, width):
    root = Vector((HEAD_R * 0.85, HEAD_R * 0.55, HEAD_C.z + 0.07))
    d = (Vector(tip) - root)
    n = Vector((0, 0, 1)).cross(d).normalized() if abs(d.z) < 0.9 * d.length else Vector((1, 0, 0))
    up = Vector((0, 0, 1))
    w0, w1 = width * 0.5, width
    verts = [root - up * w0 / 2, root + up * w0 / 2, Vector(tip) + up * w1 / 2, Vector(tip) - up * w1 / 2]
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [(0, 1, 2, 3)])
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.data.materials.append(M_NEON)
    ob.modifiers.new("Dicke", "SOLIDIFY").thickness = 0.012
    return ob


rib1 = ribbon("Band_oben", (HEAD_R + 0.30, HEAD_R * 0.9, HEAD_C.z + 0.16), 0.12)
rib2 = ribbon("Band_unten", (HEAD_R + 0.22, HEAD_R * 0.8, HEAD_C.z - 0.06), 0.10)

# Blitz als flache schwarze Form auf dem oberen Band (Seitenfläche)
bolt_pts = [(0.012, 0.045), (-0.025, -0.004), (0.0, -0.004), (-0.012, -0.045), (0.025, 0.006), (0.0, 0.006)]
mid = (Vector((HEAD_R * 0.85, HEAD_R * 0.55, HEAD_C.z + 0.07)) * 0.35 + Vector((HEAD_R + 0.30, HEAD_R * 0.9, HEAD_C.z + 0.16)) * 0.65)
me = bpy.data.meshes.new("Blitz")
me.from_pydata([(mid.x + u * 1.7, mid.y - 0.02, mid.z + v * 1.7) for u, v in bolt_pts], [], [tuple(range(len(bolt_pts)))])
bolt = bpy.data.objects.new("Blitz", me)
scene.collection.objects.link(bolt)
bolt.data.materials.append(M_INK)

# ---------- Ränder ----------
for ob in (body, head, band, rib1, rib2):
    add_outline(ob, 0.016 if ob in (band, rib1, rib2) else 0.02)

# ---------- Licht, Kamera, Render ----------
world = bpy.data.worlds.new("Welt")
scene.world = world
world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
sun = bpy.data.objects.new("Sonne", bpy.data.lights.new("Sonne", "SUN"))
scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(55), math.radians(35), math.radians(-35))
sun.data.energy = 3

cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera"))
scene.collection.objects.link(cam)
scene.camera = cam
cam.data.type = "ORTHO"
cam.data.ortho_scale = 2.35

for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scene.render.engine = eng
        break
    except TypeError:
        continue
scene.render.resolution_x = scene.render.resolution_y = 1080
scene.render.film_transparent = False
scene.view_settings.view_transform = "Standard"


def shot(name, loc, rot):
    cam.location = loc
    cam.rotation_euler = rot
    scene.render.filepath = str(OUT / name)
    bpy.ops.render.render(write_still=True)


Z = 1.05
shot("look_vorn.png", (0, -6, Z), (math.radians(90), 0, 0))
shot("look_seite.png", (6, 0, Z), (math.radians(90), 0, math.radians(90)))
shot("look_34.png", (4.2, -4.2, Z), (math.radians(90), 0, math.radians(45)))

bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "repninja.blend"))

# Für Mixamo: Körper + Kopf + Augen + Stirnband zu einem Netz, ohne Rand-Hülle
for ob in bpy.data.objects:
    ob.select_set(False)
export = [body, head, band, rib1, rib2, bolt] + eyes
for ob in export:
    ob.select_set(True)
bpy.context.view_layer.objects.active = body
bpy.ops.export_scene.fbx(filepath=str(OUT / "repninja_tpose.fbx"), use_selection=True,
                         apply_scale_options="FBX_SCALE_ALL", use_mesh_modifiers=False)
print("[repninja] fertig")
