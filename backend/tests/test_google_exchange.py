"""Neuer Login-Weg: Google -> Website (/auth/callback) -> POST /auth/google/exchange (Dean 2026-11-28)."""
from conftest import patch_everywhere
import routes_auth


def _fake_identity(email="neu@example.com"):
    async def f(code, redirect_uri):
        if code == "bad":
            raise routes_auth.GoogleAuthError("token_exchange_failed")
        return {"email": email, "name": "Neu", "email_verified": True, "locale": "de"}
    return f


def test_exchange_legt_konto_an_und_gibt_token(client, db, monkeypatch):
    patch_everywhere(monkeypatch, "_google_identity", _fake_identity())
    cb = sorted(routes_auth._allowed_frontend_callbacks())[0]
    r = client.post("/api/auth/google/exchange", json={"code": "ok", "redirect_uri": cb, "lang": "fr"})
    assert r.status_code == 200
    token = r.json()["token"]
    me = client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"}).json()
    assert me["email"] == "neu@example.com" and me["language"] == "fr"


def test_exchange_lehnt_fremde_ruecksprungadresse_ab(client, monkeypatch):
    patch_everywhere(monkeypatch, "_google_identity", _fake_identity())
    r = client.post("/api/auth/google/exchange", json={"code": "ok", "redirect_uri": "https://boese.example/auth/callback"})
    assert r.status_code == 400


def test_exchange_fehler_von_google(client, monkeypatch):
    patch_everywhere(monkeypatch, "_google_identity", _fake_identity())
    cb = sorted(routes_auth._allowed_frontend_callbacks())[0]
    r = client.post("/api/auth/google/exchange", json={"code": "bad", "redirect_uri": cb})
    assert r.status_code == 401 and r.json()["detail"] == "token_exchange_failed"
