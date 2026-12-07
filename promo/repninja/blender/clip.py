"""Einen Clip aus der fertigen Figur rendern. Wird von mach_clip.py aufgerufen, nicht von Hand.

  blender -b <repninja.blend> -P clip.py -- <clip.json> <ausgabeordner> [--nur 0,5,10]

Die Beschreibung (JSON) sagt nur noch, WAS zu sehen ist; wie die Figur aussieht, steckt in der .blend, in look.py
(Voreinstellung "figur": "repninja" | "neben", Optionen siehe look.py) und in stil.py (alte Bild-Umrisse).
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
  arme_ab     Mindestwinkel der hängenden Arme zum Rumpf in Grad (Standard 22, 0 = aus)
  schichten   Abstand, um den das vordere Bein vor das hintere rückt, in Körperhöhen (Standard 0.04, 0 = aus)
  hinten_dunkler  0 bis 0.2: was hinter der Körpermitte liegt, wird so viel dunkler (Tiefe), Standard 0
  handgelenk_steif  true (Standard): Armende knickt nie ab, die Figur hat keine Hände (Dean 2026-12-07)
  stoff       true (Standard): Stirnband-Bänder hängen nach Schwerkraft und schwingen nach (stoff.py)
  pose        eigene Pose ohne Bewegungsdatei, z. B. {"art": "haengen", …} (Felder in posen.py); braucht "bilder"
  punkte      true: Bildposition wichtiger Körperstellen je Bild nach punkte.json (für Effekte im Schnitt)
  hals        "verbunden" (Standard, Dean 2026-12-06: keine Linie zwischen Kopf und Hals) | "getrennt"
"""
import json
import os
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import stil  # noqa: E402
import look  # noqa: E402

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
LOOK = look.optionen(spec)
show_band = LOOK["stirnband"]
for ob in [band, *band.children_recursive]:
    ob.hide_render = not show_band or (ob.name.startswith("Schleife") and not LOOK["schleife"])
eyes = LOOK["augen"]  # Hauptfigur "boese", Nebenfiguren "oval" (oder "ohne" = gesichtslos)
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
stil.setup_outline(scene, H, hals_getrennt=spec.get("hals", "verbunden") == "getrennt",
                  hinten_dunkler=spec.get("hinten_dunkler", 0.0), aussen_faktor=LOOK["aussen_faktor"])
if LOOK["linien"] == "freestyle":
    look.freestyle(scene, LOOK)
# Bodenhöhe im Bild (für den Bodenschatten in mach_clip.py; Kamera steht still)
from bpy_extras.object_utils import world_to_camera_view  # noqa: E402
from mathutils import Vector as _V  # noqa: E402
bpy.context.view_layer.update()  # Kamera steht erst nach dem Update an ihrem Platz
_b = world_to_camera_view(scene, scene.camera, _V((0, 0, zmin)))
(OUT / "boden.json").write_text(json.dumps({"y": 1 - _b.y}), encoding="utf-8")
if LOOK["schattierung"]:
    look.schattierung(scene)
else:
    look.flach()

# ---------- Posen erst ausrechnen und korrigieren, dann rendern ----------
from mathutils import Matrix, Vector  # noqa: E402

ARME_AB = math.radians(spec.get("arme_ab", 22))   # hängende Arme halten mindestens diesen Winkel Abstand zum Rumpf
SCHICHT = spec.get("schichten", 0.04) * H         # so weit rücken die Beine in Blickrichtung auseinander
PB = arm.pose.bones


def spread_arms():
    """Hängende Arme nicht im Rumpf versinken lassen (Vorlage: Arme stehen sichtbar ab). Gilt für jede Bewegung;
    je weiter ein Arm gehoben ist, desto weniger greift es. Liefert {Knochen: neue matrix_basis}."""
    if not ARME_AB or "LeftArm" not in PB:
        return {}
    up = (PB["neck"].head - PB["Hips"].head).normalized()
    lat = PB["LeftArm"].head - PB["RightArm"].head
    lat = (lat - up * lat.dot(up)).normalized()
    out = {}
    for name, s in (("LeftArm", 1), ("RightArm", -1)):
        pb = PB[name]
        d = (pb.tail - pb.head).normalized()
        o = lat * s
        haengt = min(1.0, max(0.0, (d.dot(-up) - 0.2) / 0.5))
        x = ARME_AB - math.asin(max(-1.0, min(1.0, d.dot(o))))
        e = math.radians(4)
        delta = haengt * 0.5 * (x + math.sqrt(x * x + e * e))
        axis = d.cross(o)
        if delta < 1e-4 or axis.length < 1e-6:
            continue
        rot = Matrix.Translation(pb.head) @ Matrix.Rotation(delta, 4, axis.normalized()) @ Matrix.Translation(-pb.head)
        out[name] = arm.convert_space(pose_bone=pb, matrix=rot @ pb.matrix, from_space="POSE", to_space="LOCAL")
    return out


