"""Boost in den Einstellungen ausschalten nimmt den Boost dieser Woche zurück (Dean 2026-12-01)."""


def _goals(client, u):
    return client.get("/api/goals/me", headers=u["headers"]).json()


def test_ausschalten_nimmt_boost_zurueck_und_wieder_frei_waehlbar(client, make_user):
    u = make_user("Bo", handle="BOOST")
    client.put("/api/me/hide-boost-buttons", json={"hide_boost_buttons": False}, headers=u["headers"])
    assert client.post("/api/boost", json={"exercise_key": "ex2"}, headers=u["headers"]).status_code == 200
    assert len(_goals(client, u)["boosts"]) == 1
    # Boost aus -> Boost dieser Woche weg
    client.put("/api/me/hide-boost-buttons", json={"hide_boost_buttons": True}, headers=u["headers"])
    assert _goals(client, u)["boosts"] == []
    # wieder an -> frei neu wählbar (auch eine andere Übung)
    client.put("/api/me/hide-boost-buttons", json={"hide_boost_buttons": False}, headers=u["headers"])
    assert client.post("/api/boost", json={"exercise_key": "ex1"}, headers=u["headers"]).status_code == 200
    assert [b["exercise_key"] for b in _goals(client, u)["boosts"]] == ["ex1"]
