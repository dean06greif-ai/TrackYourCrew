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
small = [v for comp in parts if len(comp) < len(bm.verts) * 0.01 and min((BW @ x.co).z for x in comp) > zmin + H * 0.62 for v in comp]  # nur Bandreste am Hals
bmesh.ops.delete(bm, geom=small, context="VERTS")
bm.to_mesh(me); bm.free()
me.materials.clear(); me.materials.append(M_SKIN)

for p in me.polygons:
    p.use_smooth = True

# ---------- Körper: Meshy-Form behalten, Netz gleichmäßig neu (Dean 2026-12-03: Selbstbau wirkte billig) ----------
BODY = "meshy"  # "remesh" = exakte Meshy-Form mit sauberem Netz, "skin" = eigener Körper aus Röhren
if arm and BODY == "remesh":
    wscale = max(body.matrix_world.to_scale())
    src = body.copy(); src.data = body.data.copy(); scene.collection.objects.link(src)
    src.modifiers.clear()
    for m in list(body.modifiers):
        body.modifiers.remove(m)
    bpy.context.view_layer.objects.active = body
    for o in scene.objects:
        o.select_set(o == body)
    # Halsloch schließen, sonst wird das Voxel-Netz löchrig
    bmh = bmesh.new(); bmh.from_mesh(body.data)
    bmesh.ops.holes_fill(bmh, edges=bmh.edges, sides=0)
    bmh.to_mesh(body.data); bmh.free()
    zs = [v.co.z for v in body.data.vertices]; ys = [v.co.y for v in body.data.vertices]
    Hl = max(max(zs) - min(zs), max(ys) - min(ys))
    rm = body.modifiers.new("netz", "REMESH"); rm.mode = "VOXEL"
    rm.voxel_size = Hl * 0.003; rm.use_smooth_shade = True
    bpy.ops.object.modifier_apply(modifier="netz")
    # Voxel-Treppen glätten (Form bleibt, nur die Oberfläche wird ruhig)
    lap = body.modifiers.new("ruhig", "LAPLACIANSMOOTH"); lap.lambda_factor = 1.0; lap.iterations = 6
    lap.use_volume_preserve = True; lap.use_normalized = True
    bpy.ops.object.modifier_apply(modifier="ruhig")
    sm = body.modifiers.new("glatt2", "SMOOTH"); sm.factor = 0.6; sm.iterations = 6
    bpy.ops.object.modifier_apply(modifier="glatt2")
    body.vertex_groups.clear()
    for vg in src.vertex_groups:
        body.vertex_groups.new(name=vg.name)
    dt = body.modifiers.new("gewichte", "DATA_TRANSFER"); dt.object = src
    dt.use_vert_data = True; dt.data_types_verts = {"VGROUP_WEIGHTS"}; dt.vert_mapping = "POLYINTERP_NEAREST"
    dt.layers_vgroup_select_src = "ALL"; dt.layers_vgroup_select_dst = "NAME"
    bpy.ops.object.modifier_apply(modifier="gewichte")
    bpy.data.objects.remove(src)
    am = body.modifiers.new("Armature", "ARMATURE"); am.object = arm
    cs = body.modifiers.new("Gelenke", "CORRECTIVE_SMOOTH"); cs.factor = 0.8; cs.iterations = 12
    cs.use_only_smooth = False; cs.rest_source = "ORCO"
    me = body.data
    me.materials.clear(); me.materials.append(M_SKIN)
    print("[g] Meshy-Form neu vernetzt:", len(me.vertices), "Punkte")

