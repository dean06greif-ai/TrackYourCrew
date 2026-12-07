"""Skelett-Prüfung einer Bewegung (vor dem Rendern). Wird von pruef_bewegung.py aufgerufen.

  blender -b repninja.blend -P skelett.py -- <bewegung> <ausgabe.json>

Schreibt je Bild (ein Durchlauf, Quell-Bilder) die Gelenke und die tiefsten Punkte von Händen/Armenden, Füßen, Kopf
und Körper in Weltkoordinaten. Handgelenk steif wie in clip.py (Figur ohne Hände).
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Matrix

args = sys.argv[sys.argv.index("--") + 1:]
name, dest = args[0], Path(args[1])
scene = bpy.context.scene
H, zmin = scene["H"], scene["zmin"]
arm = next(o for o in scene.objects if o.type == "ARMATURE")
act = bpy.data.actions[name]
arm.animation_data_create(); arm.animation_data.action = act
if getattr(act, "slots", None):
    arm.animation_data.action_slot = act.slots[0]
f0, f1 = (int(round(x)) for x in act.frame_range)
PB = arm.pose.bones
body = bpy.data.objects["Koerper"]
kopf = next((o for o in scene.objects if o.type == "MESH" and o.name.startswith("Kopf")), None)

# Punkte je Körperteil (aus den Gewichten der Haut)
teile = {"hand_l": ["LeftHand"], "hand_r": ["RightHand"], "fuss_l": ["LeftFoot", "LeftToeBase"],
         "fuss_r": ["RightFoot", "RightToeBase"]}
gi = {g.name: g.index for g in body.vertex_groups}
idx = {k: [] for k in teile}
for v in body.data.vertices:
    w = {g.group: g.weight for g in v.groups}
    for k, bones in teile.items():
        if sum(w.get(gi[b], 0) for b in bones if b in gi) > 0.5:
            idx[k].append(v.index)
idx = {k: np.array(v, dtype=int) for k, v in idx.items()}

KETTE = ["Hips", "Spine02", "Spine01", "Spine", "neck", "Head", "head_end",
         "LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand", "RightShoulder", "RightArm", "RightForeArm", "RightHand",
         "LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase", "RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"]
out = {"H": H, "zmin": zmin, "fps": 24, "bilder": []}
dg = bpy.context.evaluated_depsgraph_get()
for f in range(f0, f1 + 1):
    scene.frame_set(f)
    for hn in ("LeftHand", "RightHand"):
        if hn in PB:
            PB[hn].matrix_basis = Matrix.Identity(4)
    bpy.context.view_layer.update()
    W = arm.matrix_world
    j = {b: list(W @ PB[b].head) for b in KETTE if b in PB}
    ev = body.evaluated_get(dg); me = ev.to_mesh()
    co = np.empty(len(me.vertices) * 3); me.vertices.foreach_get("co", co); co = co.reshape(-1, 3)
    M = np.array(body.matrix_world); co = co @ M[:3, :3].T + M[:3, 3]
    ev.to_mesh_clear()
    tief = {}
    for k, ix in idx.items():
        if len(ix):
            p = co[ix]; tief[k] = list(p[np.argmin(p[:, 2])])
    tief["koerper"] = float(co[:, 2].min())
    if kopf:
        kb = [kopf.matrix_world @ __import__("mathutils").Vector(c) for c in kopf.bound_box]
        tief["kopf"] = min(c.z for c in kb)
    out["bilder"].append({"j": j, "tief": tief})
dest.write_text(json.dumps(out), encoding="utf-8")
print("[skelett]", name, len(out["bilder"]), "Bilder", {k: len(v) for k, v in idx.items()})
