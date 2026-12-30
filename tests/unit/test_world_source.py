"""Which revision of a made-up world is played, asked of a real HTTP server standing where strata-taxonomy is."""

from __future__ import annotations

import copy
import json
import threading
from pathlib import Path
from typing import Any

import pytest
from strata_python.http_server import ScriptedServer

from strata_game import settings
from strata_game.world_source import LOOK_AGAIN_S, SHIPPED, WorldSource
from strata_game.world_things import World, turned

SLUG = "market-town"


def _shipped() -> dict[str, Any]:
    return json.loads((SHIPPED / f"{SLUG}.json").read_text(encoding="utf-8"))


def _publish(server: ScriptedServer, document: dict[str, Any]) -> None:
    """One look: the list of worlds, then the revision it names."""
    summary = {"slug": SLUG, "id": document["id"], "name": document["name"], "things": len(document["things"])}
    server.route("GET", "/api/v1/game-worlds", [summary | {"revision": document["revision"]}])
    server.route("GET", f"/api/v1/game-worlds/{SLUG}/document", document)


@pytest.fixture
def taxonomy(http_server: ScriptedServer, monkeypatch: pytest.MonkeyPatch) -> ScriptedServer:
    monkeypatch.setenv("GAME_TAXONOMY_URL", http_server.url)
    return http_server


class Clock:
    now = 0.0

    def __call__(self) -> float:
        return self.now


def test_a_newer_revision_is_played_and_kept(taxonomy: ScriptedServer) -> None:
    newer = _shipped() | {"revision": 7, "name": "Market Town, later"}
    _publish(taxonomy, newer)
    clock = Clock()
    source = WorldSource(SLUG, lambda _: None, clock=clock)
    assert source.current().revision == 7
    asked = len(taxonomy.requests)
    assert source.current().name == "Market Town, later"
    assert len(taxonomy.requests) == asked  # not asked again within the minute
    taxonomy.routes.clear()
    taxonomy.route("GET", "/api/v1/game-worlds", "busy", status=503)
    assert WorldSource(SLUG, lambda _: None).current().revision == 7  # a new process has the kept copy
    clock.now += LOOK_AGAIN_S
    assert source.current().revision == 7


def test_without_strata_taxonomy_the_shipped_copy_is_played(taxonomy: ScriptedServer) -> None:
    taxonomy.route("GET", "/api/v1/game-worlds", "busy", status=503)
    assert WorldSource(SLUG, lambda _: None).current().revision == _shipped()["revision"]


def test_a_world_not_published_there_is_played_from_the_shipped_copy(taxonomy: ScriptedServer) -> None:
    taxonomy.route("GET", "/api/v1/game-worlds", [])
    assert WorldSource(SLUG, lambda _: None).current().revision == _shipped()["revision"]


def test_a_revision_that_cannot_be_built_is_refused_and_not_asked_for_again(taxonomy: ScriptedServer) -> None:
    bad = copy.deepcopy(_shipped()) | {"revision": 8}
    bad["things"] = bad["things"][:-1]
    _publish(taxonomy, bad)

    def check(world: World) -> None:
        if len(world.things) != len(_shipped()["things"]):
            raise ValueError("a thing is missing")

    clock = Clock()
    source = WorldSource(SLUG, check, clock=clock)
    shipped = _shipped()["revision"]
    assert source.current().revision == shipped
    clock.now += LOOK_AGAIN_S
    assert source.current().revision == shipped
    assert [r.path for r in taxonomy.requests if r.path.endswith("/document")] == [
        f"/api/v1/game-worlds/{SLUG}/document"
    ]


def test_a_kept_copy_that_is_broken_gives_way_to_the_shipped_one(taxonomy: ScriptedServer) -> None:
    kept = Path(settings.SETTINGS.home()) / "worlds" / f"{SLUG}.json"
    kept.parent.mkdir(parents=True)
    kept.write_text("{", encoding="utf-8")
    taxonomy.route("GET", "/api/v1/game-worlds", "busy", status=503)
    assert WorldSource(SLUG, lambda _: None).current().revision == _shipped()["revision"]


