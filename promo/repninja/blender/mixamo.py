"""Mixamo-Bewegungen (kostenlos, Adobe) auf das RepNinja-Skelett übertragen. Wird von grundgeruest.py benutzt.

Mixamo-Datei: FBX, "Without Skin", 30 Bilder/s, Figur egal (X Bot). Jeder Knochen wird erst in die Ruhe-Richtung des
Mixamo-Knochens gedreht (Mixamo: T-Pose, wir: A-Pose) und bekommt dann dieselbe Drehung wie dort (in Weltrichtung). Die Hüfte wandert mit, verkleinert auf unsere Beinlänge.
"""
from pathlib import Path

import bpy
from mathutils import Matrix

# Mixamo-Name (ohne "mixamorig:") -> Knochen im RepNinja-Skelett (Meshy zählt die Wirbelsäule andersherum)
NAMEN = {"Spine": "Spine02", "Spine1": "Spine01", "Spine2": "Spine", "Neck": "neck"}
ZIEL_FPS = 24  # clip.py rechnet alle Bewegungen mit 24 Bildern/s (wie die Meshy-Bewegungen)


def action_name(path):
    return Path(path).stem.strip().lower().replace(" ", "_").replace("-", "_")


def retarget(path, arm, body=None, zmin=None, H=None):
    before = set(bpy.data.objects); acts = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=str(path))
    src = next(o for o in set(bpy.data.objects) - before if o.type == "ARMATURE")
    sact = src.animation_data.action
    scene = bpy.context.scene
    src_fps = scene.render.fps / scene.render.fps_base  # der FBX-Import stellt die Szene auf die Datei-Rate
    f0, f1 = (int(round(x)) for x in sact.frame_range)

    SW, AW = src.matrix_world, arm.matrix_world
    AWq_inv = AW.to_quaternion().inverted()
    pairs = []  # (Ziel-Knochen, Quell-Knochen) in Ziel-Reihenfolge (Eltern zuerst)
    by_name = {b.name.split(":")[-1]: b.name for b in src.data.bones}
    for tb in arm.data.bones:
        sname = next((by_name[k] for k, v in NAMEN.items() if v == tb.name and k in by_name), by_name.get(tb.name))
        if sname:
            pairs.append((tb.name, sname))
    s_rest = {s: (SW @ src.data.bones[s].matrix_local).to_quaternion() for _, s in pairs}
    t_rest = {t: (AW @ arm.data.bones[t].matrix_local).to_quaternion() for t, _ in pairs}
    # Ruhelagen angleichen: Mixamo ruht in der T-Pose (Arme waagrecht), unsere Figur in der A-Pose (Arme schräg unten).
    # Jeder Ziel-Knochen wird erst in die Richtung des Mixamo-Knochens gedreht, dann bekommt er dieselbe Bewegung.
    def richtung(ob, b):
        return (ob.matrix_world.to_3x3() @ (b.tail_local - b.head_local)).normalized()
    angleich = {t: richtung(arm, arm.data.bones[t]).rotation_difference(richtung(src, src.data.bones[s]))
                for t, s in pairs}
    hs = src.data.bones[by_name["Hips"]]; ht = arm.data.bones["Hips"]
    s_hip0 = SW @ hs.head_local; t_hip0 = AW @ ht.head_local
    ratio = (t_hip0.z - (AW @ arm.data.bones["LeftToeBase"].head_local).z) / \
            (s_hip0.z - (SW @ src.data.bones[by_name["LeftToeBase"]].head_local).z)

    act = bpy.data.actions.new(action_name(path)); act.use_fake_user = True
    arm.animation_data_create(); old = arm.animation_data.action
    arm.animation_data.action = act
    PB = arm.pose.bones
    for pb in PB:
        pb.rotation_mode = "QUATERNION"
    keyed = {t for t, _ in pairs}
    n_ziel = int(round((f1 - f0) * ZIEL_FPS / src_fps)) + 1
    for tf in range(1, n_ziel + 1):  # Schlüssel nur auf ganzen Bildern (sonst liegen Korrekturen dazwischen)
        sf = f0 + (tf - 1) * src_fps / ZIEL_FPS
        scene.frame_set(int(sf), subframe=sf - int(sf))
        pose = {}  # Ziel-Knochen -> Pose-Matrix (Armatur-Raum), selbst mitgerechnet
        for tb in arm.data.bones:
            parent = tb.parent
            rest_rel = (parent.matrix_local.inverted() @ tb.matrix_local) if parent else tb.matrix_local
            base = (pose[parent.name] @ rest_rel) if parent else rest_rel
            if tb.name in keyed:
                s = dict(pairs)[tb.name]
                sq = (SW @ src.pose.bones[s].matrix).to_quaternion()
                tq = AWq_inv @ (sq @ s_rest[s].inverted() @ angleich[tb.name] @ t_rest[tb.name])
                loc = base.to_translation()
                if tb.name == "Hips":
                    sh = SW @ src.pose.bones[s].head
                    loc = AW.inverted() @ (t_hip0 + (sh - s_hip0) * ratio)
                want = Matrix.LocRotScale(loc, tq, None)
            else:
                want = base
            pose[tb.name] = want
            basis = base.inverted() @ want
            pb = PB[tb.name]
            pb.matrix_basis = basis
            pb.keyframe_insert("rotation_quaternion", frame=tf)
            if tb.name == "Hips":
                pb.keyframe_insert("location", frame=tf)
    if body is not None:  # aufliegende Armenden/Füße fest auf den Boden (kontakt.py)
        import kontakt
        kontakt.fixieren(arm, act, body, zmin, H)
    arm.animation_data.action = old
    for a in set(bpy.data.actions) - acts - {act}:
        bpy.data.actions.remove(a)
    for ob in set(bpy.data.objects) - before:
        bpy.data.objects.remove(ob)
    scene.render.fps = 30; scene.render.fps_base = 1
    print("[mixamo]", act.name, f"{f1 - f0 + 1} Bilder", f"Hüfte x{ratio:.2f}", len(pairs), "Knochen")
    return act