if arm and BODY == "meshy":
    # Original-Meshy-Netz mit Meshys Gewichten (Blender-Auto-Gewichte waren schlechter, 2026-12-03)
    bmf = bmesh.new(); bmf.from_mesh(body.data)
    bmesh.ops.remove_doubles(bmf, verts=bmf.verts, dist=H * 0.0005 / max(body.matrix_world.to_scale()))
    # Halsstumpf nach oben bis in den Kopf verlängern (eine durchgehende Fläche, keine Trennlinie am Hals)
    top_edges = [e for e in bmf.edges if e.is_boundary and all((BW @ v.co).z > cut_z - H * 0.02 for v in e.verts)]
    if top_edges:
        ext = bmesh.ops.extrude_edge_only(bmf, edges=top_edges)
        nv = [g for g in ext["geom"] if isinstance(g, bmesh.types.BMVert)]
        up_world = (HEAD_C.z - HEAD_R * 0.5) - cut_z
        up_local = up_world / max(body.matrix_world.to_scale())
        cx_ = sum(v.co.x for v in nv) / len(nv); cy_ = sum(v.co.y for v in nv) / len(nv)
        for v in nv:
            v.co.z += up_local
            v.co.x = cx_ + (v.co.x - cx_) * 0.97; v.co.y = cy_ + (v.co.y - cy_) * 0.97
    bmesh.ops.holes_fill(bmf, edges=bmf.edges, sides=0)
    bmesh.ops.recalc_face_normals(bmf, faces=bmf.faces)
    bmf.to_mesh(body.data); bmf.free()
    # neue Halspunkte gehören zum Hals-Knochen
    nvg = body.vertex_groups.get("neck") or body.vertex_groups.new(name="neck")
    for v in body.data.vertices:
        if (BW @ v.co).z > cut_z + H * 0.005:
            for g in v.groups:
                body.vertex_groups[g.group].remove([v.index])
            nvg.add([v.index], 1.0, "REPLACE")
    cs = body.modifiers.new("Gelenke", "CORRECTIVE_SMOOTH"); cs.factor = 0.9; cs.iterations = 20
    cs.use_only_smooth = False; cs.smooth_type = "LENGTH_WEIGHTED"; cs.rest_source = "BIND"
    bpy.context.view_layer.objects.active = body
    for o in scene.objects:
        o.select_set(o == body)
    bpy.ops.object.correctivesmooth_bind(modifier="Gelenke")  # Skelett steht hier noch in Ruhelage

