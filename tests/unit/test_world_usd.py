"""Market World as OpenUSD, written for real and read back with pxr."""

from __future__ import annotations

import copy
import json
import math
from pathlib import Path
from typing import Any

import pytest
from pxr import Usd, UsdGeom, UsdPhysics, UsdValidation

from strata_game import cli, world_usd
from strata_game.world_source import SHIPPED
from strata_game.world_things import World

# pyright: reportMissingTypeStubs=false

TOWN = SHIPPED / "market-town.json"
HOUSE = "/World/bldg_house_42"
THING = "urn:strata:instance:"


def _document() -> dict[str, Any]:
    return json.loads(TOWN.read_text(encoding="utf-8"))


def _changed(id: str, **facts: Any) -> World:
    doc = copy.deepcopy(_document())
    next(t for t in doc["things"] if t["id"] == THING + id).update(facts)
    return World(doc)


@pytest.fixture(scope="module")
def town(tmp_path_factory: pytest.TempPathFactory) -> world_usd.UsdReport:
    return world_usd.write(World(_document()), tmp_path_factory.mktemp("usd"))


def test_everything_is_there_and_where_it_was_published(town: world_usd.UsdReport) -> None:
    assert town.problems == []
    assert (town.things, town.joints, len(town.files)) == (291, 2, 8)
    stage = Usd.Stage.Open(town.root)
    checks = UsdValidation.ValidationRegistry().GetOrLoadAllValidators()
    assert len(checks) > 10
    assert [e.GetMessage() for e in UsdValidation.ValidationContext(checks).Validate(stage)] == []


def test_insides_are_loaded_only_when_asked_for(town: world_usd.UsdReport) -> None:
    stage = Usd.Stage.Open(town.root, Usd.Stage.LoadNone)
    assert not stage.GetPrimAtPath(f"{HOUSE}/Inside/fork_7841")
    stage.Load(HOUSE)
    assert stage.GetPrimAtPath(f"{HOUSE}/Inside/fork_7841")
    assert not stage.GetPrimAtPath("/World/bldg_bakery/Inside/shelf_bakery_1")


def test_going_in_takes_the_outside_away(town: world_usd.UsdReport) -> None:
    stage = Usd.Stage.Open(town.root)
    house = stage.GetPrimAtPath(HOUSE)
    assert house.GetVariantSets().GetVariantSelection("view") == "outside"
    assert stage.GetPrimAtPath(f"{HOUSE}/Outside/body")
    table = UsdGeom.Imageable(stage.GetPrimAtPath(f"{HOUSE}/Inside/table_4201"))
    assert table.ComputeVisibility() == "invisible"
    house.GetVariantSets().SetSelection("view", "inside")
    assert not stage.GetPrimAtPath(f"{HOUSE}/Outside/body")
    assert table.ComputeVisibility() == "inherited"


def test_a_drawer_slides_with_room_for_its_forks(town: world_usd.UsdReport) -> None:
    stage = Usd.Stage.Open(town.root)
    inside = f"{HOUSE}/Inside"
    joint = UsdPhysics.PrismaticJoint(stage.GetPrimAtPath(f"{inside}/drawer_4201_joint"))
    assert joint.GetAxisAttr().Get() == "Z"
    assert joint.GetUpperLimitAttr().Get() == pytest.approx(0.35)
    assert joint.GetPrim().GetAttribute("strata:openness").Get() == pytest.approx(0.4)
    assert [str(p) for p in joint.GetBody0Rel().GetTargets()] == [f"{inside}/cabinet_4201"]
    fork = stage.GetPrimAtPath(f"{inside}/fork_7841")
    assert fork.HasAPI(UsdPhysics.RigidBodyAPI)
    assert [str(p) for p in fork.GetRelationship("strata:inside").GetTargets()] == [f"{inside}/drawer_4201"]
    # No board of the drawer or of its cabinet is where the fork is.
    boxes = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_])
    here = boxes.ComputeWorldBound(fork).ComputeAlignedRange()
    middle = here.GetMidpoint()
    for name in ("drawer_4201", "cabinet_4201"):
        for board in stage.GetPrimAtPath(f"{inside}/{name}").GetChildren():
            assert not boxes.ComputeWorldBound(board).ComputeAlignedRange().Contains(middle), board.GetPath()


