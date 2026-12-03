"""Hände im Meshy-Modell vermessen: Armachse, Breite entlang der Achse (zum Finden des Handgelenks)."""
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SRC = Path(sys.argv[sys.argv.index("--") + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(SRC))
obs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
print("[m] Objekte", [(o.name, len(o.data.vertices), [m.name for m in o.data.materials]) for o in obs])
V = [o.matrix_world @ v.co for o in obs for v in o.data.vertices]
zmax = max(v.z for v in V)
print("[m] Höhe", zmax, "min z", min(v.z for v in V))
for side in (1, -1):
    tip = max(V, key=lambda v: v.x * side)
    print("[m] Seite", side, "Spitze", tuple(round(c, 3) for c in tip))
    sh = Vector((0.12 * side, 0, zmax * 0.74))
    u = (tip - sh).normalized()
    L = (tip - sh).length
    rows = {}
    for v in V:
        if v.x * side < 0.1:
            continue
        t = (v - sh).dot(u)
        r = (v - sh - u * t).length
        if r > 0.12:
            continue
        k = round(t / L * 40)
        rows.setdefault(k, []).append(r)
    for k in sorted(rows):
        if k >= 24:
            print("[m]  t=%.3f  breite=%.3f n=%d" % (k / 40 * L, max(rows[k]) * 2, len(rows[k])))
