"""Eigene Posen ohne Bewegungsdatei (Dean 2026-12-07: erstes Video "jeden Tag an die Stange hängen").

Aufruf aus clip.py, wenn die Beschreibung "pose" enthält, z. B.
  "pose": {"art": "haengen", "griff": 14, "pendel": 2.0, "zittern": 0, "loslassen": null, "stange": 2.25}
Felder (alle freiwillig):
  griff      Winkel der Arme zur Senkrechten in Grad (Griffbreite), Standard 14
  pendel     seitliches Pendeln in Grad (Periode ~2,2 s wie ein echter Körper an der Stange), Standard 1.5
  drehen     leichtes Mitdrehen um die Senkrechte in Grad, Standard 2
  zittern    0..1, kleines schnelles Zittern (Griff gibt nach), Standard 0
  loslassen  Bildnummer, ab der die Figur loslässt und auf den Boden fällt (null = hängt die ganze Zeit)
  stange     Höhe der Stange in Körperhöhen über dem Boden, Standard 1.42 (Füße frei über dem Boden)
  schultern  wie weit die Schultern beim passiven Hängen zu den Ohren gehen, in Grad, Standard 12
Liefert je Bild (armatur_basis, {Knochen: matrix_basis}). Bodenhöhe und Stangenpunkt stehen danach in INFO.
"""
import math

from mathutils import Matrix, Vector

INFO = {}


def _richte(arm, pb, ziel):
    """Knochen pb so drehen, dass er in Weltrichtung ziel zeigt (um seinen Kopf). Gibt neue matrix_basis zurück."""
    AW = arm.matrix_world
    kind = pb.children[0] if pb.children else None
    d = ((AW @ kind.head) - (AW @ pb.head)).normalized() if kind else (AW.to_3x3() @ (pb.tail - pb.head)).normalized()
    q = d.rotation_difference(ziel.normalized())
    R3 = (AW.to_3x3().inverted() @ q.to_matrix() @ AW.to_3x3()).to_4x4()
    rot = Matrix.Translation(pb.head) @ R3 @ Matrix.Translation(-pb.head)
    return arm.convert_space(pose_bone=pb, matrix=rot @ pb.matrix, from_space="POSE", to_space="LOCAL")


def _beuge(arm, pb, achse_welt, grad):
    AW = arm.matrix_world
    R3 = (AW.to_3x3().inverted() @ Matrix.Rotation(math.radians(grad), 3, achse_welt) @ AW.to_3x3()).to_4x4()
    rot = Matrix.Translation(pb.head) @ R3 @ Matrix.Translation(-pb.head)
    return arm.convert_space(pose_bone=pb, matrix=rot @ pb.matrix, from_space="POSE", to_space="LOCAL")


