"""Farbe selbst wählen (Dean 2026-12-03): bleibt gespeichert, mehrere Übungen dürfen dieselbe Farbe haben."""


def _put(auth, exercises):
    return auth.put("/api/goals/me", json={"exercises": exercises})


def test_eigene_farbe_auch_doppelt(auth):
    g = auth.get("/api/goals/me").json()
    exs = g["exercises"]
    first = exs[0]["color"]
    payload = [{k: e[k] for k in ("key", "name", "unit", "icon", "color", "base_value", "progression_pct")} for e in exs]
    payload[1]["color"] = first
    payload[1]["color_custom"] = True
    r = _put(auth, payload)
    assert r.status_code == 200, r.text
    after = {e["key"]: e for e in auth.get("/api/goals/me").json()["exercises"]}
    assert after[exs[1]["key"]]["color"] == first          # selbst gewählt, obwohl doppelt
    assert after[exs[0]["key"]]["color"] == first          # die andere behält ihre Farbe
    assert after[exs[2]["key"]]["color"] == exs[2]["color"]


def test_ohne_markierung_bleibt_alte_regel(auth):
    g = auth.get("/api/goals/me").json()
    exs = g["exercises"]
    payload = [{k: e[k] for k in ("key", "name", "unit", "icon", "color", "base_value", "progression_pct")} for e in exs]
    payload[1]["color"] = exs[0]["color"]  # ohne color_custom: wird ignoriert
    assert _put(auth, payload).status_code == 200
    after = {e["key"]: e for e in auth.get("/api/goals/me").json()["exercises"]}
    assert after[exs[1]["key"]]["color"] == exs[1]["color"]
