"""RepNinja-Grundgerüst (Dean 2026-12-03): Meshy-Körper + eigene steckbare Teile, Toon-Look.

  blender -b --factory-startup -P grundgeruest.py -- <geriggtes.glb> <ausgabeordner> [weitere Skelett-GLBs mit Bewegungen]

Baut nur die Figur und speichert <ausgabeordner>/repninja.blend. Gerendert wird mit clip.py (siehe mach_clip.py).

- Kopf samt eingebackenem Stirnband (4 starre Bänder) wird vom Meshy-Körper abgetrennt und durch eine saubere
  Kugel ersetzt (Größe/Lage aus dem Meshy-Kopf gemessen).
- Gesicht: Bild von vorn auf der Kugel (Material "Kopf", Bilder aus gesichter/, austauschbar).
- Stirnband: Ring + Knoten hinten + zwei Bänder (eigenes Teil "Stirnband", an/aus, Farbe frei). Die Bänder sind
  unterteilte Streifen, bereit für Stoff-Physik; im Stand hängen sie locker nach hinten unten.
- Toon: zwei Farbstufen; Umrisse kommen aus dem Compositor (stil.py).
"""
import math
import os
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
WEICH = int(os.environ.get("RN_WEICH", 24))  # Durchgänge zum Weichzeichnen der Gelenk-Gewichte (0 = Meshys Gewichte unverändert)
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
    # Gewichte weich verteilen (Dean 2026-12-06: Knick/Welle an Hüfte und Knie): jedes Gelenk biegt über eine
    # längere Strecke, die Glieder verhalten sich wie ein Gummischlauch statt zu knicken. Gilt für jede Bewegung.
    nb = [[] for _ in body.data.vertices]
    for e in body.data.edges:
        a_, b_ = e.vertices; nb[a_].append(b_); nb[b_].append(a_)
    wts = [{g.group: g.weight for g in v.groups} for v in body.data.vertices]
    for _ in range(WEICH):
        nxt = []
        for i, w in enumerate(wts):
            acc = dict(w)
            for j in nb[i]:
                for g, x in wts[j].items():
                    acc[g] = acc.get(g, 0.0) + x / len(nb[i])
            tot = sum(acc.values()) or 1.0
            nxt.append({g: x / tot for g, x in acc.items() if x / tot > 0.002})
        wts = nxt
    # Beine als eigene Röhren (Dean 2026-12-06: wellige Linie an der Hüfte): unterhalb des Schritts hört jede
    # Beinhälfte nur noch auf die Knochen ihres eigenen Beins. Bei Meshy ziehen dort auch das andere Bein und das
    # Becken mit; läuft ein Bein vor und eins zurück, verdreht sich die Haut dazwischen und die Kante wird wellig.
    gname = {g.index: g.name for g in body.vertex_groups}
    AW_ = arm.matrix_world
    hx = {s_: (AW_ @ arm.data.bones[s_ + "UpLeg"].head_local).x for s_ in ("Left", "Right")}
    mid_ = (hx["Left"] + hx["Right"]) / 2
    isleg = lambda n: any(k in n for k in ("UpLeg", "Leg", "Foot", "Toe"))
    wp_ = [body.matrix_world @ v.co for v in body.data.vertices]
    dom = [gname[max(w, key=w.get)] if w else "" for w in wts]
    zs_ = min(p.z for p, n in zip(wp_, dom) if not isleg(n) and abs(p.x - mid_) < H * 0.03)
    for i, (p, w) in enumerate(zip(wp_, wts)):
        t = min(1.0, max(0.0, (zs_ - p.z) / (H * 0.04))); t = t * t * (3 - 2 * t)
        if t <= 0 or not w or not isleg(dom[i]):  # nur Beine (die Hände hängen in der Ruhepose auch so tief)
            continue
        mine = "Left" if (p.x > mid_) == (hx["Left"] > mid_) else "Right"
        own = {g: x for g, x in w.items() if gname[g].startswith(mine) and isleg(gname[g])}
        if not own:
            own = {body.vertex_groups[mine + "UpLeg"].index: 1.0}
        so = sum(own.values()); sw = sum(w.values()) or 1.0
        wts[i] = {g: (1 - t) * w.get(g, 0.0) / sw + t * own.get(g, 0.0) / so for g in set(w) | set(own)}
    for i, w in enumerate(wts):
        tot = sum(w.values()) or 1.0
        for g in [g.group for g in body.data.vertices[i].groups if w.get(g.group, 0.0) / tot < 1e-4]:
            body.vertex_groups[g].remove([i])
        for g, x in w.items():
            if x / tot >= 1e-4:
                body.vertex_groups[g].add([i], x / tot, "REPLACE")
    for m in body.modifiers:
        if m.type == "ARMATURE":
            m.use_deform_preserve_volume = WEICH > 0  # Gelenke fallen beim Beugen nicht zusammen
    cs = body.modifiers.new("Gelenke", "CORRECTIVE_SMOOTH"); cs.factor = 0.9; cs.iterations = int(os.environ.get("RN_GLATT", 20))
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