def _grundpose(scene, arm, o, oben=1.0):
    """Hängepose (oben=1) bzw. Ruhepose (oben=0) als {Knochen: basis}; oben dazwischen = Übergang beim Loslassen."""
    PB = arm.pose.bones
    for pb in PB:
        pb.matrix_basis = Matrix.Identity(4)
    arm.matrix_basis = INFO["base0"]
    import bpy
    bpy.context.view_layer.update()
    out = {}
    up = Vector((0, 0, 1))
    for seite, s in (("Left", 1), ("Right", -1)):
        sh = PB[seite + "Shoulder"]
        out[sh.name] = _beuge(arm, sh, Vector((0, -1, 0)), s * o.get("schultern", 12) * oben)
        sh.matrix_basis = out[sh.name]
        bpy.context.view_layer.update()
        a = math.radians(o.get("griff", 14))
        ziel_oben = Vector((s * math.sin(a), 0.0, math.cos(a)))
        upper = PB[seite + "Arm"]
        rest = ((arm.matrix_world @ PB[seite + "ForeArm"].head) - (arm.matrix_world @ upper.head)).normalized()
        ziel = rest.slerp(ziel_oben, oben) if oben < 1 else ziel_oben
        out[upper.name] = _richte(arm, upper, ziel)
        upper.matrix_basis = out[upper.name]
        bpy.context.view_layer.update()
        fa = PB[seite + "ForeArm"]
        out[fa.name] = _richte(arm, fa, ziel)  # Ellbogen gestreckt (passives Hängen)
        st = (o.get("strecken", 1.0) - 1) * oben  # Arme beim Hängen länger (Kopf ist groß, sonst reicht der Arm nicht drüber)
        if st:  # Unterarm in Armrichtung verschieben: die Haut des Oberarms dehnt sich, Dicke bleibt
            fa.matrix_basis = out[fa.name]
            bpy.context.view_layer.update()
            ob_len = (fa.head - upper.head).length
            d_arm = (fa.head - upper.head).normalized()
            out[fa.name] = arm.convert_space(pose_bone=fa, matrix=Matrix.Translation(d_arm * ob_len * st) @ fa.matrix,
                                             from_space="POSE", to_space="LOCAL")
        fa.matrix_basis = out[fa.name]
        bpy.context.view_layer.update()
        # Beine: locker, Füße zeigen leicht nach unten
        foot = PB[seite + "Foot"]
        out[foot.name] = _beuge(arm, foot, Vector((1, 0, 0)), -25 * oben)
        foot.matrix_basis = out[foot.name]
        bpy.context.view_layer.update()
    return out


def haengen(scene, arm, n, fps, o, zmin, H):
    PB = arm.pose.bones
    import bpy
    los = o.get("loslassen")
    INFO["base0"] = arm.matrix_basis.copy()
    fest = _grundpose(scene, arm, o, 1.0)
    for pb in PB:
        pb.matrix_basis = fest.get(pb.name, Matrix.Identity(4))
    bpy.context.view_layer.update()
    AW = arm.matrix_world
    # Griffpunkt: Mitte zwischen den Armenden (Handknochen-Spitze)
    # Achtung: die Knochen-Spitzen (tail) dieses Rigs liegen weit daneben, nur die Köpfe stimmen. Armende = Handkopf
    # plus ein Stück in Armrichtung (runde Kappe, keine Hände).
    hands = []
    for s in ("Left", "Right"):
        hk, fk = AW @ PB[s + "Hand"].head, AW @ PB[s + "ForeArm"].head
        hands.append(hk + (hk - fk).normalized() * o.get("kappe", 0.05) * H)
    griff = (hands[0] + hands[1]) / 2
    stange_z = zmin + o.get("stange", 1.42) * H
    hoch = stange_z - griff.z
    print("[pose] Griff", round(griff.z / H, 3), "H, Füße frei um", round(hoch / H, 3), "H")
    INFO.update(stange=(griff.x, griff.y, stange_z), hands=[(h.x, h.y, h.z + hoch) for h in hands])
    P = Vector((griff.x, griff.y, stange_z))
    T_per = 2.2
    frames = []
    fall_t0 = None
    for i in range(n):
        t = i / fps
        ph = 2 * math.pi * t / T_per
        th = math.radians(o.get("pendel", 1.5)) * math.sin(ph)
        dr = math.radians(o.get("drehen", 2.0)) * math.sin(ph * 0.5 + 0.7)
        z = o.get("zittern", 0)
        if z:
            th += math.radians(0.6 * z) * math.sin(2 * math.pi * 9.3 * t) + math.radians(0.4 * z) * math.sin(2 * math.pi * 13.1 * t + 1)
        if los is not None and i >= los:
            if fall_t0 is None:
                fall_t0 = t
            tf = t - fall_t0
            # freier Fall bis die Füße auf dem Boden stehen, dann stehen bleiben
            drop = min(9.81 * tf * tf / 2, hoch)
            oben = max(0.0, 1.0 - tf / 0.35)
            basis = _grundpose(scene, arm, o, oben * oben * (3 - 2 * oben))
            th *= oben
            M = Matrix.Translation((0, 0, hoch - drop))
            if drop >= hoch:  # Landung: kurz in die Knie
                k = min(1.0, (tf - math.sqrt(2 * max(hoch, 0) / 9.81)) / 0.25)
                squash = math.sin(math.pi * k) * 0.025 * H
                M = Matrix.Translation((0, 0, -squash))
        else:
            basis = fest
            M = Matrix.Translation(P) @ Matrix.Rotation(dr, 4, "Z") @ Matrix.Rotation(th, 4, "Y") @ Matrix.Translation(-P) @ Matrix.Translation((0, 0, hoch))
        frames.append((M @ INFO["base0"], {pb.name: basis.get(pb.name, Matrix.Identity(4)).copy() for pb in PB}))
    return frames