# ---------- Körper sauber neu bauen (Dean 2026-12-03: Meshy-Netz faltet an Gelenken) ----------
# Skelettlinien aus den Knochen (Ruhelage), Dicke je Knochen aus dem Meshy-Körper gemessen, Skin-Modifier ergibt
# ein durchgehendes, gleichmäßiges Netz; danach automatische Gewichte auf dasselbe Skelett.
if arm and BODY == "skin":
    AW = arm.matrix_world
    bones = {b.name: (AW @ b.head_local, AW @ b.tail_local) for b in arm.data.bones}
    MP = [BW @ v.co for v in me.vertices]

    def thick(a, b):
        """Median-Abstand der Meshy-Punkte von der Strecke a-b (nur Punkte im mittleren Teil der Strecke)."""
        d = b - a; L2 = d.length_squared or 1e-9
        rs = []
        for p in MP:
            t = (p - a).dot(d) / L2
            if 0.2 < t < 0.8:
                r = (p - (a + d * t)).length
                if r < H * 0.12:
                    rs.append(r)
        rs.sort()
        return rs[len(rs) // 2] if rs else H * 0.03

    chain = [("Hips", "Spine02", "Spine01", "Spine", "neck"),
             ("LeftArm", "LeftForeArm", "LeftHand"), ("RightArm", "RightForeArm", "RightHand"),
             ("LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase"), ("RightUpLeg", "RightLeg", "RightFoot", "RightToeBase")]
    verts, edges, radii, idx = [], [], [], {}

    def vid(key, pos, r):
        if key not in idx:
            idx[key] = len(verts); verts.append(pos.copy()); radii.append(r)
        return idx[key]

    # Rumpf: Kette über die Knochenköpfe; Radius aus dem Meshy-Körper
    rump = [bones[n][0] for n in chain[0]] + [bones["Head"][0]]
    prev = None
    for i, pos in enumerate(rump):
        r = thick(rump[max(0, i - 1)], rump[min(len(rump) - 1, i + 1)])
        if i == len(rump) - 1:
            r = neck_r * 0.95
        if i == len(rump) - 2:
            r = neck_r * 1.0
        k = vid(("r", i), pos, r)
        if prev is not None:
            edges.append((prev, k))
        prev = k
    neck_base = idx[("r", len(rump) - 2)]
    chest = idx[("r", 3)]
    # Arme: Schulterpunkt hängt an der Brust, dann Oberarm, Unterarm, rundes Ende
    for side in ("Left", "Right"):
        a0, _ = bones[side + "Arm"]; e0, _ = bones[side + "ForeArm"]; h0, ht = bones[side + "Hand"]
        r_up = thick(a0, e0); r_lo = thick(e0, h0)
        k0 = vid((side, 0), a0, r_up); edges.append((chest, k0))
        k1 = vid((side, 1), e0, (r_up + r_lo) / 2); edges.append((k0, k1))
        k2 = vid((side, 2), h0, r_lo); edges.append((k1, k2))
        tip = h0 + (h0 - e0).normalized() * r_lo * 0.6
        k3 = vid((side, 3), tip, r_lo * 0.98); edges.append((k2, k3))
    # Beine bis zum Fuß; Fuß als kurzer, runder Stummel nach vorn
    hips = idx[("r", 0)]
    for side in ("Left", "Right"):
        u0, _ = bones[side + "UpLeg"]; l0, _ = bones[side + "Leg"]; f0, _ = bones[side + "Foot"]; t0, tt = bones[side + "ToeBase"]
        r_th = thick(u0, l0); r_sh = thick(l0, f0)
        k0 = vid((side, "u"), u0, r_th); edges.append((hips, k0))
        k1 = vid((side, "k"), l0, (r_th + r_sh) / 2); edges.append((k0, k1))
        k2 = vid((side, "f"), f0, r_sh); edges.append((k1, k2))
        fwd = (t0 - f0); fwd.z = 0
        toe = Vector((f0.x, f0.y, f0.z * 0.5 + t0.z * 0.5)) + fwd.normalized() * max(fwd.length, r_sh * 2.2)
        k3 = vid((side, "t"), toe, r_sh * 1.05); edges.append((k2, k3))
    clean = bpy.data.meshes.new("KoerperSauber")
    clean.from_pydata([tuple(v) for v in verts], edges, [])
    cob = bpy.data.objects.new("KoerperSauber", clean); scene.collection.objects.link(cob)
    sk = cob.modifiers.new("Skin", "SKIN"); sk.use_smooth_shade = True
    for i, r in enumerate(radii):
        cob.data.skin_vertices[0].data[i].radius = (r, r)
    cob.data.skin_vertices[0].data[hips].use_root = True
    ss = cob.modifiers.new("Glatt", "SUBSURF"); ss.levels = ss.render_levels = 2
    bpy.context.view_layer.objects.active = cob
    for o in scene.objects:
        o.select_set(o == cob)
    bpy.ops.object.modifier_apply(modifier="Skin")
    bpy.ops.object.modifier_apply(modifier="Glatt")
    bpy.ops.object.shade_smooth()
    cob.data.materials.append(M_SKIN)
    # Meshy-Körper ersetzen
    bpy.data.objects.remove(body)
    body = cob; body.name = "Koerper"; me = body.data
    BW = body.matrix_world.copy(); BWI = BW.inverted()
    # Gewichte selbst setzen: jeder Punkt gehört zum nächsten Knochenstück; nur mit Eltern/Kind weich überblendet
    # (automatische Gewichte verschmelzen sonst die Beine)
    segs = {}
    for bn in arm.data.bones:
        hd = AW @ bn.head_local
        kids = [c for c in bn.children if c.name in bones and "end" not in c.name.lower() and "front" not in c.name.lower()]
        if kids:
            tl = AW @ kids[0].head_local
        elif bn.parent:
            tl = hd + (hd - AW @ bn.parent.head_local).normalized() * H * 0.05
        else:
            continue
        segs[bn.name] = (hd, tl, bn.parent.name if bn.parent else None)
    skip = {"head_end", "headfront", "Head"}
    def seg_dist(p, a_, b_):
        d = b_ - a_; t = max(0.0, min(1.0, (p - a_).dot(d) / (d.length_squared or 1e-9)))
        return (p - (a_ + d * t)).length, t
    groups = {n: body.vertex_groups.new(name=n) for n in segs if n not in skip}
    for v in me.vertices:
        p = BW @ v.co
        best = sorted(((seg_dist(p, sa, sb)[0], n) for n, (sa, sb, _) in segs.items() if n not in skip))
        d0, n0 = best[0]
        dist0, t0 = seg_dist(p, segs[n0][0], segs[n0][1])
        # Nachbar zum Überblenden: Elternknochen am Anfang, Kind am Ende des Stücks
        nb = None
        if t0 < 0.25 and segs[n0][2] in groups:
            nb, w = segs[n0][2], (0.25 - t0) / 0.25 * 0.5
        elif t0 > 0.75:
            ch = [n for n, sg in segs.items() if sg[2] == n0 and n in groups]
            if ch:
                nb, w = ch[0], (t0 - 0.75) / 0.25 * 0.5
        if nb:
            groups[n0].add([v.index], 1 - w, "REPLACE"); groups[nb].add([v.index], w, "ADD")
        else:
            groups[n0].add([v.index], 1.0, "REPLACE")
    am = body.modifiers.new("Armature", "ARMATURE"); am.object = arm
    body.parent = arm
    body.matrix_parent_inverse = arm.matrix_world.inverted()
    print("[g] sauberer Körper:", len(me.vertices), "Punkte")

# ---------- Kopf ----------
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=HEAD_R, location=HEAD_C)
head = bpy.context.active_object; head.name = "Kopf"
bpy.ops.object.shade_smooth(); head.data.materials.append(M_SKIN)
# Hals schließt die Lücke zwischen Körper und Kopf
neck_top = HEAD_C.z - HEAD_R * 0.7
bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=neck_r * 0.8, depth=neck_top - cut_z + H * 0.12,
                                    location=(HEAD_C.x, HEAD_C.y, (neck_top + cut_z) / 2 - H * 0.045))
