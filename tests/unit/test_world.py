"""Unit tests for the immutable Market World slice API (`strata_game.world`)."""

from __future__ import annotations

import turn_the_day_slice
from fastapi.testclient import TestClient

from strata_game import turn_the_day, world


def test_turn_the_day_slice_and_http_route(client: TestClient) -> None:
    slice_doc = world.get_turn_the_day_slice()
    assert slice_doc.world_id == "market-town"
    assert slice_doc.world_revision == "v1"
    assert slice_doc.game_slug == "turn-the-day"
    assert slice_doc.frame.up_axis == "Y"
    assert slice_doc.frame.handedness == "right"
    assert slice_doc.frame.meters_per_unit == 1.0
    assert len(slice_doc.town.buildings) == 12
    assert len(slice_doc.town.places) == 15
    lamps = [p for p in slice_doc.town.fixtures if p.fixture_type == "lamp"]
    scene_fixtures = [p for p in slice_doc.town.fixtures if p.fixture_type != "lamp"]
    assert len(lamps) == 4
    assert len(scene_fixtures) == 9
    assert set(slice_doc.fixture_meta) == {p.id for p in scene_fixtures}
    assert set(slice_doc.building_styles) == {b.id for b in slice_doc.town.buildings}

    # Deep-copy isolation: mutating a returned slice never alters the cached copy.
    slice_doc.town.name = "Changed"
    assert world.get_turn_the_day_slice().town.name == "Clock Tower Square"

    fresh = world.get_turn_the_day_slice()
    for job in turn_the_day.JOBS:
        matches = fresh.town.places_for_job(job)
        assert len(matches) == 1, f"Job {job!r} matched {matches!r}"
        assert matches[0].approach_node_id is not None
        path = fresh.town.network.find_path("sq_center", matches[0].approach_node_id)
        assert len(path) >= 1

    res = client.get("/api/world/slices/turn-the-day")
    assert res.status_code == 200
    assert res.json() == fresh.model_dump(mode="json")

    assert turn_the_day_slice.FILE.read_text(encoding="utf-8") == turn_the_day_slice.text(), (
        "Run `uv run python tests/utils/turn_the_day_slice.py`."
    )
