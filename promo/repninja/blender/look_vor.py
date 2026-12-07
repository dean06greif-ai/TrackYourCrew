"""Voreinstellungen für das Aussehen je Figur (siehe look.py). Ohne bpy, damit mach_clip.py sie auch lesen kann."""
VOR = {
    "repninja": dict(linien="kompositor", aussen_faktor=2.0, schattierung=True, glow="#C6FF00", bodenschatten=True, stirnband=True,
                     schleife=True, augen="boese", linie_aussen=22.0, linie_innen=9.0),
    "neben": dict(linien="kompositor", aussen_faktor=1.8, schattierung=False, glow=False, bodenschatten=True, stirnband=False,
                  schleife=False, augen="oval", linie_aussen=20.0, linie_innen=8.0),
}


def optionen(spec):
    o = dict(VOR[spec.get("figur", "repninja")])
    for k in o:
        if k in spec:
            o[k] = spec[k]
    return o