# ---------- Gesicht: Bild von vorn auf die Kugel (austauschbar, siehe gesichter.py) ----------
M_KOPF = toon("Kopf", SKIN, SKIN_D, 0.42)
nt = M_KOPF.node_tree
tc = nt.nodes.new("ShaderNodeTexCoord"); sep = nt.nodes.new("ShaderNodeSeparateXYZ")
nt.links.new(tc.outputs["Object"], sep.inputs[0])
com = nt.nodes.new("ShaderNodeCombineXYZ")
for ax, dst in (("X", "X"), ("Z", "Y")):
    m = nt.nodes.new("ShaderNodeMath"); m.operation = "MULTIPLY_ADD"
    m.inputs[1].default_value = 0.5 / HEAD_R; m.inputs[2].default_value = 0.5
    nt.links.new(sep.outputs[ax], m.inputs[0]); nt.links.new(m.outputs[0], com.inputs[dst])
gi = nt.nodes.new("ShaderNodeTexImage"); gi.name = "Gesicht"; gi.extension = "CLIP"
nt.links.new(com.outputs[0], gi.inputs["Vector"])
for png in sorted((Path(__file__).resolve().parent.parent / "gesichter").glob("*.png")):
    im = bpy.data.images.load(str(png)); im.name = "gesicht_" + png.stem; im.pack(); im.use_fake_user = True
gi.image = bpy.data.images["gesicht_boese"]
vorn = nt.nodes.new("ShaderNodeMath"); vorn.operation = "LESS_THAN"; vorn.inputs[1].default_value = 0.0
nt.links.new(sep.outputs["Y"], vorn.inputs[0])
mask = nt.nodes.new("ShaderNodeMath"); mask.operation = "MULTIPLY"
nt.links.new(gi.outputs["Alpha"], mask.inputs[0]); nt.links.new(vorn.outputs[0], mask.inputs[1])
mixg = nt.nodes.new("ShaderNodeMix"); mixg.data_type = "RGBA"; mixg.inputs["B"].default_value = (*lin(INK), 1)
emi_k = next(n for n in nt.nodes if n.type == "EMISSION"); ramp_k = next(n for n in nt.nodes if n.type == "VALTORGB")
nt.links.new(ramp_k.outputs[0], mixg.inputs["A"]); nt.links.new(mask.outputs[0], mixg.inputs["Factor"])
nt.links.new(mixg.outputs["Result"], emi_k.inputs[0])
head.data.materials[0] = M_KOPF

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
img.image.pack()  # Bild steckt in der .blend, damit sie verschoben werden kann
rib_top.data.materials[0] = M_BAND_BLITZ
bolts = []


# Schleife am Knoten (Dean 2026-12-07, Variante D): zwei flache Schlaufen, schräg nach hinten außen. Danach wird die
# ganze Schleife samt Knoten und Bändern um die senkrechte Kopfachse etwas zur Seite gedreht, damit sie wie in der
# Vorlage von vorn rechts neben dem Kopf herausschaut (von der Seite sitzt sie weiter am Hinterkopf).
SCHLEIFE_DREHUNG = 35           # Grad zur Seite (0 = genau hinten)
SCHLEIFE_LAENGE = 1.15          # Kopfradien
SCHLEIFE_NEIGUNG = 20           # Grad: Ebene der Schlaufen nach hinten gedreht (sonst von der Seite nur Kante)
SCHLAUFEN = ((35, 22), (-30, 22))  # (Richtung über/unter waagerecht, halbe Öffnung) in Grad


