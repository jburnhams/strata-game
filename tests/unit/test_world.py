"""Unit tests for the immutable Market World slice API (`strata_game.world`)."""

from __future__ import annotations

import pytest
import turn_the_day_slice
from fastapi.testclient import TestClient

from strata_game import turn_the_day, world


def test_district_slice_structure_and_refs() -> None:
    district = world.get_district_slice()
    assert district.world_id == "market-town"
    assert district.world_revision == "v1"
    assert district.complexity == 3
    assert district.complexity_name == "detailed"
    assert district.seed == 0
    assert district.frame.up_axis == "Y"
    assert district.frame.handedness == "right"
    assert district.frame.meters_per_unit == 1.0

    town = district.town
    assert town.id == "market-town"
    assert (district.width_m, district.depth_m) == (112.0, 80.0)
    assert town.grid.world_to_tile(0.0, 0.0) == (14, 10)
    assert town.grid.tile_to_chunk(14, 10) == (1, 1)
    assert district.chunk_size_m == 32.0
    assert len(district.chunks) >= 4
    assert [d.id for d in district.districts] == ["market_square", "east_quarter", "riverside_park"]

    node_ids = {n.id for n in town.network.nodes}
    assert district.start_node_id in node_ids
    for link in town.network.links:
        assert link.start in node_ids
        assert link.end in node_ids
    path = town.network.find_path("n_h42", "n_cottage")
    assert path[0] == "n_h42"
    assert path[-1] == "n_cottage"
    assert "n_bridge_n" in path
    assert "n_bridge_s" in path

    building_ids = {b.id for b in town.buildings}
    assert {
        "clock_tower",
        "house_42",
        "house_43",
        "potion_shop",
        "bakery",
        "cottage_1",
        "market_stall",
        "theatre",
        "house_44",
        "house_45",
        "freight_depot",
        "boathouse",
        "bandstand",
    } <= building_ids
    game_links = {bid: meta.game_slug for bid, meta in district.buildings_meta.items() if meta.game_slug}
    assert game_links == {
        "clock_tower": "turn-the-day",
        "bakery": "cube-cakes",
        "potion_shop": "potion-shop",
        "post_office": "post-island",
        "theatre": "silly-theatre",
        "freight_depot": "freight-shift",
        "bandstand": "treasure-maze",
    }
    by_bldg = {b.id: b for b in town.buildings}
    assert by_bldg["house_42"].asset.part_materials == {"walls": "brick material", "roof": "slate"}
    assert by_bldg["house_44"].asset.part_materials == {"walls": "limestone", "roof": "terracotta"}
    assert by_bldg["house_45"].asset.part_colours == {"walls": "#d9b29a"}
    instance_ids = [district.buildings_meta[b.id].instance_id for b in town.buildings]
    assert len(instance_ids) == len(set(instance_ids))
    for b in town.buildings:
        meta = district.buildings_meta[b.id]
        assert meta.approach_node_id in node_ids
        assert b.asset.etch_name
        assert b.asset.generator_kind == "building"
        assert b.asset.params["complexity"] == 3
        assert meta.asset_hint.supports_lod is False
        assert town.place(b.id).target_id == b.id

    for fixture in town.fixtures:
        assert fixture.asset is not None
        assert fixture.asset.etch_name
        assert fixture.fixture_type in district.fixture_hints

    by_id = {p.id: p for p in town.fixtures}
    assert by_id["tree_nw"].asset is not None
    assert (by_id["tree_nw"].asset.etch_name, by_id["tree_nw"].asset.variant) == ("deciduous tree", "oak")
    assert by_id["tree_se"].asset is not None
    assert (by_id["tree_se"].asset.etch_name, by_id["tree_se"].asset.variant) == ("evergreen tree", "spruce")
    assert by_id["bush_sq_w"].asset is not None
    assert (by_id["bush_sq_w"].asset.etch_name, by_id["bush_sq_w"].asset.variant) == ("bush", "flowering")
    assert by_id["bench_sq_w"].asset is not None
    assert (by_id["bench_sq_w"].asset.etch_name, by_id["bench_sq_w"].asset.variant) == ("bench", "detailed")
    for ptype in ("tree", "bush", "bench", "fountain", "postbox"):
        assert district.fixture_hints[ptype].supports_lod is True
    for ptype in ("lamp", "bollard", "hedgerow"):
        assert district.fixture_hints[ptype].supports_lod is False

    river = next(p for p in town.grid.patches if p.name == "river")
    assert "unwalkable" in river.tags
    for p in town.grid.patches:
        if p.surface == "grass":
            assert not (abs(10.0 - p.x) <= p.width_m * 0.5 and abs(18.5 - p.z) <= p.depth_m * 0.5 and p.y > river.y)

    # Deep-copy isolation: mutating a returned slice never alters the master constant.
    district.name = "Changed"
    assert world.get_district_slice().name == "Market Town"


