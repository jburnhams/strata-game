"""Real HTTP server integration test over SQLite in the isolated home folder."""

import json
import urllib.error
import urllib.request
from collections.abc import Callable, Iterator
from contextlib import AbstractContextManager
from typing import Any

import pytest
from fastapi import FastAPI

LiveApp = Callable[[FastAPI], AbstractContextManager[str]]


@pytest.fixture
def server(live_app: LiveApp) -> Iterator[str]:
    from strata_game.server.app import create_app

    with live_app(create_app()) as base:
        yield base


def call(base: str, method: str, path: str, body: object = None) -> tuple[int, Any]:
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + path, data=data, method=method, headers={"Content-Type": "application/json"})  # noqa: S310
    try:
        with urllib.request.urlopen(req, timeout=10) as r:  # noqa: S310
            raw = r.read()
            return r.status, json.loads(raw) if raw else None
    except urllib.error.HTTPError as exc:
        raw = exc.read()
        return exc.code, json.loads(raw) if raw else None


def test_profiles_storage_and_scores_over_http(server: str):
    assert call(server, "GET", "/api/health")[1]["ok"] is True
    status, profile = call(server, "POST", "/api/profiles", {"name": "Otter", "avatar": "otter"})
    assert (status, profile["name"]) == (200, "Otter")
    ns = f"/api/profiles/{profile['id']}/games/boing-box/storage/saves"
    assert call(server, "PUT", f"{ns}/slot-1", {"kind": "json", "json": '{"score":15}'})[0] == 204
    assert call(server, "GET", f"{ns}/slot-1")[1]["json"] == '{"score":15}'
    assert call(server, "GET", ns)[1] == {"keys": ["slot-1"]}
    assert (
        call(
            server,
            "POST",
            "/api/scores",
            {"profile_id": profile["id"], "game_slug": "boing-box", "mode": "little", "pack": "animals", "score": 15},
        )[0]
        == 200
    )
    assert call(server, "GET", "/api/games/boing-box/scores")[1][0]["profile_name"] == "Otter"
