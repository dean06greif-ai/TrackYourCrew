"""Aufliegende Armenden und Füße fest auf den Boden stellen (Dean 2026-12-07: Bewegung muss am Skelett sauber sein).

Nach dem Übertragen einer Bewegung: Wo ein Armende oder Fuß den Boden berührt, bleibt er dort stehen, statt zu rutschen
oder einzusinken. Arme und Beine werden dafür mit einer Zwei-Knochen-Rechnung (IK) nachgeführt; Ellbogen bzw. Knie
bleiben auf ihrer Seite. Reicht ein gestrecktes Bein nicht, rückt die Hüfte nach. Die Figur hat keine Hände: das Armende
ist eine runde Kappe in Verlängerung des Unterarms und rollt auf dem Boden ab (Mittelpunkt fest). Füße drehen um ihren
tiefsten Punkt (z. B. Zehen beim Liegestütz).
Knochenlagen werden selbst aus matrix_basis gerechnet: beim Aufbau wertet Blender die Pose nicht aus.
"""
import bpy
from mathutils import Matrix, Vector

NAH = 0.035     # gilt als aufliegend, wenn so nah am Boden (Anteil Körperhöhe)
UEBERGANG = 3   # Bilder Überblendung am Anfang/Ende einer Auflage
HAENDE = ("LeftHand", "RightHand")


class Pose:
    """Pose-Matrizen (Armatur-Raum) aus matrix_basis, Eltern zuerst; setzen über Wunsch-Matrix."""

    def __init__(self, arm):
        self.arm, self.B, self.PB = arm, arm.data.bones, arm.pose.bones
        self.rel = {b.name: ((b.parent.matrix_local.inverted() @ b.matrix_local) if b.parent else b.matrix_local)
                    for b in self.B}
        self.neu()

    def neu(self):
        self.m = {}
        for b in self.B:
            base = (self.m[b.parent.name] @ self.rel[b.name]) if b.parent else self.rel[b.name]
            self.m[b.name] = base @ self.PB[b.name].matrix_basis

    def setzen(self, name, want):
        b = self.B[name]
        base = (self.m[b.parent.name] @ self.rel[name]) if b.parent else self.rel[name]
        self.PB[name].matrix_basis = base.inverted() @ want
        self.neu()


def _gruppe(body, namen):
    gi = {g.name: g.index for g in body.vertex_groups}
    ids = {gi[n] for n in namen if n in gi}
    return [v.co.copy() for v in body.data.vertices if sum(g.weight for g in v.groups if g.group in ids) > 0.5]


def _abschnitte(flags):
    out, start = [], None
    for i, f in enumerate(flags + [False]):
        if f and start is None:
            start = i
        elif not f and start is not None:
            out.append((start, i - 1)); start = None
    return out


def _gewicht(n, abschnitte):
    w = [0.0] * n
    for a, b in abschnitte:
        for i in range(n):
            dist = 0 if a <= i <= b else (a - i if i < a else i - b)
            if dist <= UEBERGANG:
                w[i] = max(w[i], 1 - dist / (UEBERGANG + 1))
    return w


def _ik(P, oben, unten, ende, ziel):
    """Zwei Knochen drehen, damit der Punkt ende (Armatur-Raum, fest am unteren Knochen) auf ziel landet."""
    S, E, C = P.m[oben].translation, P.m[unten].translation, ende
    a, b = (E - S).length, (C - E).length
    dv = ziel - S; d = min(max(dv.length, abs(a - b) + 1e-6), (a + b) * 0.9999)
    u = dv.normalized()
    pol = (E - S) - u * (E - S).dot(u)
    n = pol.normalized() if pol.length > 1e-9 else Vector((0, 0, 1)).cross(u).normalized()
    x = (a * a - b * b + d * d) / (2 * d); h = max(a * a - x * x, 0) ** 0.5
    E2 = S + u * x + n * h; C2 = S + u * d
    T1 = Matrix.Translation(S) @ (E - S).rotation_difference(E2 - S).to_matrix().to_4x4() @ Matrix.Translation(-S)
    Wu = T1 @ P.m[unten]
    P.setzen(oben, T1 @ P.m[oben])
    C1 = T1 @ C
    T2 = Matrix.Translation(E2) @ (C1 - E2).rotation_difference(C2 - E2).to_matrix().to_4x4() @ Matrix.Translation(-E2)
    P.setzen(unten, T2 @ Wu)


def _kurven(act):
    if hasattr(act, "fcurves") and len(act.fcurves):
        return list(act.fcurves)
    return [fc for L in getattr(act, "layers", []) for st in L.strips for bag in st.channelbags for fc in bag.fcurves]