def schulter_starr(ob, arm, innen=0.08, aussen=0.115):
    """Rumpf und Arm sauber trennen (nur zur Laufzeit, die .blend bleibt): Haut näher als `innen` (m, seitlich von der
    Körpermitte) folgt nur dem Rumpf, weiter als `aussen` nur dem Arm, dazwischen weicher Übergang. Sonst zieht ein
    hochgestreckter Arm die Brustseite mit (Beule an der Schulter, Löcher am Hals)."""
    PB = arm.pose.bones
    AW = arm.matrix_world
    mitte = (AW @ PB["Spine"].head).x
    gi = {g.name: g for g in ob.vertex_groups}
    MW = ob.matrix_world
    for seite, s in (("Left", 1), ("Right", -1)):
        armg = [gi[seite + "Shoulder"], gi[seite + "Arm"]]
        armi = {g.index for g in armg}
        for v in ob.data.vertices:
            co = MW @ v.co
            d = (co.x - mitte) * s
            if co.z < 0.8 or d < 0:
                continue
            k = min(1.0, max(0.0, (d - innen) / (aussen - innen)))
            f = k * k * (3 - 2 * k)
            ws = {g.group: g.weight for g in v.groups}
            aw = sum(w for i, w in ws.items() if i in armi)
            bw = sum(w for i, w in ws.items() if i not in armi and ob.vertex_groups[i].name.startswith(("Spine", "neck", "Hips")))
            tot = aw + bw
            if tot < 1e-6 or (aw < 1e-6 and f == 0) or (bw < 1e-6 and f == 1):
                continue
            for i, w in ws.items():
                if i in armi:
                    nw = w / aw * f * tot if aw > 1e-6 else 0.0
                elif ob.vertex_groups[i].name.startswith(("Spine", "neck", "Hips")):
                    nw = w / bw * (1 - f) * tot if bw > 1e-6 else 0.0
                else:
                    continue
                ob.vertex_groups[i].add([v.index], nw, "REPLACE")
            if aw < 1e-6 and f > 0:
                gi[seite + "Arm"].add([v.index], f * tot, "REPLACE")


def stehen(scene, arm, n, fps, o, zmin, H):
    """Ruhig stehen und leicht atmen/wippen (für Nebenfiguren, die zuschauen). "wippen" in Grad, Standard 0.8."""
    PB = arm.pose.bones
    base0 = arm.matrix_basis.copy()
    AW = arm.matrix_world
    fuss = (AW @ PB["LeftToeBase"].head + AW @ PB["RightToeBase"].head) / 2
    P = Vector((fuss.x, fuss.y, zmin))
    frames = []
    for i in range(n):
        ph = 2 * math.pi * i / fps / o.get("periode", 3.0)
        th = math.radians(o.get("wippen", 0.8)) * math.sin(ph)
        M = Matrix.Translation(P) @ Matrix.Rotation(th, 4, "Y") @ Matrix.Translation(-P)
        frames.append((M @ base0, {pb.name: Matrix.Identity(4) for pb in PB}))
    return frames
