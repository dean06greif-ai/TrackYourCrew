"""Meshy-Hände (fünf Finger) durch Cartoon-Hände ersetzen (Dean 2026-12-03): Faust wie im Profilbild
(runder Block, Daumen vorn, Knöchel-Linien) und offene Fäustling-Hand (Handfläche + Daumen, keine Finger).

  blender -b --factory-startup -P haende.py -- <model.glb> <ausgabeordner>

Ausgabe: repninja_faust.glb (Faust an beiden Armen), haende_vorschau_*.png
"""
import math
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = Path(args[0]), Path(args[1])
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
bpy.ops.import_scene.gltf(filepath=str(SRC))
body = [o for o in scene.objects if o.type == "MESH"][0]
body.name = "Koerper"
me = body.data
W = body.matrix_world
zmax = max((W @ v.co).z for v in me.vertices)

SKIN = (0.965, 0.933, 0.863)
INK = (0.04, 0.04, 0.04)


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def mat(name, color, rough=0.55):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*lin(color), 1)
    b.inputs["Roughness"].default_value = rough
    return m


M_SKIN = mat("HandHaut", SKIN)
M_INK = mat("HandLinie", INK, 0.8)

# ---------- Hände messen und abschneiden ----------
CUT = 0.83  # Anteil der Armlänge, ab dem die Meshy-Hand beginnt (Dichtesprung der Netzpunkte)
sides = {}
for side in (1, -1):
    pts = [W @ v.co for v in me.vertices]
    tip = max(pts, key=lambda p: p.x * side)
    sh = Vector((0.12 * side, 0, zmax * 0.74))
    u = (tip - sh).normalized()
    L = (tip - sh).length
    wrist = sh + u * (L * CUT)
    near = [((p - sh) - u * (p - sh).dot(u)).length for p in pts
            if p.x * side > 0.1 and abs((p - sh).dot(u) - L * (CUT - 0.06)) < 0.02]
    near.sort()
    r = near[len(near) // 2] if near else 0.035
    sides[side] = dict(u=u, wrist=wrist, r=r, sh=sh, L=L)
    print("[h] Seite", side, "Handgelenk", tuple(round(c, 3) for c in wrist), "Unterarm-Radius", round(r, 4))

bm = bmesh.new()
bm.from_mesh(me)
kill = []
inv = W.inverted()
for v in bm.verts:
    p = W @ v.co
    for side, s in sides.items():
        if p.x * side > 0.1 and (p - s["sh"]).dot(s["u"]) > s["L"] * CUT:
            kill.append(v)
            break
bmesh.ops.delete(bm, geom=kill, context="VERTS")
bm.to_mesh(me)
bm.free()


# ---------- Hand bauen ----------
def frame_for(side):
    s = sides[side]
    a = s["u"]                                   # den Arm hinunter
    f = Vector((0, -1, 0)); f = (f - a * f.dot(a)).normalized()  # nach vorn
    o = a.cross(f) * side                        # nach außen
    return a, f, o


def blob(name, center, axes, size, levels=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=center)
    ob = bpy.context.active_object
    ob.name = name
    a, f, o = axes
    ob.matrix_world = Matrix.Translation(center) @ Matrix((
        (o.x * size[0], f.x * size[1], a.x * size[2], 0),
        (o.y * size[0], f.y * size[1], a.y * size[2], 0),
        (o.z * size[0], f.z * size[1], a.z * size[2], 0),
        (0, 0, 0, 1)))
    m = ob.modifiers.new("rund", "SUBSURF"); m.levels = m.render_levels = levels
    bpy.ops.object.shade_smooth()
    ob.data.materials.append(M_SKIN)
    return ob


def capsule(name, p0, p1, radius, material=None):
    d = p1 - p0
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=radius, depth=d.length, location=(p0 + p1) / 2)
    ob = bpy.context.active_object
    ob.name = name
    ob.rotation_mode = "QUATERNION"
    ob.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    for end in (p0, p1):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=radius, location=end)
        cap = bpy.context.active_object
        cap.data.materials.append(material or M_SKIN)
        bpy.ops.object.shade_smooth()
        cap.parent = ob
        cap.matrix_parent_inverse = ob.matrix_world.inverted()
    ob.data.materials.append(material or M_SKIN)
    bpy.ops.object.shade_smooth()
    return ob


