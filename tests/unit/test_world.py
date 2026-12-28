"""Unit tests for the immutable Market World slice API (`strata_game.world`)."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from strata_game import world


def test_district_slice_structure_and_refs() -> None:
    district = world.get_district_slice()
    assert district.world_id == "market-town"
    assert district.world_revision == "v1"
    assert district.frame.up_axis == "Y"
    assert district.frame.handedness == "right"
    assert district.frame.meters_per_unit == 1.0

    node_ids = {n.id for n in district.network_nodes}
    assert district.start_node_id in node_ids
    for edge in district.network_edges:
        assert edge.start in node_ids
        assert edge.end in node_ids

    building_ids = {b.id for b in district.buildings}
    assert {"clock_tower", "house_42", "house_43", "potion_shop", "bakery", "cottage_1"} <= building_ids
    instance_ids = [b.instance_id for b in district.buildings]
    assert len(instance_ids) == len(set(instance_ids))
    for b in district.buildings:
        assert b.door.approach_node_id in node_ids

    river = next(p for p in district.terrain if p.id == "river")
    for p in district.terrain:
        if p.surface == "grass":
            assert not (abs(10.0 - p.x) <= p.width_m * 0.5 and abs(18.5 - p.z) <= p.depth_m * 0.5 and p.y > river.y)

    # Deep-copy isolation: mutating a returned slice never alters the master constant.
    district.name = "Changed"
    assert world.get_district_slice().name == "Market Town"


def test_house_42_six_forks_inside_drawer_volume() -> None:
    interior = world.get_building_interior("house_42")
    assert interior.contents_known is True
    assert interior.frame.up_axis == "Y"
    assert interior.frame.handedness == "right"

    cabinet = next(f for f in interior.furniture if f.id == "cabinet_4201")
    assert cabinet.drawer_instance_id == "urn:strata:instance:drawer-4201"
    assert cabinet.joint is not None
    assert cabinet.joint.kind == "prismatic"
    assert cabinet.joint.upper_limit == pytest.approx(0.35)
    assert cabinet.usable_volume is not None

    forks = [item for item in interior.items if item.parent_instance_id == cabinet.drawer_instance_id]
    assert len(forks) == 6
    assert len({f.instance_id for f in forks}) == 6
    cx, cy, cz = cabinet.usable_volume.center
    sx, sy, sz = cabinet.usable_volume.size
    for fork in forks:
        assert fork.relation == "inside"
        x, y, z = fork.local_pos
        assert abs(x - cx) <= sx * 0.5
        assert abs(y - cy) <= sy * 0.5
        assert abs(z - cz) <= sz * 0.5


def test_house_43_empty_vs_cottage_unknown() -> None:
    house_43 = world.get_building_interior("house_43")
    assert house_43.contents_known is True
    assert house_43.items == []
    cab = next(f for f in house_43.furniture if f.id == "cabinet_4301")
    assert cab.joint is not None
    assert cab.joint.upper_limit == pytest.approx(0.28)

    cottage = world.get_building_interior("cottage_1")
    assert cottage.contents_known is False
    assert cottage.furniture == []
    assert cottage.items == []

    potion = world.get_building_interior("potion_shop")
    assert potion.game_slug == "potion-shop"
    assert len(potion.items) == 3

    bakery = world.get_building_interior("bakery")
    assert len(bakery.items) == 2


def test_world_http_routes(client: TestClient) -> None:
    res = client.get("/api/world/town")
    assert res.status_code == 200
    town = res.json()
    assert town["world_id"] == "market-town"
    assert len(town["buildings"]) == 9

    res_h42 = client.get("/api/world/buildings/house_42/interior")
    assert res_h42.status_code == 200
    h42 = res_h42.json()
    assert h42["building_id"] == "house_42"
    assert len([i for i in h42["items"] if i["shape"] == "fork"]) == 6

    res_missing = client.get("/api/world/buildings/no_such_place/interior")
    assert res_missing.status_code == 404

    res_exterior_only = client.get("/api/world/buildings/clock_tower/interior")
    assert res_exterior_only.status_code == 400
