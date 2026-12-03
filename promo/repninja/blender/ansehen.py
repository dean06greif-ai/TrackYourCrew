"""GLB/FBX in Blender laden und von vorn, Seite, hinten und schräg rendern (einfaches Licht, zum Prüfen).

  blender -b --factory-startup -P ansehen.py -- <modell.glb> <ausgabeordner>
"""
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:]
SRC, OUT = Path(args[0]), Path(args[1])
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
if SRC.suffix.lower() == ".glb":
    bpy.ops.import_scene.gltf(filepath=str(SRC))
else:
    bpy.ops.import_scene.fbx(filepath=str(SRC))
meshes = [o for o in scene.objects if o.type == "MESH"]
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
ctr, size = (lo + hi) / 2, max(hi - lo)
print("[ansehen] Größe", tuple(round(v, 3) for v in (hi - lo)), "Flächen", sum(len(o.data.polygons) for o in meshes))

world = bpy.data.worlds.new("W"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.12, 0.12, 0.12, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0
sun = bpy.data.objects.new("S", bpy.data.lights.new("S", "SUN")); scene.collection.objects.link(sun)
sun.rotation_euler = (math.radians(50), 0, math.radians(-30)); sun.data.energy = 3
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); scene.collection.objects.link(cam); scene.camera = cam
cam.data.type = "ORTHO"; cam.data.ortho_scale = size * 1.15
for eng in ("BLENDER_EEVEE", "BLENDER_EEVEE_NEXT"):
    try:
        scene.render.engine = eng; break
    except TypeError:
        pass
scene.render.resolution_x = scene.render.resolution_y = 900
scene.view_settings.view_transform = "Standard"
d = size * 3
for name, ang in (("vorn", 0), ("seite", 90), ("hinten", 180), ("schraeg", 40)):
    a = math.radians(ang)
    cam.location = (ctr.x + d * math.sin(a), ctr.y - d * math.cos(a), ctr.z)
    cam.rotation_euler = (math.radians(90), 0, a)
    scene.render.filepath = str(OUT / f"{name}.png")
    bpy.ops.render.render(write_still=True)
print("[ansehen] fertig")