def schlaufe(name, richtung, oeffnung):
    import bmesh
    b = math.radians(SCHLEIFE_NEIGUNG)
    w = Vector((math.cos(b), math.sin(b), 0)); nrm = Vector((-math.sin(b), math.cos(b), 0)); up = Vector((0, 0, 1))
    a, wa, L = math.radians(richtung), math.radians(oeffnung), SCHLEIFE_LAENGE * HEAD_R
    bm = bmesh.new(); c = bm.verts.new(knot_pos + nrm * HEAD_R * 0.03)
    ring = []
    for i in range(1, 40):
        t = i / 40
        r = L * math.sin(math.pi * t) ** 0.7
        ang = a + wa * math.cos(math.pi * t)
        ring.append(bm.verts.new(knot_pos + (w * math.cos(ang) + up * math.sin(ang)) * r + nrm * HEAD_R * 0.10 * math.sin(math.pi * t)))
    for i in range(len(ring) - 1):
        bm.faces.new((c, ring[i], ring[i + 1]))
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    me.materials.append(M_NEON)
    sd = ob.modifiers.new("Dicke", "SOLIDIFY"); sd.thickness = HEAD_R * 0.05; sd.offset = 0
    sub = ob.modifiers.new("rund", "SUBSURF"); sub.levels = sub.render_levels = 1
    for poly in me.polygons:
        poly.use_smooth = True
    return ob


schlaufen = [schlaufe(f"Schleife{i}", r, o) for i, (r, o) in enumerate(SCHLAUFEN)]
knot.scale = (1.25, 0.7, 1.25)
drehpunkt = Vector((HEAD_C.x, HEAD_C.y, knot_pos.z))
DREH = Matrix.Translation(drehpunkt) @ Matrix.Rotation(-math.radians(SCHLEIFE_DREHUNG), 4, "Z") @ Matrix.Translation(-drehpunkt)
for ob in [rib_top, rib_bot] + schlaufen:
    ob.data.transform(ob.matrix_world.inverted() @ DREH @ ob.matrix_world); ob.data.update()
knot.matrix_world = DREH @ knot.matrix_world
stirnband = [band, knot, rib_top, rib_bot] + schlaufen + bolts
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

# ---------- Farben für die Umriss-Erkennung (siehe stil.py) ----------
sys.path.insert(0, str(Path(__file__).resolve().parent))
import stil  # noqa: E402

def set_attr(ob, name, color):
    a = ob.data.color_attributes.get(name) or ob.data.color_attributes.new(name, "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", [c for _ in a.data for c in (*color, 1.0)])


def set_rest(ob, legs=None, hals=None):
    """"ruhe" = Ort jedes Punktes in der Ruhepose (auf Körperhöhe normiert). Bewegt sich mit der Haut mit.
    legs = (Seite je Punkt: +1/-1 für Bein-Punkte, sonst 0; Schritthöhe z): die Beine werden unterhalb des Schritts
    auseinandergeklappt (wie eine Grätsche), damit linkes und rechtes Bein auch direkt unter dem Schritt als weit
    entfernt gelten (sonst reißt die Linie zwischen den Beinen dort ab).
    hals = (z unten, z oben, Ruhe-Ort des Kopfes): der Hals bekommt nach oben hin denselben Ruhe-Ort wie der Kopf,
    damit zwischen Kopf und Hals nie eine Linie aufblitzt, auch wenn der Kopf nickt (Dean 2026-12-06)."""
    a = ob.data.color_attributes.new("ruhe", "FLOAT_COLOR", "POINT")
    mw = ob.matrix_world
    cols = []
    for v in ob.data.vertices:
        p = mw @ v.co
        x = p.x
        if legs and legs[0][v.index] and p.z < legs[1]:
            x += legs[0][v.index] * 0.7 * (legs[1] - p.z)
        c = [x / H + 0.5, p.y / H + 0.5, (p.z - zmin) / H]
        if hals:  # oberer Hals gleitet weich in den Ruhe-Ort des Kopfes über
            u = min(1.0, max(0.0, (p.z - hals[0]) / (hals[1] - hals[0]))); u = u * u * (3 - 2 * u)
            c = [a_ + (b_ - a_) * u for a_, b_ in zip(c, hals[2])]
        cols += [*c, 1.0]
    a.data.foreach_set("color", cols)


