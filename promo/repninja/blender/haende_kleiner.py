"""Fäuste im Meshy-Modell verkleinern (Dean 2026-12-03: "viel zu dick"), ohne Naht am Handgelenk.

  blender -b --factory-startup -P haende_kleiner.py -- <model.glb> <ausgabeordner> <faktor> [<faktor> ...]

Sucht je Seite das Handgelenk (Stelle, an der der Querschnitt von Arm- auf Faustdicke springt), skaliert alles
dahinter Richtung Handgelenk; im Übergang (halbe Armdicke) weich überblendet. Speichert je Faktor ein GLB und
ein Vorschaubild.
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT, FACTORS = Path(args[0]), Path(args[1]), [float(x) for x in args[2:]]
OUT.mkdir(parents=True, exist_ok=True)


def load():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(SRC))
    return [o for o in bpy.context.scene.objects if o.type == "MESH"][0]


def find_wrist(ob, side):
    W = ob.matrix_world
    P = [W @ v.co for v in ob.data.vertices]
    tip = max(P, key=lambda p: p.x * side)
    # Arm-Punkte: weit genug vom Rumpf, unterhalb der Schulter
    arm = [p for p in P if p.x * side > 0.14 and p.z < 0.45]
    # Schulterpunkt grob: oberster Armpunkt nah am Rumpf
    sh = max((p for p in arm if p.x * side < 0.2), key=lambda p: p.z)
    u = (tip - sh).normalized()
    L = (tip - sh).length
    bins = {}
    for p in arm:
        t = (p - sh).dot(u)
        r = ((p - sh) - u * t).length
        k = int(t / L * 60)
        bins[k] = max(bins.get(k, 0), r)
    arm_r = sorted(bins.get(k, 1) for k in range(15, 35))[5]
    print("[k] bins", side, " ".join(f"{k}:{bins.get(k, 0):.3f}" for k in range(10, 61, 2)))
    wrist_k = next((k for k in range(25, 60) if bins.get(k, 0) > arm_r * 1.35), 45)
    t_w = (wrist_k - 1) / 60 * L
    return sh, u, t_w, arm_r


def shrink(ob, factor):
    W, Wi = ob.matrix_world, ob.matrix_world.inverted()
    for side in (1, -1):
        sh, u, t_w, r = find_wrist(ob, side)
        c = sh + u * t_w
        blend = r * 1.2
        for v in ob.data.vertices:
            p = W @ v.co
            if p.x * side < 0.1:
                continue
            t = (p - sh).dot(u) - t_w
            if t <= -blend:
                continue
            w = min(1.0, (t + blend) / blend) if t < 0 else 1.0
            w = w * w * (3 - 2 * w)
            f = 1 + (factor - 1) * w
            q = c + (p - c) * f
            v.co = Wi @ q
        print(f"[k] Seite {side} Handgelenk {tuple(round(x, 3) for x in c)} Armradius {r:.3f}")


def render(ob, name):
    scene = bpy.context.scene
    world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.12, 0.12, 0.12, 1)
    sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN")); scene.collection.objects.link(sun)
    sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sun.data.energy = 3
    cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); scene.collection.objects.link(cam); scene.camera = cam
    cam.data.type = "ORTHO"; cam.data.ortho_scale = 2.1
    for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
        try:
            scene.render.engine = eng; break
        except TypeError:
            pass
    scene.render.resolution_x = scene.render.resolution_y = 800
    scene.view_settings.view_transform = "Standard"
    for tag, ang in (("vorn", 0), ("schraeg", 40)):
        a = math.radians(ang)
        cam.location = (4 * math.sin(a), -4 * math.cos(a), 0)
        cam.rotation_euler = (math.radians(90), 0, a)
        scene.render.filepath = str(OUT / f"{name}_{tag}.png")
        bpy.ops.render.render(write_still=True)


for fac in FACTORS:
    ob = load()
    if fac != 1.0:
        shrink(ob, fac)
    name = f"faust_{int(fac * 100)}"
    render(ob, name)
    ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(OUT / f"repninja_{name}.glb"), use_selection=True)
print("[k] fertig")
