"""RepNinja-Grundgerüst (Dean 2026-12-03): Meshy-Körper + eigene steckbare Teile, Toon-Look.

  blender -b --factory-startup -P grundgeruest.py -- <figur_ohne/model.glb> <ausgabeordner>

- Kopf samt eingebackenem Stirnband (4 starre Bänder) wird vom Meshy-Körper abgetrennt und durch eine saubere
  Kugel ersetzt (Größe/Lage aus dem Meshy-Kopf gemessen).
- Augen: flache Formen direkt auf der Kopfoberfläche (Shrinkwrap), austauschbar (Objekt "Augen_<art>").
- Stirnband: Ring + Knoten hinten + zwei Bänder (eigenes Teil "Stirnband", an/aus, Farbe frei). Die Bänder sind
  unterteilte Streifen, bereit für Stoff-Physik; im Stand hängen sie locker nach hinten unten.
- Toon: zwei Farbstufen, dicker schwarzer Rand (umgedrehte Hülle).
Speichert repninja_basis.blend und Prüfbilder.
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

SKIN, SKIN_D = (0.965, 0.933, 0.863), (0.84, 0.78, 0.68)
NEON, NEON_D = (0.80, 1.0, 0.0), (0.58, 0.78, 0.0)
INK = (0.043, 0.043, 0.043)


def lin(c):
    return tuple(((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c)


def toon(name, light, dark, cut=0.5):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new("ShaderNodeOutputMaterial"); dif = nt.nodes.new("ShaderNodeBsdfDiffuse")
    s2r = nt.nodes.new("ShaderNodeShaderToRGB"); ramp = nt.nodes.new("ShaderNodeValToRGB")
    emi = nt.nodes.new("ShaderNodeEmission")
    ramp.color_ramp.interpolation = "CONSTANT"
    ramp.color_ramp.elements[0].color = (*lin(dark), 1)
    ramp.color_ramp.elements[1].position = cut
    ramp.color_ramp.elements[1].color = (*lin(light), 1)
    nt.links.new(dif.outputs[0], s2r.inputs[0]); nt.links.new(s2r.outputs[0], ramp.inputs[0])
    nt.links.new(ramp.outputs[0], emi.inputs[0]); nt.links.new(emi.outputs[0], out.inputs[0])
    return m


def flat(name, color):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree
    nt.nodes.remove(nt.nodes["Principled BSDF"])
    e = nt.nodes.new("ShaderNodeEmission"); e.inputs[0].default_value = (*lin(color), 1)
    nt.links.new(e.outputs[0], nt.nodes["Material Output"].inputs[0])
    return m


M_SKIN = toon("Haut", SKIN, SKIN_D, 0.42)
M_NEON = toon("Neon", NEON, NEON_D, 0.42)
M_INK = flat("Tinte", INK)
M_RAND = flat("Rand", INK); M_RAND.use_backface_culling = True


def outline(ob, t):
    ob.data.materials.append(M_RAND)
    m = ob.modifiers.new("Rand", "SOLIDIFY")
    m.thickness = t / max(ob.matrix_world.to_scale()); m.offset = 1.0; m.use_flip_normals = True; m.use_rim = False
    m.material_offset = len(ob.data.materials) - 1


# ---------- Meshy-Körper laden ----------
bpy.ops.import_scene.gltf(filepath=str(SRC))
body = [o for o in scene.objects if o.type == "MESH"][0]
body.name = "Koerper"
arm = next((o for o in scene.objects if o.type == "ARMATURE"), None)
if arm:
    arm.data.pose_position = "REST"
    bpy.context.view_layer.update()
else:
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
me = body.data
BW = body.matrix_world.copy()
BWI = BW.inverted()
P = [BW @ v.co for v in me.vertices]
zmin, zmax = min(p.z for p in P), max(p.z for p in P)
H = zmax - zmin

# Kopf und Hals messen, nur linke Hälfte (x < 0): die Meshy-Bänder hängen rechts
def half_r(z, tol=H * 0.004):
    ring = [p for p in P if abs(p.z - z) < tol and p.x < 0]
    return max((math.hypot(p.x, p.y) for p in ring), default=0)


prof = [(zmax - H * 0.002 * i, half_r(zmax - H * 0.002 * i)) for i in range(1, 220)]
print('[g] profil', ' '.join(f'{z:.2f}:{r:.3f}' for z, r in prof[:200:6]))
# Kopfunterkante = erster starker Einbruch im Profil (Übergang Kopf -> Hals)
z_drop = next(prof[i][0] for i in range(10, len(prof)) if prof[i][1] < prof[i - 5][1] * 0.75)
HEAD_R = (zmax - z_drop) / 2
HEAD_C = Vector((0, 0, zmax - HEAD_R))
nk = [p for p in P if abs(p.z - (z_drop - H * 0.02)) < H * 0.01 and abs(p.x) < H * 0.06]
HEAD_C.y = sum(p.y for p in nk) / len(nk)
HEAD_C.x = sum(p.x for p in nk) / len(nk)
z_wide = HEAD_C.z
below = [t for t in prof if t[0] < z_wide - HEAD_R * 0.8]
neck_z = min(below[:60], key=lambda t: t[1])[0]
nk2 = [p for p in P if abs(p.z - neck_z) < H * 0.004 and abs(p.x - HEAD_C.x) < H * 0.06]
neck_r = (max(p.x for p in nk2) - min(p.x for p in nk2)) / 2
print(f"[g] Kopf Mitte {tuple(round(c, 3) for c in HEAD_C)} Radius {HEAD_R:.3f}; Hals z={neck_z:.3f} r={neck_r:.3f}")

# Alles oberhalb der Halsmitte entfernen (Kopf + starre Bänder)
cut_z = neck_z
bm = bmesh.new(); bm.from_mesh(me)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if (BW @ v.co).z > cut_z], context="VERTS")
# lose Reste (Bandstücke unterhalb des Schnitts) entfernen: nur das größte zusammenhängende Stück bleibt
bm.verts.ensure_lookup_table()
seen, parts = set(), []
for v in bm.verts:
    if v.index in seen:
        continue
    stack, comp = [v], []
    seen.add(v.index)
    while stack:
        x = stack.pop(); comp.append(x)
        for e in x.link_edges:
            o = e.other_vert(x)
            if o.index not in seen:
                seen.add(o.index); stack.append(o)
    parts.append(comp)
parts.sort(key=len, reverse=True)
small = [v for comp in parts if len(comp) < len(bm.verts) * 0.01 for v in comp]
bmesh.ops.delete(bm, geom=small, context="VERTS")
bm.to_mesh(me); bm.free()
me.materials.clear(); me.materials.append(M_SKIN)

for p in me.polygons:
    p.use_smooth = True

# ---------- Kopf ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=HEAD_R, location=HEAD_C)
head = bpy.context.active_object; head.name = "Kopf"
bpy.ops.object.shade_smooth(); head.data.materials.append(M_SKIN)
# Hals schließt die Lücke zwischen Körper und Kopf
neck_top = HEAD_C.z - HEAD_R * 0.7
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=neck_r * 0.92, depth=neck_top - cut_z + H * 0.08,
                                    location=(HEAD_C.x, HEAD_C.y, (neck_top + cut_z) / 2 - H * 0.025))
neck = bpy.context.active_object; neck.name = "Hals"
bpy.ops.object.shade_smooth(); neck.data.materials.append(M_SKIN)


# ---------- Augen (flach auf dem Kopf) ----------
def eye_shape(kind, side):
    """Augenform als Punktliste in der Ebene (x nach außen, z hoch), Einheit = Kopfradius."""
    if kind == "boese":
        # wie in Deans Vorlage: obere Kante gerade und nach innen abfallend, unten runder Bogen
        inner, outer = (-0.16, -0.03), (0.24, 0.13)
        arc = []
        for i in range(1, 16):
            t = i / 16
            x = outer[0] + (inner[0] - outer[0]) * t
            z = outer[1] + (inner[1] - outer[1]) * t - 0.20 * math.sin(math.pi * t) ** 0.8
            arc.append((x, z))
        pts = [inner, outer] + arc
    elif kind == "zu":
        pts = [(-0.26 + 0.52 * t, -0.04 * math.sin(math.pi * t)) for t in [i / 12 for i in range(13)]]
        pts = pts + [(x, y - 0.04) for x, y in reversed(pts)]
    else:  # froh
        pts = [(-0.26 + 0.52 * t, 0.10 * math.sin(math.pi * t)) for t in [i / 12 for i in range(13)]]
        pts = pts + [(x, y - 0.05) for x, y in reversed(pts)]
    return [(x * side, z) for x, z in pts]


def make_eyes(kind):
    obs = []
    for side in (1, -1):
        sx = 0.47 * side
        pts = eye_shape(kind, side)
        verts = [(HEAD_C.x + (sx + x * 1.25) * HEAD_R, HEAD_C.y - HEAD_R * 1.2, HEAD_C.z + (z * 1.25 - 0.12) * HEAD_R) for x, z in pts]
        mesh = bpy.data.meshes.new(f"Auge_{kind}_{side}")
        mesh.from_pydata(verts, [], [list(range(len(verts)))])
        ob = bpy.data.objects.new(mesh.name, mesh); scene.collection.objects.link(ob)
        ob.data.materials.append(M_INK)
        # Fläche unterteilen und auf die Kugel legen
        bpy.context.view_layer.objects.active = ob
        for o in scene.objects:
            o.select_set(o == ob)
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.poke(); bpy.ops.mesh.subdivide(number_cuts=3)
        bpy.ops.object.mode_set(mode="OBJECT")
        sw = ob.modifiers.new("aufKopf", "SHRINKWRAP"); sw.target = head
        sw.wrap_method = "PROJECT"; sw.use_project_y = True; sw.use_negative_direction = True
        sw.use_positive_direction = True; sw.offset = HEAD_R * 0.004
        ob.parent = head; ob.matrix_parent_inverse = head.matrix_world.inverted()
        obs.append(ob)
    return obs


eyes = {k: make_eyes(k) for k in ("boese", "zu", "froh")}
for k, obs in eyes.items():
    for ob in obs:
        ob.hide_render = k != "boese"

# ---------- Stirnband ----------
band_z = HEAD_C.z + HEAD_R * 0.28
bpy.ops.mesh.primitive_cylinder_add(vertices=128, radius=1, depth=1, location=(0, 0, 0))
band = bpy.context.active_object; band.name = "Stirnband"
bm = bmesh.new(); bm.from_mesh(band.data)
bmesh.ops.delete(bm, geom=[f for f in bm.faces if abs(f.normal.z) > 0.9], context="FACES")
for v in bm.verts:
    # Ring folgt der Kugel: Radius je Höhe, leicht nach vorn gekippt
    zz = v.co.z * HEAD_R * 0.36
    v.co.x *= 1; v.co.y *= 1
    r = math.sqrt(max(HEAD_R ** 2 - (band_z - HEAD_C.z + zz) ** 2, 0)) + HEAD_R * 0.035  # immer außerhalb des Kopfes
    v.co = Vector((v.co.x * r, v.co.y * r, zz))
bm.to_mesh(band.data); bm.free()
band.location = (HEAD_C.x, HEAD_C.y, band_z)
sd = band.modifiers.new("Dicke", "SOLIDIFY"); sd.thickness = HEAD_R * 0.03; sd.offset = 1.0
bpy.ops.object.shade_smooth(); band.data.materials.append(M_NEON)

# Knoten hinten (leicht rechts, wie auf Deans Rückansicht)
knot_pos = HEAD_C + Vector((HEAD_R * 0.18, HEAD_R * 1.02, HEAD_R * 0.2))
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=HEAD_R * 0.16, location=knot_pos)
knot = bpy.context.active_object; knot.name = "Knoten"; knot.scale = (1.15, 0.7, 0.9)
bpy.ops.object.shade_smooth(); knot.data.materials.append(M_NEON)


def ribbon(name, length, width, droop, spread):
    """Stoffstreifen vom Knoten nach hinten unten (unterteilt für Stoff-Physik)."""
    segs = 24
    verts, faces = [], []
    path = lambda t: knot_pos + Vector((spread * t * length, length * (0.55 * t), -droop * length * t * t))
    for i in range(segs + 1):
        t = i / segs
        # Verlauf: erst nach hinten, dann hängt es herunter (wie Stoff im Stand)
        c = path(t)
        tan = (path(min(1, t + 0.02)) - path(max(0, t - 0.02))).normalized()
        wv = Vector((0, -tan.z, tan.y)).normalized()  # Breite quer zur Länge, Fläche zeigt zur Seite
        w = width * (0.75 + 0.25 * t)
        verts += [tuple(c + wv * (w / 2)), tuple(c - wv * (w / 2))]
        if i:
            a = 2 * i
            faces.append((a - 2, a - 1, a + 1, a))
    mesh = bpy.data.meshes.new(name); mesh.from_pydata(verts, [], faces)
    ob = bpy.data.objects.new(name, mesh); scene.collection.objects.link(ob)
    ob.data.materials.append(M_NEON)
    ob.modifiers.new("Dicke", "SOLIDIFY").thickness = HEAD_R * 0.025
    sub = ob.modifiers.new("rund", "SUBSURF"); sub.levels = sub.render_levels = 1
    # Pin-Gruppe für Stoff-Physik: die ersten zwei Ringe hängen fest am Knoten
    vg = ob.vertex_groups.new(name="pin"); vg.add([0, 1, 2, 3], 1.0, "REPLACE")
    return ob


rib_top = ribbon("Band_oben", HEAD_R * 1.7, HEAD_R * 0.36, 0.55, 0.08)
rib_bot = ribbon("Band_unten", HEAD_R * 1.4, HEAD_R * 0.30, 0.95, 0.03)

# Blitz auf dem oberen Band: kräftige Zickzack-Form wie in Deans Vorlage, auf beiden Seiten des Bandes
BOLT = [(0.10, 0.50), (-0.18, -0.02), (0.02, -0.02), (-0.10, -0.50), (0.20, 0.06), (0.00, 0.06)]


def bolt_on(rib, at=0.5, size=None):
    vs = rib.data.vertices
    segs = len(vs) // 2 - 1
    i = int(segs * at)
    top, bot = vs[2 * i].co, vs[2 * i + 1].co
    nxt = (vs[2 * i + 2].co + vs[2 * i + 3].co) / 2
    c = (top + bot) / 2
    up = (top - bot).normalized()
    along = (nxt - c).normalized()
    n = along.cross(up).normalized()
    size = size or (top - bot).length * 1.25
    obs = []
    for sgn in (1, -1):
        off = n * sgn * (HEAD_R * 0.045)
        verts = [tuple(c + off + along * (u * 1.7 * size * sgn) + up * (v * size)) for u, v in BOLT]
        m = bpy.data.meshes.new("Blitz"); m.from_pydata(verts, [], [(0, 1, 2), (0, 2, 5), (2, 3, 4), (2, 4, 5)])
        ob = bpy.data.objects.new("Blitz", m); scene.collection.objects.link(ob); ob.data.materials.append(M_INK)
        obs.append(ob)
    return obs


bolts = bolt_on(rib_top)
bolt = bolts[0]
stirnband = [band, knot, rib_top, rib_bot] + bolts
for ob in stirnband[1:]:
    ob.parent = band; ob.matrix_parent_inverse = band.matrix_world.inverted()

# ---------- an den Kopf-Knochen hängen ----------
if arm:
    hb = next(b.name for b in arm.data.bones if "head" in b.name.lower() and "end" not in b.name.lower())
    print("[g] Kopfknochen", hb, "| Knochen:", ", ".join(b.name for b in arm.data.bones))
    for ob, bone in ((head, hb), (neck, "neck"), (band, hb)):
        mw = ob.matrix_world.copy()
        ob.parent = arm; ob.parent_type = "BONE"; ob.parent_bone = bone
        ob.matrix_world = mw

# ---------- Ränder: im Compositor aus Tiefensprüngen (Nebel-Pass) ----------
# Linien nur dort, wo die Tiefe springt: Außenrand und Glieder vor dem Körper. Falten im Netz erzeugen keine Linien.
def setup_outline(cam_dist, size, width=2.0, thresh=0.012):
    vl = bpy.context.view_layer
    vl.use_pass_mist = True
    ms = scene.world.mist_settings
    ms.start = cam_dist - size; ms.depth = size * 2; ms.falloff = "LINEAR"
    t = bpy.data.node_groups.new("Rand", "CompositorNodeTree")
    t.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    scene.compositing_node_group = t
    rl = t.nodes.new("CompositorNodeRLayers")
    flt = t.nodes.new("CompositorNodeFilter")
    try:
        flt.inputs["Type"].default_value = "Sobel"
    except Exception:
        pass
    gt = t.nodes.new("ShaderNodeMath"); gt.operation = "GREATER_THAN"; gt.inputs[1].default_value = thresh
    dil = t.nodes.new("CompositorNodeDilateErode"); dil.inputs["Size"].default_value = int(width)
    mix = t.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["B"].default_value = (*lin(INK), 1)
    out = t.nodes.new("NodeGroupOutput")
    L = t.links.new
    L(rl.outputs["Mist"], flt.inputs["Image"])
    L(flt.outputs["Image"], gt.inputs[0])
    L(gt.outputs[0], dil.inputs["Mask"])
    L(dil.outputs["Mask"], mix.inputs["Factor"])
    L(rl.outputs["Image"], mix.inputs["A"])
    L(mix.outputs["Result"], out.inputs[0])


# ---------- Licht, Kamera, Prüfbilder ----------
world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
sun = bpy.data.objects.new("Sonne", bpy.data.lights.new("Sonne", "SUN")); scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(55), math.radians(25), math.radians(-35)); sun.data.energy = 3
cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera")); scene.collection.objects.link(cam)
scene.camera = cam; cam.data.type = "ORTHO"; cam.data.ortho_scale = H * 1.12
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scene.render.engine = eng; break
    except TypeError:
        pass
scene.render.resolution_x = scene.render.resolution_y = 1000
scene.view_settings.view_transform = "Standard"
setup_outline(8, H * 0.7, width=2, thresh=0.035)
zc = (zmin + zmax) / 2
for name, ang in (("vorn", 0), ("seite", 90), ("hinten", 180), ("schraeg", 35)):
    a = math.radians(ang)
    cam.location = (8 * math.sin(a), -8 * math.cos(a), zc)
    cam.rotation_euler = (math.radians(90), 0, a)
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)
if arm:
    arm.data.pose_position = "POSE"
    act = arm.animation_data.action if arm.animation_data else None
    if act:
        f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
        scene.frame_start, scene.frame_end = f0, f1
        scene.render.fps = 30
        cam.location = (8, 0, zc); cam.rotation_euler = (math.radians(90), 0, math.radians(90))
        scene.render.resolution_x = scene.render.resolution_y = 720
        scene.render.filepath = str(OUT / "lauf_") 
        scene.render.image_settings.file_format = "PNG"
        bpy.ops.render.render(animation=True)
        print("[g] Frames", f0, f1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "repninja_basis.blend"))
print("[g] fertig")