def test_a_shelf_has_a_board_under_each_loaf(town: world_usd.UsdReport) -> None:
    stage = Usd.Stage.Open(town.root)
    boxes = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_])
    shelf = stage.GetPrimAtPath("/World/bldg_bakery/Inside/shelf_bakery_1")
    tops = [boxes.ComputeWorldBound(shelf.GetChild(f"shelf_{i}")).ComputeAlignedRange().GetMax()[1] for i in range(3)]
    assert tops == pytest.approx([0.6, 1.14, 1.62])


def test_a_doorway_is_a_hole_in_its_wall(town: world_usd.UsdReport) -> None:
    stage = Usd.Stage.Open(town.root)
    boxes = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.default_])
    world = World(_document())
    holes = [
        t
        for b in world.of_kind("building")
        if b.enterable
        for t in world.within(b.id)
        if t.kind in ("doorway", "opening") and t.size
    ]
    assert len(holes) > 30
    walls = [
        p
        for p in stage.Traverse()
        if p.GetAttribute("strata:types").IsDefined() and "wall" in p.GetAttribute("strata:types").Get()
    ]
    pieces = [boxes.ComputeWorldBound(c).ComputeAlignedRange() for w in walls for c in w.GetChildren()]
    for hole in holes:
        at = world.place(hole)
        middle = (at.x, at.y + hole.box().height / 2, at.z)
        assert not any(p.Contains(middle) for p in pieces), hole.id


@pytest.mark.parametrize(
    ("world", "problem"),
    [
        (_changed("fork-7841", size={"width": 0.03, "height": 0.3, "depth": 0.18}), "fork-7841 sticks out of"),
        (
            _changed("drawer-4201", joint={"kind": "slide", "axis": {"x": 1, "z": 1}, "lower": 0, "upper": 1}),
            "only a whole",
        ),
        (_changed("fork-7841", inside=THING + "nowhere"), "which is not in the world"),
        (_changed("table-4201", size={"width": 1, "depth": 1}), "has no height"),
    ],
)
def test_what_cannot_be_right_is_said(world: World, problem: str, tmp_path: Path) -> None:
    try:
        said = world_usd.write(world, tmp_path).problems
    except ValueError as e:
        said = [str(e)]
    assert len(said) == 1
    assert problem in said[0]


def test_a_door_turns_on_a_hinge(tmp_path: Path) -> None:
    hinge = {"kind": "hinge", "axis": {"y": 1}, "lower": 0, "upper": 90}
    made = world_usd.write(_changed("drawer-4201", joint=hinge), tmp_path)
    stage = Usd.Stage.Open(made.root)  # Kept: a prim dies with its stage.
    joint = UsdPhysics.RevoluteJoint(stage.GetPrimAtPath(f"{HOUSE}/Inside/drawer_4201_joint"))
    assert (joint.GetAxisAttr().Get(), joint.GetUpperLimitAttr().Get()) == ("Y", 90)


def test_the_files_are_read_and_not_trusted(town: world_usd.UsdReport) -> None:
    moved = world_usd.problems(
        _changed("fork-7841", pose={"of": THING + "cabinet-4201", "x": 0.2, "y": 0.64}), Path(town.root)
    )
    assert len(moved) == 1
    assert "fork-7841 is" in moved[0]
    doc = _document()
    doc["things"].append({"id": f"{THING}extra", "type": "item", "inside": f"{THING}market-town"})
    assert world_usd.problems(World(doc), Path(town.root)) == [f"{THING}extra is not in the files"]


def test_colours_are_linear() -> None:
    assert world_usd._linear("#ffffff") == (1, 1, 1)
    assert math.isclose(world_usd._linear("#808080")[0], 0.2159, abs_tol=1e-3)


def test_world_usd_command(tmp_path: Path, capsys: pytest.CaptureFixture[str]) -> None:
    assert cli.main(["world-usd", str(tmp_path), "--document", str(TOWN)]) == 0
    assert "revision 3, 291 things in 8 files, 47 that move, 2 joints" in capsys.readouterr().out
    bad = _document()
    next(t for t in bad["things"] if t["id"] == f"{THING}table-4201")["size"].pop("height")
    (tmp_path / "bad.json").write_text(json.dumps(bad), encoding="utf-8")
    assert cli.main(["world-usd", str(tmp_path / "bad"), "--document", str(tmp_path / "bad.json")]) == 1