todo = [i for i in range(n) if not only or i in only]
poses = []
POSE = spec.get("pose")
if spec.get("volumen", bool(POSE)):  # Arme weit über Kopf: Haut behält ihr Volumen (sonst Beulen/Löcher an der Schulter)
    for md in bpy.data.objects["Koerper"].modifiers:
        if md.type == "ARMATURE":
            md.use_deform_preserve_volume = True
if POSE:
    import posen  # noqa: E402
    if POSE.get("schulter_starr", True):
        posen.schulter_starr(bpy.data.objects["Koerper"], arm, *POSE.get("schulter_zone", [0.08, 0.115]))
    for i, (mb, basis) in enumerate(getattr(posen, POSE["art"])(scene, arm, n, fps, POSE, zmin, H)):
        poses.append((i, mb, basis))
    (OUT / "pose.json").write_text(json.dumps({k: v for k, v in posen.INFO.items() if k != "base0"}, default=list), encoding="utf-8")
for i in range(n if not POSE else 0):  # alle Bilder ausrechnen (die Stoff-Rechnung braucht den ganzen Ablauf), gerendert wird nur todo
    t = f0 + (i * step) % max(f1 - f0, 1e-9) if act else 0
    scene.frame_set(int(t), subframe=t - int(t))
    basis = {pb.name: pb.matrix_basis.copy() for pb in PB}
    basis.update(spread_arms())
    if spec.get("handgelenk_steif", True):  # Figur hat keine Hände: Armende bleibt gerade in Verlängerung des Unterarms
        for hn in ("LeftHand", "RightHand"):
            if hn in basis:
                basis[hn] = Matrix.Identity(4)
    poses.append((i, arm.matrix_basis.copy(), basis))
arm.animation_data_clear()  # ab hier gilt nur noch die ausgerechnete Pose

# Ruhe-Ort jedes Pixels mitschreiben (ruhe_####.exr): damit erkennt mach_clip.py dieselbe Linie im Nachbarbild auch
# bei schneller Bewegung und entfernt Linienstücke, die nur in einem einzigen Bild aufblitzen (Dean 2026-12-06)
ruhe_out = None
if spec.get("ruhe_ausgabe", LOOK["linien"] == "kompositor"):
    t = scene.compositing_node_group
    rl = next(nd for nd in t.nodes if nd.bl_idname == "CompositorNodeRLayers")
    ruhe_out = t.nodes.new("CompositorNodeOutputFile")
    ruhe_out.directory = str(OUT)
    ruhe_out.format.media_type = "IMAGE"; ruhe_out.format.file_format = "OPEN_EXR"; ruhe_out.format.color_depth = "16"
    ruhe_out.file_output_items.new("RGBA", "ruhe")
    t.links.new(rl.outputs["ruhe"], ruhe_out.inputs["ruhe"])

body = bpy.data.objects["Koerper"]
schicht = bpy.data.node_groups["Schichten"].nodes if "Schichten" in bpy.data.node_groups else None
if os.environ.get("RN_DEBUG"):  # Diagnose: eigenes Skript vor dem Rendern ausführen (z. B. Körperhälften einfärben)
    exec(open(os.environ["RN_DEBUG"], encoding="utf-8").read())
# ---------- Stirnband-Bänder als Stoff (stoff.py) ----------
import stoff  # noqa: E402
baender = []
if show_band and spec.get("stoff", True):
    for pb in PB:
        pb.matrix_basis = Matrix.Identity(4)
    arm.matrix_basis = Matrix.Identity(4) if not poses else poses[0][1]
    bpy.context.view_layer.update()
    baender = [stoff.Band(bpy.data.objects[nm], bpy.data.objects[nm].matrix_world.copy())
               for nm in ("Band_oben", "Band_unten") if nm in bpy.data.objects]
