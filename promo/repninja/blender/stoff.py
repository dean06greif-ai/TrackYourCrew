"""Stirnband-Bänder als Stoff: Schwerkraft, Nachschwingen, kein Eindringen in Kopf, Körper oder Boden (Dean 2026-12-07).

Eigene kleine Rechnung statt Blender-Stoffsimulation, weil clip.py die Posen selbst setzt (kein Zeitablauf in Blender).
Jedes Band ist eine Kette aus 25 Punkten (Mitte jedes Querstreifens). Die ersten zwei Punkte hängen fest am Knoten, der
Rest folgt Verlet-Schritten mit Schwerkraft, Luftwiderstand, fester Länge und Formtreue zur entworfenen Bandform (wie in
Deans Vorlage). Neigt sich der Kopf, dreht sich diese Form zum Boden hin (SCHWER); bei Bewegung schwingt das Band nach,
an der Spitze mehr als am Knoten. Ohne Formtreue läge es im Stand flach am Hinterkopf (von hinten unsichtbar). Bei Schleifen wird vorgerechnet, damit Anfang und Ende zusammenpassen.
"""
import bpy
from mathutils import Quaternion, Vector

G = 9.81
SCHWER = 0.8       # so weit dreht sich die Bandform zur echten Schwerkraft hin, wenn der Kopf geneigt ist (0..1)
SUB = 12           # Teilschritte je Bild
DAEMPFUNG = 0.985  # Anteil der Geschwindigkeit, der je Teilschritt bleibt (Luftwiderstand)
FORM_WURZEL = 0.25 # Formtreue am Knoten (einmal je Teilschritt), fällt zur Spitze ab
FORM_SPITZE = 0.035
ITER = 6


class Band:
    def __init__(self, ob, M_ruhe):
        """M_ruhe: Weltmatrix des Bandes in der Ruhepose (so ist es entworfen: hängt dort richtig)."""
        self.ob = ob
        self.unten = (M_ruhe.to_3x3().inverted() @ Vector((0, 0, -1))).normalized()
        me = ob.data
        self.rest = [v.co.copy() for v in me.vertices]
        n = len(self.rest) // 2
        self.n = n
        self.c = [(self.rest[2 * j] + self.rest[2 * j + 1]) / 2 for j in range(n)]
        self.w = [self.rest[2 * j] - self.rest[2 * j + 1] for j in range(n)]
        self.bahn = {}

    def ziele(self, M):
        """Entworfene Form, um den Knoten so gedreht, dass sie zu SCHWER Teilen nach unten hängt."""
        z = [M @ c for c in self.c]
        jetzt = (M.to_3x3() @ self.unten).normalized()
        q = jetzt.rotation_difference(Vector((0, 0, -1)))
        q = Quaternion().slerp(q, SCHWER)
        k = z[0]
        return [k + q @ (p - k) for p in z]


def _kugel(p, m, r):
    d = p - m
    if d.length < r:
        return m + d.normalized() * r if d.length > 1e-9 else m + Vector((0, 0, r))
    return p


def _kapsel(p, a, b, r):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-12)))
    q = a + ab * t
    d = p - q
    if d.length < r:
        return q + d.normalized() * r if d.length > 1e-9 else p
    return p


def rechnen(bander, lagen, dt, zmin, schleife=True, runden=3):
    """lagen: je Bild dict(M={band: Weltmatrix}, kopf=(mitte, r), koerper=[(a, b, r), ...]).
    Speichert je Band die Punktkette pro Bild in band.bahn[i]."""
    n = len(lagen)
    for bd in bander:
        x = bd.ziele(lagen[0]["M"][bd.ob.name])
        alt = [p.copy() for p in x]
        L = [(x[j + 1] - x[j]).length for j in range(bd.n - 1)]
        form = [FORM_WURZEL + (FORM_SPITZE - FORM_WURZEL) * (j / (bd.n - 1)) ** 0.6 for j in range(bd.n)]
        h = dt / SUB
        g = Vector((0, 0, -G * h * h))
        for r in range(runden if (schleife and n > 1) else 1):
            for i in range(n):
                A = lagen[i]; Bn = lagen[(i + 1) % n] if (schleife or i + 1 < n) else lagen[i]
                z0, z1 = bd.ziele(A["M"][bd.ob.name]), bd.ziele(Bn["M"][bd.ob.name])
                (km0, kr), (km1, _) = A["kopf"], Bn["kopf"]
                for s in range(SUB):
                    u = s / SUB
                    ziel = [a.lerp(b, u) for a, b in zip(z0, z1)]
                    km = km0.lerp(km1, u)
                    neu = []
                    for j in range(bd.n):
                        if j < 2:
                            neu.append(ziel[j]); continue
                        v = (x[j] - alt[j]) * DAEMPFUNG
                        neu.append(x[j] + v + g)
                    alt, x = x, neu
                    for j in range(2, bd.n):
                        x[j] = x[j].lerp(ziel[j], form[j])
                    for _ in range(ITER):
                        for j in range(bd.n - 1):
                            a, b = x[j], x[j + 1]
                            d = b - a; ln = d.length or 1e-9
                            k = (ln - L[j]) / ln
                            if j < 1:
                                x[j + 1] = b - d * k
                            else:
                                x[j] = a + d * k * 0.5; x[j + 1] = b - d * k * 0.5
                        for j in range(2, bd.n):
                            x[j] = _kugel(x[j], km, kr)
                            for (ka, kb, krr) in A["koerper"]:
                                x[j] = _kapsel(x[j], ka, kb, krr)
                            if x[j].z < zmin + 0.004:
                                x[j].z = zmin + 0.004
                if r == (runden - 1 if (schleife and n > 1) else 0):
                    bd.bahn[i] = [p.copy() for p in x]


def anwenden(bander, i, lage):
    """Bandform für Bild i in die Meshes schreiben (lokale Koordinaten des Bandes)."""
    for bd in bander:
        M = lage["M"][bd.ob.name]; Mi = M.inverted(); R = M.to_3x3()
        x = bd.bahn[i]
        co = []
        for j in range(bd.n):
            tan = (x[min(j + 1, bd.n - 1)] - x[max(j - 1, 0)]).normalized()
            w = R @ bd.w[j]
            wl = w.length
            w = (w - tan * w.dot(tan))
            w = w.normalized() * wl if w.length > 1e-9 else R @ bd.w[j]
            co += [Mi @ (x[j] + w / 2), Mi @ (x[j] - w / 2)]
        me = bd.ob.data
        me.vertices.foreach_set("co", [c for v in co for c in v])
        me.update()


def zuruecksetzen(bander):
    for bd in bander:
        bd.ob.data.vertices.foreach_set("co", [c for v in bd.rest for c in v]); bd.ob.data.update()
