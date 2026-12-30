"""Shared fixtures for unit and integration suites."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client(db_env: str) -> Iterator[TestClient]:
    """HTTP API backed by a fresh migrated test database."""
    from strata_game.server.app import create_app

    with TestClient(create_app()) as c:
        yield c


@pytest.fixture(autouse=True)
def shipped_town(monkeypatch: pytest.MonkeyPatch) -> None:
    """Every test plays the town that ships with the app, whatever strata-taxonomy runs on this machine, and starts with a
    source that holds nothing. A test that wants a strata-taxonomy points GAME_TAXONOMY_URL at one of its own."""
    from strata_game import market_world
    from strata_game.world_source import WorldSource

    monkeypatch.setenv("GAME_TAXONOMY_URL", "http://127.0.0.1:1")
    monkeypatch.setattr(market_world, "SOURCE", WorldSource(market_world.WORLD_ID, market_world.SOURCE.check))
