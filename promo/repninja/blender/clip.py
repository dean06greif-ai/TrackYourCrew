"""Einen Clip aus der fertigen Figur rendern. Wird von mach_clip.py aufgerufen, nicht von Hand.

  blender -b <repninja.blend> -P clip.py -- <clip.json> <ausgabeordner> [--nur 0,5,10]

Die Beschreibung (JSON) sagt nur noch, WAS zu sehen ist; wie die Figur aussieht, steckt in der .blend und in stil.py.
Felder (alle außer "bewegung" freiwillig):
  bewegung    Name der Bewegung in der .blend ("running", "walking", …) oder null = Ruhepose
  blick       "vorn" | "seite" | "hinten" | "schraeg" | "seite_links" | "schraeg_hinten" oder Winkel in Grad
  neigung     Kamera von oben in Grad (0 = waagerecht)
  groesse     [Breite, Höhe] des fertigen Clips in Pixeln (gerendert wird mit "ueber" × so viel, Standard 2)
  fps         Bilder pro Sekunde (Standard 30); tempo = Faktor auf die Bewegung
  bilder      Anzahl Bilder; fehlt es, genau ein Durchlauf der Bewegung (für Schleifen)
  zoom        Bildhöhe in Körperhöhen (1.15 = Figur füllt fast das Bild), mitte = [x, y] Versatz in Körperhöhen
  augen       Name eines Bildes aus gesichter/ ("boese", "zu", "froh", "rund", "muede") oder Liste [[bild, art], …] für Wechsel (z. B. Blinzeln)
  stirnband   true/false
  hals        "verbunden" (Standard, Dean 2026-12-06: keine Linie zwischen Kopf und Hals) | "getrennt"
"""
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stil  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:]
spec = json.loads(Path(args[0]).resolve().read_text(encoding="utf-8"))
OUT = Path(args[1]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
only = [int(x) for x in args[args.index("--nur") + 1].split(",")] if "--nur" in args else None

scene = bpy.context.scene
H, zmin = scene["H"], scene["zmin"]
arm = next(o for o in scene.objects if o.type == "ARMATURE")

W, Hpx = spec.get("groesse", [1080, 1080])
ueber = spec.get("ueber", 2)
scene.render.resolution_x, scene.render.resolution_y = int(W * ueber), int(Hpx * ueber)
scene.render.resolution_percentage = 100
fps = spec.get("fps", 30)
scene.render.fps = fps

# Bewegung
SRC_FPS = 24  # glTF-Import legt die Meshy-Bewegungen mit 24 Bildern/s ab
name = spec.get("bewegung")
act = bpy.data.actions.get(name) if name else None
if name and not act:
    sys.exit(f"[clip] Bewegung {name!r} fehlt. Vorhanden: {[a.name for a in bpy.data.actions]}")
if act:
    arm.animation_data_create()
    arm.animation_data.action = act
    if getattr(act, "slots", None):
        arm.animation_data.action_slot = act.slots[0]
    f0, f1 = act.frame_range
    step = SRC_FPS / fps * spec.get("tempo", 1.0)
    n = spec.get("bilder") or max(1, round((f1 - f0) / step))
else:
    arm.animation_data_clear()
    for pb in arm.pose.bones:
        pb.matrix_basis.identity()
    f0, f1, step, n = 0, 0, 0, spec.get("bilder") or 1

# Teile
band = bpy.data.objects.get("Stirnband")
show_band = spec.get("stirnband", True)
for ob in [band, *band.children_recursive]:
    ob.hide_render = not show_band
eyes = spec.get("augen", "boese")
eye_keys = sorted(eyes) if isinstance(eyes, list) else [[0, eyes]]


def set_eyes(i):
    kind = [k for f, k in eye_keys if f <= i][-1]
    img = bpy.data.images.get("gesicht_" + kind)
    if not img:
        sys.exit(f"[clip] Gesicht {kind!r} fehlt. Vorhanden: {[im.name[8:] for im in bpy.data.images if im.name.startswith('gesicht_')]}")
    bpy.data.materials["Kopf"].node_tree.nodes["Gesicht"].image = img


# Kamera und Umrisse
mx, my = spec.get("mitte", [0, 0])
zoom = spec.get("zoom", 1.15)
ang = stil.BLICK.get(spec.get("blick", "seite"), spec.get("blick", "seite"))
import math  # noqa: E402
a = math.radians(ang)
center = (mx * H * math.cos(a), mx * H * math.sin(a), zmin + H / 2 + my * H)
stil.place_camera(scene, ang, center, H * zoom * (W / Hpx if W > Hpx else 1), neigung=spec.get("neigung", 0))
stil.setup_outline(scene, H, hals_getrennt=spec.get("hals", "verbunden") == "getrennt")

for i in range(n):
    if only and i not in only:
        continue
    t = f0 + (i * step) % max(f1 - f0, 1e-9) if act else 0
    scene.frame_set(int(t), subframe=t - int(t))
    set_eyes(i)
    scene.render.filepath = str(OUT / f"f_{i:04d}.png")
    bpy.ops.render.render(write_still=True)
print(f"[clip] {n} Bilder, Bewegung {name}, Schritt {step:.3f}")