# Bein-Punkte und ihre Seite aus den Knochen; Schritt = tiefster Punkt der Haut, der nicht zu einem Bein gehört
legs = None
if arm:
    names = {g.index: g.name for g in body.vertex_groups}
    AWm = arm.matrix_world
    side_x = {s_: (AWm @ arm.data.bones[s_ + "UpLeg"].head_local).x for s_ in ("Left", "Right")}
    mid = (side_x["Left"] + side_x["Right"]) / 2
    side = []
    for v in body.data.vertices:
        g = max(v.groups, key=lambda x: x.weight, default=None)
        n = names[g.group] if g else ""
        is_leg = any(k in n for k in ("UpLeg", "Leg", "Foot", "Toe"))
        side.append(1 if is_leg else 0)
    WP = [body.matrix_world @ v.co for v in body.data.vertices]
    # Seite aus der Lage (links/rechts der Körpermitte), nicht aus den Knochen: Meshys Zuordnung ist am Schritt
    # ausgefranst, die Linie zwischen den Beinen wurde dort zackig (Dean 2026-12-06). Schmaler weicher Übergang.
    side = [sd * max(-1.0, min(1.0, (p.x - mid) / (H * 0.004))) for p, sd in zip(WP, side)]
    z_schritt = min(p.z for p, sd in zip(WP, side) if sd == 0 and abs(p.x - mid) < H * 0.03)
    legs = (side, z_schritt)
    print(f"[g] Schritt z={z_schritt:.3f} ({(z_schritt - zmin) / H:.2f} der Höhe), Bein-Punkte {sum(1 for x in side if x)}")
KOPF_RUHE = (HEAD_C.x / H + 0.5, HEAD_C.y / H + 0.5, (HEAD_C.z - HEAD_R - zmin) / H)
hals_oben = HEAD_C.z - HEAD_R * 1.1
hals_unten = hals_oben - HEAD_R * 0.45
if arm:
    hals_unten = min(hals_unten, max((arm.matrix_world @ arm.data.bones["neck"].head_local).z, hals_oben - HEAD_R * 0.9))