def test_complexity_tiers_and_seed_determinism() -> None:
    counts = [len(world.get_district_slice(complexity=tier).town.fixtures) for tier in (1, 2, 3, 4, 5)]
    assert counts == [8, 20, 29, 35, 39]
    assert world.get_district_slice(complexity="simple").complexity == 1
    assert world.get_district_slice(complexity="showcase").complexity == 5
    assert world.get_district_slice(complexity=3).town.fixtures[0].asset is not None

    s0_a = world.get_district_slice(complexity=5, seed=0)
    s0_b = world.get_district_slice(complexity=5, seed=0)
    s42 = world.get_district_slice(complexity=5, seed=42)
    assert s0_a.town.to_json() == s0_b.town.to_json()
    edge_a = next(p for p in s0_a.town.fixtures if p.id == "tree_edge_w")
    edge_42 = next(p for p in s42.town.fixtures if p.id == "tree_edge_w")
    assert (edge_a.x, edge_a.z) != (edge_42.x, edge_42.z)

    with pytest.raises(ValueError, match=r"Unknown complexity|between 1 and 5"):
        world.get_district_slice(complexity="mythic")


def test_house_42_six_forks_inside_drawer_volume() -> None:
    interior = world.get_building_interior("house_42")
    assert interior.contents_known is True
    assert interior.frame.up_axis == "Y"
    assert interior.frame.handedness == "right"

    cabinet = next(f for f in interior.fixtures if f.id == "cabinet_4201")
    assert cabinet.drawer_instance_id == "urn:strata:instance:drawer-4201"
    assert cabinet.asset is None
    assert cabinet.joint is not None
    assert cabinet.joint.kind == "prismatic"
    assert cabinet.joint.upper_limit == pytest.approx(0.35)
    assert cabinet.usable_volume is not None

    table = next(f for f in interior.fixtures if f.id == "table_4201")
    assert table.asset is not None
    assert table.asset.etch_name == "table"

    forks = [item for item in interior.items if item.parent_instance_id == cabinet.drawer_instance_id]
    assert len(forks) == 6
    assert len({f.instance_id for f in forks}) == 6
    cx, cy, cz = cabinet.usable_volume.center
    sx, sy, sz = cabinet.usable_volume.size
    for fork in forks:
        assert fork.relation == "inside"
        assert fork.asset is None
        x, y, z = fork.local_pos
        assert abs(x - cx) <= sx * 0.5
        assert abs(y - cy) <= sy * 0.5
        assert abs(z - cz) <= sz * 0.5

    mug = next(item for item in interior.items if item.shape == "mug")
    assert mug.asset is not None
    assert mug.asset.etch_name == "cup"
    assert mug.asset_hint.supports_lod is True


