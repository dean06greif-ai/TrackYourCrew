"""Spracherkennung über den Server (Groq) – ohne Netz, Groq wird ersetzt."""
import httpx

from conftest import patch_everywhere, run

AUDIO = b"\x00" * 5000


class FakeGroq:
    """Ersetzt httpx.AsyncClient: merkt sich die Anfrage, antwortet mit festem Status/Text."""
    calls = []
    status = 200
    text = "zehn Liegestütze"

    def __init__(self, *a, **k):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, *a):
        return False

    async def post(self, url, headers=None, data=None, files=None):
        FakeGroq.calls.append({"url": url, "headers": headers, "data": data, "files": files})
        return httpx.Response(FakeGroq.status, json={"text": FakeGroq.text}, request=httpx.Request("POST", url))


def _setup(monkeypatch, key="test-key"):
    import transcribe
    FakeGroq.calls = []
    FakeGroq.status = 200
    FakeGroq.text = "zehn Liegestütze"
    monkeypatch.setattr(transcribe, "GROQ_API_KEY", key)
    monkeypatch.setattr(transcribe.httpx, "AsyncClient", FakeGroq)
    return transcribe


def test_ohne_schluessel_aus(auth, monkeypatch):
    _setup(monkeypatch, key="")
    assert auth.get("/api/voice/server").json() == {"available": False}
    r = auth.post("/api/voice/transcribe", content=AUDIO, headers={"Content-Type": "audio/mp4"})
    assert r.status_code == 503


def test_text_kommt_zurueck_mit_sprache_und_uebungsnamen(auth, user, db, monkeypatch):
    _setup(monkeypatch)
    run(db.user_goals.update_one({"user_id": user["user_id"]}, {"$set": {"exercises": [{"name": "Klimmzüge"}, {"name": "Push Day"}]}}, upsert=True))
    assert auth.get("/api/voice/server").json() == {"available": True}
    r = auth.post("/api/voice/transcribe?lang=de", content=AUDIO, headers={"Content-Type": "audio/mp4; codecs=mp4a.40.2"})
    assert r.status_code == 200 and r.json() == {"text": "zehn Liegestütze"}
    call = FakeGroq.calls[0]
    assert call["data"]["language"] == "de"
    assert "Klimmzüge" in call["data"]["prompt"] and "Push Day" in call["data"]["prompt"]
    assert call["data"]["prompt"].startswith("Heute habe ich")  # deutscher Beispielsatz zieht Whisper ins Deutsche
    assert call["files"]["file"][0] == "audio.m4a" and call["files"]["file"][2] == "audio/mp4"
    assert call["headers"]["Authorization"] == "Bearer test-key"
    # nichts von der Aufnahme gespeichert, nur der Zähler
    assert run(db.voice_usage.count_documents({})) >= 1
    assert all("audio" not in d and "text" not in d for d in run(db.voice_usage.find({}).to_list(10)))


def test_login_noetig_und_groessen(client, auth, monkeypatch):
    _setup(monkeypatch)
    assert client.post("/api/voice/transcribe", content=AUDIO, headers={"Authorization": "Bearer ungueltig"}).status_code == 401
    assert auth.post("/api/voice/transcribe", content=b"\x00" * 10).json() == {"text": ""}
    assert auth.post("/api/voice/transcribe", content=b"\x00" * 2_000_001).status_code == 413
    assert FakeGroq.calls == []


def test_tageslimit_je_nutzer(auth, monkeypatch):
    t = _setup(monkeypatch)
    monkeypatch.setattr(t, "VOICE_USER_DAILY", 2)
    for _ in range(2):
        assert auth.post("/api/voice/transcribe", content=AUDIO).status_code == 200
    assert auth.post("/api/voice/transcribe", content=AUDIO).status_code == 429


def test_groq_fehler_und_ausgelastet(auth, monkeypatch):
    _setup(monkeypatch)
    FakeGroq.status = 500
    assert auth.post("/api/voice/transcribe", content=AUDIO).status_code == 502
    FakeGroq.status = 429
    assert auth.post("/api/voice/transcribe", content=AUDIO).status_code == 429


def test_stille_mit_hinweistext_wird_verworfen(auth, user, db, monkeypatch):
    _setup(monkeypatch)
    run(db.user_goals.update_one({"user_id": user["user_id"]}, {"$set": {"exercises": [{"name": "Klimmzüge"}]}}, upsert=True))
    FakeGroq.text = "Klimmzüge."
    assert auth.post("/api/voice/transcribe", content=AUDIO).json() == {"text": ""}


def test_beispielsatz_in_app_sprache(auth, monkeypatch):
    _setup(monkeypatch)
    auth.post("/api/voice/transcribe?lang=fr", content=AUDIO)
    auth.post("/api/voice/transcribe?lang=xx", content=AUDIO)
    assert FakeGroq.calls[0]["data"]["prompt"].startswith("Aujourd'hui")
    assert "language" not in FakeGroq.calls[1]["data"] and FakeGroq.calls[1]["data"]["prompt"].startswith("Heute")


def test_hinweis_als_antwort_wird_verworfen(auth, monkeypatch):
    _setup(monkeypatch)
    FakeGroq.text = "Heute habe ich 30 Liegestütze und 10 Klimmzüge gemacht, gestern 5 km gelaufen."
    assert auth.post("/api/voice/transcribe", content=AUDIO).json() == {"text": ""}


def test_teile_des_beispielsatzes_sind_echte_eingaben(auth, monkeypatch):
    _setup(monkeypatch)
    for said in ["10 Klimmzüge", "30 Liegestütze", "gestern 5 km gelaufen"]:
        FakeGroq.text = said
        assert auth.post("/api/voice/transcribe", content=AUDIO).json() == {"text": said}


def test_patch_everywhere_kennt_das_modul(monkeypatch):
    patch_everywhere(monkeypatch, "VOICE_USER_DAILY", 5)
