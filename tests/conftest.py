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
