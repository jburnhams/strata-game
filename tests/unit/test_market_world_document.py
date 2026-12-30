"""The document handed to strata-taxonomy says what `world.py` says. Its form is checked there, on import."""

from market_world_document import THING, WORLD, document

from strata_game import world


def test_everything_in_the_town_is_in_the_document_once() -> None:
    things = document()["things"]
    by_id = {t["id"]: t for t in things}
    assert len(by_id) == len(things)
    full = world.build_district_slice(complexity=5, seed=0)
    assert sum("street-furniture" in t["type"] or t.get("detail") is not None for t in things) == len(
        full.town.fixtures
    )
    for building in full.town.buildings:
        meta = full.buildings_meta[building.id]
        assert by_id[meta.instance_id]["name"] == building.label
        if meta.enterable:
            inside = world.get_building_interior(building.id)
            ids = {f.instance_id for f in inside.fixtures} | {i.instance_id for i in inside.items}
            assert ids <= by_id.keys()


def test_a_fork_leads_out_to_the_world() -> None:
    by_id = {t["id"]: t for t in document()["things"]}
    at, steps = f"{THING}fork-7841", 0
    while at != WORLD:
        at = next(by_id[at][k] for k in ("inside", "on", "partOf") if k in by_id[at])
        steps += 1
    assert steps == 8


def test_a_pose_is_of_the_middle_of_the_base() -> None:
    by_id = {t["id"]: t for t in document()["things"]}
    cabinet = by_id[f"{THING}cabinet-4201"]
    assert "y" not in cabinet["pose"]  # it stands on the floor
    assert 0 < by_id[f"{THING}fork-7841"]["pose"]["y"] < cabinet["size"]["height"]