def fist(side):
    """Faust: runder Block etwas breiter als lang, Daumen vorn quer, drei Knöchel-Linien vorn unten."""
    a, f, o = frame_for(side)
    s = sides[side]
    R = s["r"]
    c = s["wrist"] + a * (R * 1.45)
    parts = [blob(f"Faust_{side}", c, (a, f, o), (R * 2.7, R * 2.45, R * 2.6))]
    # Daumen: liegt vorn quer über den Fingern (wie im Profilbild)
    t0 = c + f * (R * 1.05) - o * (R * 0.95) - a * (R * 0.15)
    t1 = c + f * (R * 1.12) + o * (R * 0.15) + a * (R * 0.35)
    parts.append(capsule(f"Daumen_{side}", t0, t1, R * 0.5))
    # Knöchel-Linien: kurze dunkle Kerben auf der Vorderseite unten
    for i, k in enumerate((-0.55, 0.0, 0.55)):
        p0 = c + f * (R * 1.08) + o * (R * (k + 0.1)) + a * (R * 0.75)
        p1 = c + f * (R * 0.95) + o * (R * (k + 0.1)) + a * (R * 1.12)
        parts.append(capsule(f"Knoechel_{side}_{i}", p0, p1, R * 0.07, M_INK))
    return parts


def mitten(side):
    """Offene Hand: flache Fäustling-Fläche + abgespreizter Daumen, keine Finger."""
    a, f, o = frame_for(side)
    s = sides[side]
    R = s["r"]
    c = s["wrist"] + a * (R * 1.9)
    parts = [blob(f"Faeustling_{side}", c, (a, f, o), (R * 2.6, R * 1.25, R * 3.6))]
    t0 = s["wrist"] + a * (R * 1.0) + f * (R * 0.3)
    t1 = t0 + (f * 0.55 + a * 0.6 - o * 0.15).normalized() * (R * 1.9)
    parts.append(capsule(f"DaumenOffen_{side}", t0, t1, R * 0.55))
    return parts


# ---------- Licht, Kamera ----------
world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.12, 0.12, 0.12, 1)
sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN")); scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sun.data.energy = 3.5
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = "ORTHO"
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scene.render.engine = eng; break
    except TypeError:
        pass
scene.render.resolution_x = scene.render.resolution_y = 900
scene.view_settings.view_transform = "Standard"


def shoot(name, target, scale, ang):
    a = math.radians(ang)
    cam.data.ortho_scale = scale
    cam.location = (target.x + 4 * math.sin(a), target.y - 4 * math.cos(a), target.z)
    cam.rotation_euler = (math.radians(90), 0, a)
    scene.render.filepath = str(OUT / name)
    bpy.ops.render.render(write_still=True)


fists = fist(1) + fist(-1)
center = Vector((0, 0, 0))
shoot("haende_vorschau_faust_ganz.png", center, 2.1, 0)
hR = sides[1]["wrist"]
shoot("haende_vorschau_faust_nah.png", hR, 0.42, 0)
shoot("haende_vorschau_faust_nah_seite.png", hR, 0.42, 90)

# Für den Export: Faust-Variante mit dem Körper (ohne Ränder, Material separat)
for ob in list(scene.objects):
    ob.select_set(ob.type == "MESH")
bpy.ops.export_scene.gltf(filepath=str(OUT / "repninja_faust.glb"), use_selection=True, export_apply=True)

for ob in fists:
    for ch in ob.children:
        bpy.data.objects.remove(ch)
    bpy.data.objects.remove(ob)
mitten(1); mitten(-1)
shoot("haende_vorschau_offen_nah.png", hR, 0.42, 0)
shoot("haende_vorschau_offen_nah_seite.png", hR, 0.42, 90)
print("[h] fertig")
