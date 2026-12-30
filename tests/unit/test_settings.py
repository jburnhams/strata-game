import pytest

from strata_game import settings


def test_defaults_and_env_overrides(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.delenv("GAME_TAXONOMY_URL")  # set for every test, in conftest.py
    assert settings.etch_url() == "http://127.0.0.1:8376"
    assert settings.taxonomy_url() == "http://127.0.0.1:8378"
    assert settings.default_look() == "child-vivid"
    assert "etch_url" not in settings.SETTINGS.model().model_fields
    assert "taxonomy_url" not in settings.SETTINGS.model().model_fields
    monkeypatch.setenv("GAME_ETCH_URL", "http://127.0.0.1:9000/")
    monkeypatch.setenv("GAME_TAXONOMY_URL", "http://127.0.0.1:9001/")
    monkeypatch.setenv("GAME_DEFAULT_LOOK", "noto")
    assert settings.etch_url() == "http://127.0.0.1:9000"
    assert settings.taxonomy_url() == "http://127.0.0.1:9001"
    assert settings.default_look() == "noto"
    monkeypatch.setenv("GAME_ETCH_URL", "   ")
    monkeypatch.setenv("GAME_TAXONOMY_URL", "   ")
    assert settings.etch_url() == "http://127.0.0.1:8376"
    assert settings.taxonomy_url() == "http://127.0.0.1:8378"