def test_house_43_empty_vs_cottage_unknown() -> None:
    house_43 = world.get_building_interior("house_43")
    assert house_43.contents_known is True
    assert house_43.items == []
    cab = next(f for f in house_43.fixtures if f.id == "cabinet_4301")
    assert cab.joint is not None
    assert cab.joint.upper_limit == pytest.approx(0.28)

    cottage = world.get_building_interior("cottage_1")
    assert cottage.contents_known is False
    assert cottage.fixtures == []
    assert cottage.items == []

    potion = world.get_building_interior("potion_shop")
    assert potion.game_slug == "potion-shop"
    assert potion.floorplan is not None
    assert len(potion.items) == 29
    assert all(i.asset is not None and i.asset.etch_name == "potion shop" for i in potion.items)
    potion_counter = next(f for f in potion.fixtures if f.id == "potion_counter")
    assert potion_counter.asset is not None
    assert potion_counter.asset.variant == "counter"
    potion_shelves = next(f for f in potion.fixtures if f.id == "potion_shelves")
    assert potion_shelves.asset is None
    assert potion_shelves.tiers == [1.3, 2.02, 2.74]
    assert any(i.asset_hint.colour and i.asset_hint.material for i in potion.items)
    props = [i for i in potion.items if i.instance_id.endswith((":jar-9006", ":ladle-9007"))]
    assert len(props) == 2
    assert all(p.asset_hint.colour == "" for p in props)
    assert any(i.parent_instance_id is None for i in potion.items)

    bakery = world.get_building_interior("bakery")
    assert bakery.game_slug == "cube-cakes"
    assert bakery.floorplan is not None
    assert len(bakery.openings) >= 1
    assert len(bakery.doorways) >= 1
    assert len(bakery.items) == 8
    assert all(i.asset_hint.colour == "" for i in bakery.items)
    assert [i.asset and i.asset.etch_name for i in bakery.items] == [
        "bread",
        "baguette bread",
        "bread",
        "shortcake",
        "walnut cake",
        "cube cakes",
        "cube cakes",
        "cube cakes",
    ]
    counter = next(f for f in bakery.fixtures if f.id == "bakery_counter")
    assert counter.asset is not None
    assert (counter.asset_hint.model_scale, counter.asset_hint.yaw_deg) == (0.82, 180.0)
    shelf = next(f for f in bakery.fixtures if f.id == "bakery_shelf")
    assert shelf.asset is not None
    assert (shelf.asset.etch_name, shelf.asset.variant) == ("cube cakes", "bread-shelf")
    assert shelf.tiers == [0.6, 1.14, 1.62]
    assert next(f for f in bakery.fixtures if f.id == "brick_oven").asset is not None

    theatre = world.get_building_interior("theatre")
    assert theatre.game_slug == "silly-theatre"
    assert theatre.floorplan is not None
    assert len(theatre.rooms) == 2
    assert any(w.is_lintel for w in theatre.walls)
    assert any(w.is_sill for w in theatre.walls)


def test_chunk_slicing_and_http_routes(client: TestClient) -> None:
    assert world.parse_chunk_coords("0,0; 1,-1") == [(0, 0), (1, -1)]
    for bad in ("", "0", "0,x", "1,2,3"):
        with pytest.raises(ValueError, match="chunk"):
            world.parse_chunk_coords(bad)

    res = client.get("/api/world/town")
    assert res.status_code == 200
    data = res.json()
    assert data["world_id"] == "market-town"
    assert data["complexity"] == 3
    assert len(data["town"]["buildings"]) == 16
    assert len(data["town"]["fixtures"]) == 29

    res_simple = client.get("/api/world/town?complexity=simple&seed=7")
    assert res_simple.status_code == 200
    assert res_simple.json()["complexity"] == 1
    assert res_simple.json()["seed"] == 7
    assert len(res_simple.json()["town"]["fixtures"]) == 8

    res_chunks = client.get("/api/world/town?chunks=1,-1")
    assert res_chunks.status_code == 200
    chunk_bldgs = {b["id"] for b in res_chunks.json()["town"]["buildings"]}
    assert {"theatre", "house_44", "house_45"} <= chunk_bldgs
    assert "house_42" not in chunk_bldgs

    res_chunk_ep = client.get("/api/world/chunks/1/-1")
    assert res_chunk_ep.status_code == 200
    assert {b["id"] for b in res_chunk_ep.json()["town"]["buildings"]} == chunk_bldgs

    assert client.get("/api/world/town?chunks=bad").status_code == 400
    res_bad = client.get("/api/world/town?complexity=99")
    assert res_bad.status_code == 400
    assert client.get(f"/api/world/town?seed={2**31 - 1}").status_code == 200
    for seed in ("-1", str(2**31)):
        assert client.get(f"/api/world/town?seed={seed}").status_code == 422

    res_h42 = client.get("/api/world/buildings/house_42/interior")
    assert res_h42.status_code == 200
    h42 = res_h42.json()
    assert h42["building_id"] == "house_42"
    assert h42["floorplan"]["id"] == "house_42"
    assert len([i for i in h42["items"] if i["shape"] == "fork"]) == 6

    res_theatre = client.get("/api/world/buildings/theatre/interior")
    assert res_theatre.status_code == 200
    assert res_theatre.json()["game_slug"] == "silly-theatre"

    res_missing = client.get("/api/world/buildings/no_such_place/interior")
    assert res_missing.status_code == 404

    res_exterior_only = client.get("/api/world/buildings/clock_tower/interior")
    assert res_exterior_only.status_code == 400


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
