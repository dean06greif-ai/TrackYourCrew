"""Server tagsüber wach halten (Dean 2026-11-29): nur auf Render, 6:00–0:20 Berlin."""
from datetime import datetime, timezone

from keepawake import keep_awake_due, keep_awake_url


def at(h, m=0):
    return datetime(2026, 11, 29, h, m, tzinfo=timezone.utc)  # Berlin = UTC+1


def test_zeitfenster():
    assert keep_awake_due(at(5))            # 6:00 Berlin
    assert keep_awake_due(at(14))
    assert keep_awake_due(at(23, 10))       # 0:10 Berlin (Wochenbericht montags 0:00)
    assert not keep_awake_due(at(23, 30))   # 0:30 Berlin
    assert not keep_awake_due(at(3))        # 4:00 Berlin


def test_nur_auf_render_und_abschaltbar(monkeypatch):
    monkeypatch.delenv("RENDER_EXTERNAL_URL", raising=False)
    assert keep_awake_url() is None
    monkeypatch.setenv("RENDER_EXTERNAL_URL", "https://x.onrender.com/")
    assert keep_awake_url() == "https://x.onrender.com/api/health"
    monkeypatch.setenv("KEEP_AWAKE", "0")
    assert keep_awake_url() is None