if baender:
    kopf_ob = bpy.data.objects["Kopf"]; kr = scene["kopf_r"] * 1.04
    lagen = []
    for i, mb, basis in poses:
        arm.matrix_basis = mb
        for pb in PB:
            pb.matrix_basis = basis[pb.name]
        bpy.context.view_layer.update()
        AW = arm.matrix_world
        km = kopf_ob.matrix_world @ (sum((Vector(c) for c in kopf_ob.bound_box), Vector()) / 8)
        hals, hip, brust = (AW @ PB[b].head for b in ("neck", "Hips", "Spine"))
        lagen.append(dict(M={bd.ob.name: bd.ob.matrix_world.copy() for bd in baender}, kopf=(km, kr),
                          koerper=[(hals, hip, H * 0.085), (AW @ PB["LeftArm"].head, AW @ PB["RightArm"].head, H * 0.06)]))
    stoff.rechnen(baender, lagen, dt=step / SRC_FPS if act else 1 / fps, zmin=zmin,
                  schleife=bool(act) and not spec.get("bilder"), runden=3)
    if POSE:  # eigene Pose: erst 1 Sekunde in der Startlage einschwingen, dann den Ablauf rechnen
        stoff.rechnen(baender, [lagen[0]] * 30 + lagen, dt=1 / fps, zmin=zmin, schleife=False)
        for bd in baender:
            bd.bahn = {k - 30: v for k, v in bd.bahn.items() if k >= 30}
    elif not act:  # Ruhepose: ausgehängt rechnen (1 Sekunde), sonst zeigt Bild 0 die Startform
        stoff.rechnen(baender, lagen * 30, dt=1 / 30, zmin=zmin, schleife=False)
        for bd in baender:
            bd.bahn = {0: bd.bahn[len(lagen) * 30 - 1]}
poses = [p for p in poses if p[0] in todo]
punkte_alle = {}
for i, mb, basis in poses:
    arm.matrix_basis = mb
    for pb in PB:
        pb.matrix_basis = basis[pb.name]
    bpy.context.view_layer.update()
    if schicht:
        # Körperhälfte auf der Kamera-Seite nach vorn, die andere nach hinten (von vorn/hinten gesehen: kein Versatz)
        zur_kamera = scene.camera.matrix_world.to_3x3() @ Vector((0, 0, 1))
        plus, minus = ("Left", "Right") if scene.get("bein_plus", "Left") == "Left" else ("Right", "Left")
        quer = (arm.matrix_world.to_3x3() @ (PB[plus + "UpLeg"].head - PB[minus + "UpLeg"].head)).normalized()
        nah = quer.dot(zur_kamera)  # > 0: Plus-Seite zeigt zur Kamera
        lokal = body.matrix_world.to_3x3().inverted() @ (zur_kamera * SCHICHT)
        schicht["Versatz_p"].vector = lokal * max(0.0, nah)
        schicht["Versatz_m"].vector = lokal * max(0.0, -nah)
    if baender:
        stoff.anwenden(baender, i, lagen[i])
    set_eyes(i)
    if spec.get("punkte"):
        AWp = arm.matrix_world
        pk = {}
        for bn in ("Head", "neck", "Spine", "Spine01", "Spine02", "Hips", "LeftArm", "RightArm", "LeftForeArm",
                   "RightForeArm", "LeftHand", "RightHand", "LeftUpLeg", "RightUpLeg", "LeftLeg", "RightLeg", "LeftFoot", "RightFoot"):
            for end, v in (("", PB[bn].head), ("_ende", PB[bn].tail)):
                c = world_to_camera_view(scene, scene.camera, AWp @ v)
                pk[bn + end] = [round(c.x, 4), round(1 - c.y, 4)]
        for sd in ("Left", "Right"):  # Armende (runde Kappe) = Griffpunkt an der Stange
            hk, fk = AWp @ PB[sd + "Hand"].head, AWp @ PB[sd + "ForeArm"].head
            c = world_to_camera_view(scene, scene.camera, hk + (hk - fk).normalized() * 0.05 * H)
            pk[sd + "Griff"] = [round(c.x, 4), round(1 - c.y, 4)]
        punkte_alle[i] = pk
    if ruhe_out:
        ruhe_out.file_name = f"r_{i:04d}_"
    scene.render.filepath = str(OUT / f"f_{i:04d}.png")
    bpy.ops.render.render(write_still=True)
if punkte_alle:
    (OUT / "punkte.json").write_text(json.dumps(punkte_alle), encoding="utf-8")
print(f"[clip] {n} Bilder, Bewegung {name}, Schritt {step:.3f}")