neck = bpy.context.active_object; neck.name = "Hals"
if arm and BODY in ("skin", "meshy"):
    neck.hide_render = True; neck.hide_viewport = True  # sauberer Körper hat einen eigenen Hals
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
        sx = 0.33 * side
        pts = eye_shape(kind, side)
        verts = [(HEAD_C.x + (sx + x * 1.35) * HEAD_R, HEAD_C.y - HEAD_R * 1.2, HEAD_C.z + (z * 1.35 - 0.16) * HEAD_R) for x, z in pts]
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
M_GLANZ = flat("Glanz", (1, 1, 1))
for side in ():  # Glanzpunkte vorerst aus (saßen in der Schrägansicht neben dem Auge)
    gx, gz = HEAD_C.x + (0.33 + 0.11) * side * HEAD_R, HEAD_C.z - 0.10 * HEAD_R
    bpy.ops.mesh.primitive_circle_add(vertices=16, radius=HEAD_R * 0.028, fill_type="NGON",
                                      location=(gx, HEAD_C.y - HEAD_R * 1.2, gz), rotation=(math.radians(90), 0, 0))
    gl = bpy.context.active_object; gl.name = f"Glanz_{side}"; gl.data.materials.append(M_GLANZ)
    sw = gl.modifiers.new("aufKopf", "SHRINKWRAP"); sw.target = head; sw.wrap_method = "PROJECT"
    sw.use_project_y = True; sw.use_negative_direction = True; sw.use_positive_direction = True; sw.offset = HEAD_R * 0.005
    gl.parent = head; gl.matrix_parent_inverse = head.matrix_world.inverted()
    eyes["boese"].append(gl)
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
knot_pos = HEAD_C + Vector((HEAD_R * 0.12, HEAD_R * 1.0, HEAD_R * 0.26))
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, radius=HEAD_R * 0.13, location=knot_pos)
knot = bpy.context.active_object; knot.name = "Knoten"; knot.scale = (1.0, 0.55, 1.0)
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
    uv = mesh.uv_layers.new(name="UV")
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            vi = mesh.loops[li].vertex_index
            uv.data[li].uv = ((vi // 2) / segs, 1.0 if vi % 2 == 0 else 0.0)
    ob = bpy.data.objects.new(name, mesh); scene.collection.objects.link(ob)
    ob.data.materials.append(M_NEON)
    ob.modifiers.new("Dicke", "SOLIDIFY").thickness = HEAD_R * 0.025
    sub = ob.modifiers.new("rund", "SUBSURF"); sub.levels = sub.render_levels = 1
    # Pin-Gruppe für Stoff-Physik: die ersten zwei Ringe hängen fest am Knoten
    vg = ob.vertex_groups.new(name="pin"); vg.add([0, 1, 2, 3], 1.0, "REPLACE")
    return ob


rib_top = ribbon("Band_oben", HEAD_R * 1.7, HEAD_R * 0.36, 0.55, 0.08)
rib_bot = ribbon("Band_unten", HEAD_R * 1.4, HEAD_R * 0.30, 0.95, -0.12)

# Blitz auf dem oberen Band: kräftige Zickzack-Form wie in Deans Vorlage, auf beiden Seiten des Bandes
BOLT = [(0.16, 0.50), (-0.20, -0.04), (0.03, -0.04), (-0.14, -0.50), (0.22, 0.08), (0.00, 0.08)]


def bolt_on(rib, at=0.78, size=None):
    vs = rib.data.vertices
    segs = len(vs) // 2 - 1
    i = int(segs * at)
    top, bot = vs[2 * i].co, vs[2 * i + 1].co
    nxt = (vs[2 * i + 2].co + vs[2 * i + 3].co) / 2
    c = (top + bot) / 2
    up = (top - bot).normalized()
    along = (nxt - c).normalized()
    n = along.cross(up).normalized()
    size = size or (top - bot).length * 1.1
    obs = []
    for sgn in (1, -1):
        off = n * sgn * (HEAD_R * 0.045)
        verts = [tuple(c + off + along * (u * 1.5 * size * sgn) + up * (v * size)) for u, v in BOLT]
        m = bpy.data.meshes.new("Blitz"); m.from_pydata(verts, [], [(0, 1, 2), (0, 2, 5), (2, 3, 4), (2, 4, 5)])
        ob = bpy.data.objects.new("Blitz", m); scene.collection.objects.link(ob); ob.data.materials.append(M_INK)
        obs.append(ob)
    return obs


# Blitz als Bild auf dem Band (klebt an der Oberfläche, wie in der Vorlage)
M_BAND_BLITZ = toon("NeonBlitz", NEON, NEON_D, 0.42)
nt = M_BAND_BLITZ.node_tree
img = nt.nodes.new("ShaderNodeTexImage")
img.image = bpy.data.images.load(str(Path(__file__).resolve().parent / "blitz_band.png"))
mixb = nt.nodes.new("ShaderNodeMix"); mixb.data_type = "RGBA"; mixb.inputs["B"].default_value = (*lin(INK), 1)
emi = next(n for n in nt.nodes if n.type == "EMISSION")
ramp = next(n for n in nt.nodes if n.type == "VALTORGB")
nt.links.new(ramp.outputs[0], mixb.inputs["A"]); nt.links.new(img.outputs["Alpha"], mixb.inputs["Factor"])
nt.links.new(mixb.outputs["Result"], emi.inputs[0])
rib_top.data.materials[0] = M_BAND_BLITZ
bolts = []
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
    vl.use_pass_normal = True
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
    gt = t.nodes.new("ShaderNodeMapRange"); gt.inputs["From Min"].default_value = thresh * 0.6
    gt.inputs["From Max"].default_value = thresh * 1.4; gt.clamp = True
    dil = t.nodes.new("CompositorNodeDilateErode"); dil.inputs["Size"].default_value = int(width)
    try:
        dil.inputs["Type"].default_value = "Distance"
    except Exception:
        pass
    mix = t.nodes.new("ShaderNodeMix"); mix.data_type = "RGBA"
    mix.inputs["B"].default_value = (*lin(INK), 1)
    out = t.nodes.new("NodeGroupOutput")
    L = t.links.new
    L(rl.outputs["Mist"], flt.inputs["Image"])
    L(flt.outputs["Image"], gt.inputs["Value"])
    # zweite Quelle: Sprung in der Flächenrichtung (Glied vor Glied in fast gleicher Tiefe)
    fn = t.nodes.new("CompositorNodeFilter")
    try:
        fn.inputs["Type"].default_value = "Sobel"
    except Exception:
        pass
    ln = t.nodes.new("ShaderNodeVectorMath"); ln.operation = "LENGTH"
    mn = t.nodes.new("ShaderNodeMapRange"); mn.inputs["From Min"].default_value = 1.2
    mn.inputs["From Max"].default_value = 2.0; mn.clamp = True
    mx = t.nodes.new("ShaderNodeMath"); mx.operation = "MAXIMUM"
    L(rl.outputs["Normal"], fn.inputs["Image"])
    L(fn.outputs["Image"], ln.inputs[0])
    L(ln.outputs["Value"], mn.inputs["Value"])
    # Richtungswechsel zählt nur, wenn auch ein kleiner Tiefensprung da ist (Glied vor Glied), nicht bei Falten
    gw = t.nodes.new("ShaderNodeMapRange"); gw.inputs["From Min"].default_value = thresh * 0.08
    gw.inputs["From Max"].default_value = thresh * 0.2; gw.clamp = True
    L(flt.outputs["Image"], gw.inputs["Value"])
    mi = t.nodes.new("ShaderNodeMath"); mi.operation = "MINIMUM"
    L(mn.outputs["Result"], mi.inputs[0]); L(gw.outputs["Result"], mi.inputs[1])
    L(gt.outputs["Result"], mx.inputs[0]); L(mi.outputs[0], mx.inputs[1])
    L(mx.outputs[0], dil.inputs["Mask"])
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
scene.render.resolution_x = scene.render.resolution_y = 2000
scene.view_settings.view_transform = "Standard"
setup_outline(8, H * 0.7, width=3, thresh=0.035)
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
        scene.render.resolution_x = scene.render.resolution_y = 1600
        scene.render.filepath = str(OUT / "lauf_") 
        scene.render.image_settings.file_format = "PNG"
        bpy.ops.render.render(animation=True)
        print("[g] Frames", f0, f1)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "repninja_basis.blend"))
print("[g] fertig")
