import pytest

from strata_game import settings


def test_defaults_and_env_overrides(monkeypatch: pytest.MonkeyPatch):
    assert settings.etch_url() == "http://127.0.0.1:8376"
    assert settings.default_look() == "child-vivid"
    assert "etch_url" not in settings.SETTINGS.model().model_fields
    monkeypatch.setenv("GAME_ETCH_URL", "http://127.0.0.1:9000/")
    monkeypatch.setenv("GAME_DEFAULT_LOOK", "noto")
    assert settings.etch_url() == "http://127.0.0.1:9000"
    assert settings.default_look() == "noto"
    monkeypatch.setenv("GAME_ETCH_URL", "   ")
    assert settings.etch_url() == "http://127.0.0.1:8376"