def fixieren(arm, act, body, zmin_welt, H_welt):
    scene = bpy.context.scene
    B, PB = arm.data.bones, arm.pose.bones
    AWi = arm.matrix_world.inverted()
    sk = arm.matrix_world.to_scale()[0]
    zmin = (AWi @ Vector((0, 0, zmin_welt))).z   # Boden im Armatur-Raum (Meshy-Armatur ist 0.01 skaliert)
    H = H_welt / sk
    oben_ax = (AWi.to_3x3() @ Vector((0, 0, 1))).normalized()
    if abs(oben_ax.z) < 0.99:
        print("[kontakt] Armatur ist gedreht, Bodenkorrektur übersprungen"); return
    BW = AWi @ body.matrix_world
    frames = sorted({int(round(k.co.x)) for fc in _kurven(act) for k in fc.keyframe_points})
    P = Pose(arm)
    glieder = []
    for s in ("Left", "Right"):
        fa, hd = B[s + "ForeArm"], B[s + "Hand"]
        pts = [BW @ p for p in _gruppe(body, [s + "Hand"])]
        if pts:
            dirr = (hd.head_local - fa.head_local).normalized()
            L = max((p - hd.head_local).dot(dirr) for p in pts)
            rad = sorted(((p - hd.head_local) - dirr * (p - hd.head_local).dot(dirr)).length for p in pts)
            r = rad[len(rad) // 2]
            c_lok = fa.matrix_local.inverted() @ (hd.head_local + dirr * max(L - r, 0))
            glieder.append(dict(art="arm", oben=s + "Arm", unten=s + "ForeArm", lok=c_lok, r=r))
    for s in ("Left", "Right"):
        pts = [BW @ p for p in _gruppe(body, [s + "Foot", s + "ToeBase"])]
        if pts:
            glieder.append(dict(art="bein", oben=s + "UpLeg", unten=s + "Leg", fuss=s + "Foot", zeh=s + "ToeBase",
                                pts=pts))

    def kappe(g):
        return P.m[g["unten"]] @ g["lok"]

    def fusspunkt(g, bone, p):
        return P.m[bone] @ B[bone].matrix_local.inverted() @ p

    def laden(f):
        scene.frame_set(f)
        for hn in HAENDE:
            if hn in PB:
                PB[hn].matrix_basis = Matrix.Identity(4)
        P.neu()

    # 1. Durchgang: Lage je Bild messen
    mess = {id(g): [] for g in glieder}
    for f in frames:
        laden(f)
        for g in glieder:
            if g["art"] == "arm":
                c = kappe(g); mess[id(g)].append((c, c.z - g["r"]))
            else:
                best = None
                for bone in (g["zeh"], g["fuss"]):
                    for p in g["pts"]:
                        w = fusspunkt(g, bone, p)
                        if best is None or w.z < best[0].z:
                            best = (w, best and 0 or 0, bone, p)
                mess[id(g)].append((best[0], best[0].z, best[2], best[3]))
    plan = {}
    for g in glieder:
        m = mess[id(g)]
        abschn = _abschnitte([z - zmin < NAH * H for _, z, *__ in m])
        if not abschn:
            continue
        w = _gewicht(len(m), abschn)
        ziele = [None] * len(m)
        for a, b in abschn:
            if g["art"] == "arm":
                mitte = sum((m[i][0] for i in range(a, b + 1)), Vector()) / (b - a + 1)
                ziel = ("kappe", Vector((mitte.x, mitte.y, zmin + g["r"])))
            else:
                mid = (a + b) // 2
                ziel = ("dreh", Vector((m[mid][0].x, m[mid][0].y, zmin)), m[mid][2], m[mid][3])
            for i in range(max(0, a - UEBERGANG), min(len(m), b + UEBERGANG + 1)):
                ziele[i] = ziel
        plan[id(g)] = (w, ziele)

    # 2. Durchgang: korrigieren und neu setzen
    for k, f in enumerate(frames):
        laden(f)
        beine = [g for g in glieder if g["art"] == "bein" and id(g) in plan and plan[id(g)][0][k]]
        schub = []
        for g in beine:
            w, ziele = plan[id(g)]
            _, t, bone, p = ziele[k]
            zk = P.m[g["fuss"]].translation + (t - fusspunkt(g, bone, p)) * w[k]
            S = P.m[g["oben"]].translation
            reich = (P.m[g["unten"]].translation - S).length + (P.m[g["fuss"]].translation - P.m[g["unten"]].translation).length
            d = zk - S
            if d.length > reich * 0.999:
                schub.append(d - d.normalized() * reich * 0.999)
        if schub:
            v = max(schub, key=lambda x: x.length)
            P.setzen("Hips", Matrix.Translation(v) @ P.m["Hips"])
        for g in beine:
            w, ziele = plan[id(g)]
            _, t, bone, p = ziele[k]
            fest = {bn: P.m[bn].copy() for bn in (g["fuss"], g["zeh"])}
            delta = (t - fusspunkt(g, bone, p)) * w[k]
            kn = P.m[g["fuss"]].translation.copy()
            _ik(P, g["oben"], g["unten"], kn, kn + delta)
            for bn in (g["fuss"], g["zeh"]):  # Fuß behält seine Drehung, wandert nur mit
                P.setzen(bn, Matrix.Translation(delta) @ fest[bn])
        for g in glieder:
            if g["art"] != "arm" or id(g) not in plan or not plan[id(g)][0][k]:
                continue
            w, ziele = plan[id(g)]
            c = kappe(g)
            _ik(P, g["oben"], g["unten"], c, c.lerp(ziele[k][1], w[k]))
        for pb in PB:
            pb.keyframe_insert("rotation_quaternion", frame=f)
        PB["Hips"].keyframe_insert("location", frame=f)
    print("[kontakt]", act.name, {g["oben"]: (sum(1 for x in plan[id(g)][0] if x == 1.0) if id(g) in plan else 0)
                                  for g in glieder})