print(f"[g] Hals-Übergang z={hals_unten:.3f}..{hals_oben:.3f}, Kopf unten {HEAD_C.z - HEAD_R:.3f}")
set_rest(body, None, (hals_unten, hals_oben, KOPF_RUHE))
# Schichten (Dean 2026-12-06: zackige Linie an der Hüfte, wo ein Bein vor dem anderen liegt): die Naht zwischen den
# Beinen (Schritt) ist im Meshy-Netz zackig und schaut beim Laufen von der Seite hervor. Unterhalb der Taille trägt
# jeder Punkt zwei Werte: "bein_p" (falls die Plus-Seite zur Kamera zeigt) und "bein_m" (falls die Minus-Seite):
# +1 = gehört zur vorderen Hälfte, -1 = zur hinteren, Grenze genau auf der Körpermitte. clip.py schiebt damit die
# Hälften entlang der Blickrichtung auseinander (Kamera ist orthografisch: das Bild ändert sich nicht, nur wer vorn
# liegt). So liegt zwischen den Beinen immer ein klarer Tiefensprung an derselben Stelle wie der Sprung im Ruhe-Ort.
if legs:
    sm = lambda u: (lambda v: v * v * (3 - 2 * v))(min(1.0, max(0.0, u)))
    vp, vm = [], []
    for p, sd in zip(WP, side):
        quer_ = (p.x - mid) / (H * 0.004)
        bein_ = sm((z_schritt - p.z) / (H * 0.04)) if sd else 0.0      # Bein: ganz zur eigenen Seite
        hoch = sm((z_schritt + H * 0.10 - p.z) / (H * 0.10))           # ab der Taille weich auf 0
        for vals, q, sd_ in ((vp, quer_, sd), (vm, -quer_, -sd)):
            w = max(-1.0, min(1.0, q))
            vals.append((w + (sd_ - w) * bein_) * hoch)
    for nm, vals in (("bein_p", vp), ("bein_m", vm)):
        body.data.attributes.new(nm, "FLOAT", "POINT").data.foreach_set("value", vals)
    ng = bpy.data.node_groups.new("Schichten", "GeometryNodeTree")
    ng.interface.new_socket("Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
    ng.interface.new_socket("Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
    gi, go = ng.nodes.new("NodeGroupInput"), ng.nodes.new("NodeGroupOutput")
    geo = gi.outputs[0]
    for nm in ("bein_p", "bein_m"):
        sp = ng.nodes.new("GeometryNodeSetPosition")
        na = ng.nodes.new("GeometryNodeInputNamedAttribute"); na.data_type = "FLOAT"; na.inputs["Name"].default_value = nm
        vec = ng.nodes.new("FunctionNodeInputVector"); vec.name = "Versatz_" + nm[-1]; vec.vector = (0, 0, 0)
        mul = ng.nodes.new("ShaderNodeVectorMath"); mul.operation = "SCALE"
        ng.links.new(vec.outputs[0], mul.inputs[0])
        ng.links.new(next(o for o in na.outputs if o.enabled and o.type == "VALUE"), mul.inputs["Scale"])
        ng.links.new(geo, sp.inputs["Geometry"]); ng.links.new(mul.outputs[0], sp.inputs["Offset"])
        geo = sp.outputs[0]
    ng.links.new(geo, go.inputs[0])
    gm = body.modifiers.new("Schichten", "NODES"); gm.node_group = ng
    scene["bein_plus"] = "Left" if side_x["Left"] > mid else "Right"
# Kopf: überall derselbe Ruhe-Ort (oberes Halsende), der obere Hals gleitet dorthin über -> nie eine Linie zwischen
# Kopf und Hals; Schulter, Arm oder Hand vor/hinter dem Kopf sind weit weg -> Linie.
set_attr(head, "ruhe", KOPF_RUHE)
set_attr(body, "fest", (0, 0, 0)); set_attr(head, "fest", (0, 0, 0))
head["fest_kopf"] = (1.0, 0.0, 0.0)
for ob, c in {band: (0, 1, 0), knot: (0, 0, 1), rib_top: (1, 1, 0), rib_bot: (0, 1, 1),
              schlaufen[0]: (1, 0, 0.5), schlaufen[1]: (1, 0, 0.75)}.items():
    set_attr(ob, "fest", c); set_attr(ob, "ruhe", (0, 0, 0))
for m in bpy.data.materials:
    if m.node_tree:
        for nm in ("ruhe", "fest"):
            at = m.node_tree.nodes.new("ShaderNodeAttribute"); at.attribute_name = nm
            ao = m.node_tree.nodes.new("ShaderNodeOutputAOV"); ao.aov_name = nm
            m.node_tree.links.new(at.outputs["Color"], ao.inputs["Color"])

# ---------- weitere Bewegungen aufs selbe Skelett (nur Skelett-GLBs, z. B. walking_armature_glb.glb) ----------
if arm and arm.animation_data and arm.animation_data.action:
    arm.animation_data.action.name = SRC.stem.split("_")[0]
    arm.animation_data.action.use_fake_user = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mixamo  # noqa: E402
for extra in args[2:]:
    if extra.lower().endswith(".fbx"):  # Mixamo-Bewegung (Adobe, kostenlos): auf unser Skelett übertragen
        mixamo.retarget(extra, arm, body, zmin, zmax - zmin)
        continue
    before = set(bpy.data.objects); acts = set(bpy.data.actions)
    bpy.ops.import_scene.gltf(filepath=extra)
    for act in set(bpy.data.actions) - acts:
        act.name = Path(extra).stem.split("_")[0]; act.use_fake_user = True
        print("[g] Bewegung", act.name, tuple(act.frame_range))
    for ob in set(bpy.data.objects) - before:
        bpy.data.objects.remove(ob)

# ---------- Licht, Kamera, speichern ----------
world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
sun = bpy.data.objects.new("Sonne", bpy.data.lights.new("Sonne", "SUN")); scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(55), math.radians(25), math.radians(-35)); sun.data.energy = 3
cam = bpy.data.objects.new("Kamera", bpy.data.cameras.new("Kamera")); scene.collection.objects.link(cam)
scene.camera = cam
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scene.render.engine = eng; break
    except TypeError:
        pass
scene.view_settings.view_transform = "Standard"
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGBA"
scene["H"] = H; scene["zmin"] = zmin; scene["kopf_r"] = HEAD_R
if arm:
    arm.data.pose_position = "POSE"
stil.setup_outline(scene, H)
bpy.ops.wm.save_as_mainfile(filepath=str(OUT / "repninja.blend"), relative_remap=False)
print("[g] Bewegungen:", [a.name for a in bpy.data.actions])
print("[g] fertig")