@pytest.mark.parametrize(
    "answer",
    ["<html>", {"detail": "moved"}, [{"slug": SLUG}], [{"slug": SLUG, "revision": "seven"}], [None]],
)
def test_an_answer_that_makes_no_sense_leaves_the_town_as_it_was(taxonomy: ScriptedServer, answer: object) -> None:
    taxonomy.route("GET", "/api/v1/game-worlds", answer)
    assert WorldSource(SLUG, lambda _: None).current().revision == _shipped()["revision"]


def test_a_document_that_makes_no_sense_is_asked_for_again(taxonomy: ScriptedServer) -> None:
    newer = _shipped() | {"revision": 7}
    taxonomy.route(
        "GET", "/api/v1/game-worlds", [{"slug": SLUG, "id": newer["id"], "name": "", "things": 1, "revision": 7}]
    )
    taxonomy.route("GET", f"/api/v1/game-worlds/{SLUG}/document", "<html>")
    clock = Clock()
    source = WorldSource(SLUG, lambda _: None, clock=clock)
    assert source.current().revision == _shipped()["revision"]
    taxonomy.routes.clear()
    _publish(taxonomy, newer)
    clock.now += LOOK_AGAIN_S
    assert source.current().revision == 7


def test_an_older_revision_does_not_replace_a_later_one(taxonomy: ScriptedServer) -> None:
    _publish(taxonomy, _shipped() | {"revision": 7})
    clock = Clock()
    source = WorldSource(SLUG, lambda _: None, clock=clock)
    assert source.current().revision == 7
    taxonomy.routes.clear()
    _publish(taxonomy, _shipped() | {"revision": 5})
    clock.now += LOOK_AGAIN_S
    assert source.current().revision == 7
    assert WorldSource(SLUG, lambda _: None).current().revision == 7


def test_a_copy_that_cannot_be_kept_is_played_and_kept_later(taxonomy: ScriptedServer) -> None:
    folder = Path(settings.SETTINGS.home()) / "worlds"
    folder.parent.mkdir(parents=True, exist_ok=True)
    folder.write_text("a file where the folder should be", encoding="utf-8")
    _publish(taxonomy, _shipped() | {"revision": 7})
    clock = Clock()
    source = WorldSource(SLUG, lambda _: None, clock=clock)
    assert source.current().revision == 7
    folder.unlink()
    clock.now += LOOK_AGAIN_S
    assert source.current().revision == 7
    assert json.loads((folder / f"{SLUG}.json").read_text(encoding="utf-8"))["revision"] == 7


def test_nobody_else_waits_while_one_looks(taxonomy: ScriptedServer) -> None:
    looking, done = threading.Event(), threading.Event()
    waits = False

    def check(_: World) -> None:
        if waits:
            looking.set()
            assert done.wait(10)

    taxonomy.route("GET", "/api/v1/game-worlds", [])
    clock = Clock()
    source = WorldSource(SLUG, check, clock=clock)
    source.current()
    waits = True
    taxonomy.routes.clear()
    _publish(taxonomy, _shipped() | {"revision": 7})
    clock.now += LOOK_AGAIN_S
    found: list[int] = []
    one = threading.Thread(target=lambda: found.append(source.current().revision))
    one.start()
    assert looking.wait(10)
    assert source.current().revision == _shipped()["revision"]
    done.set()
    one.join(10)
    assert found == [7]
    assert source.current().revision == 7


def test_places_are_told_in_the_frame_asked_for() -> None:
    world = World(_shipped())
    fork = next(t for t in world.things if t.id.endswith(":fork-7841"))
    cabinet = world.by_id["urn:strata:instance:cabinet-4201"]
    house = world.holder_of_kind(fork, "building")
    assert house is not None
    assert house.slug == "bldg_house_42"
    inside, outside = world.place(fork, house.id), world.place(fork)
    place = world.place(house)
    x, z = turned(inside.x, inside.z, place.yaw)
    assert (outside.x, outside.z) == pytest.approx((x + place.x, z + place.z), abs=1e-3)
    assert fork in list(world.within(cabinet.id))
    assert world.holder_of_kind(house, "drawer") is None
    with pytest.raises(ValueError, match="not placed in the frame"):
        world.place(house, cabinet.id)


def test_a_quarter_turn_takes_front_to_the_right() -> None:
    assert turned(0.0, 1.0, 90.0) == pytest.approx((1.0, 0.0))
