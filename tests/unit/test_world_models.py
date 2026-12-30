"""strata-etch's models in the OpenUSD world, asked for over real HTTP and read back with pxr."""

from __future__ import annotations

import io
import json
import urllib.parse
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from PIL import Image
from pxr import Usd, UsdGeom, UsdShade, UsdValidation
from strata_python.http_server import ScriptedServer
from strata_python.model3d import gltf

from strata_game import cli, world_usd
from strata_game.world_models import Models, address, measured_address, painted
from strata_game.world_source import SHIPPED
from strata_game.world_things import World, turned

# pyright: reportMissingTypeStubs=false

TOWN = SHIPPED / "market-town.json"
THING = "urn:strata:instance:"
BENCH = "/World/bench_sq_e"


def _glb(width: float, height: float, depth: float, *, picture: bool = False) -> bytes:
    """Two triangles that reach every side of a box standing on the origin."""
    w, d = width / 2, depth / 2
    points = [(-w, 0, -d), (w, 0, -d), (w, height, d), (-w, 0, -d), (w, height, d), (-w, height, d)]
    binary = np.array(points, np.float32).tobytes()
    ends = {"min": [-w, 0, -d], "max": [w, height, d]}
    doc: dict[str, Any] = {
        "asset": {"version": "2.0"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0}],
        "meshes": [{"primitives": [{"attributes": {"POSITION": 0}, "material": 0}]}],
        "materials": [{"name": "wood", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1]}}],
        "accessors": [{"bufferView": 0, "componentType": 5126, "count": 6, "type": "VEC3", **ends}],
        "bufferViews": [{"buffer": 0, "byteOffset": 0, "byteLength": len(binary)}],
    }
    if picture:
        noise = np.random.default_rng(7).integers(0, 256, (32, 32), np.uint8)
        kept = io.BytesIO()
        Image.fromarray(np.stack([noise, noise // 4, noise * 0], axis=-1).astype(np.uint8), "RGB").save(kept, "PNG")
        doc["bufferViews"].append({"buffer": 0, "byteOffset": len(binary), "byteLength": len(kept.getvalue())})
        doc["images"] = [{"bufferView": 1, "mimeType": "image/png"}]
        doc["textures"] = [{"source": 0}]
        doc["materials"][0]["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
        binary += kept.getvalue()
    doc["buffers"] = [{"byteLength": len(binary)}]
    return gltf.join_glb(doc, binary)


@pytest.fixture
def world() -> World:
    return World(json.loads(TOWN.read_text(encoding="utf-8")))


def _stock(http_server: ScriptedServer, world: World, to_size: dict[str, bytes]) -> ScriptedServer:
    """An Etch with a bench, a tree, a house and a table, and nothing else the town names but the buildings `to_size`."""
    has = {
        "bench": _glb(1.8, 0.85, 0.6, picture=True),
        "deciduous tree": _glb(2, 5 / 1.22, 2),
        "townhouse": _glb(6.4 / 0.78, 12, 7.6 / 0.78),
        "table": _glb(4, 1, 1),
    }
    for path in {urllib.parse.urlsplit(a).path for t in world.things if (a := address(t))}:
        name = urllib.parse.unquote(path.split("/")[4])
        # The answer to a name does not depend on the query here, so every colour of it is the same shape.
        http_server.route("GET", path, has.get(name, b""), status=200 if name in has else 404)
    for path in {urllib.parse.urlsplit(a).path for t in world.things if (a := measured_address(t))}:
        name = urllib.parse.unquote(path.split("/")[4])
        # A shape that is fixed is refused; anything else an older Etch, or one nobody has approved it in, does not have.
        refused = 400 if name in ("clock tower", "bandstand", "market stall") else 404
        http_server.route("GET", path, to_size.get(name, b""), status=200 if name in to_size else refused)
    return http_server


@pytest.fixture
def etch(http_server: ScriptedServer, world: World) -> ScriptedServer:
    return _stock(http_server, world, {})


def test_a_thing_is_drawn_as_its_model_and_bumped_into_as_its_boxes(
    etch: ScriptedServer, world: World, tmp_path: Path, capfd: pytest.CaptureFixture[str]
) -> None:
    made = world_usd.write(world, tmp_path, Models(tmp_path, etch.url))
    assert made.problems == []
    assert "Could not open asset" not in capfd.readouterr().err
    # Five benches, seven trees, the house and its table. Each model is fetched once.
    assert made.models == 14
    assert len([r for r in etch.requests if "/bench/" in r.path]) == 1
    assert made.averaged == ["bench-detailed"]
    assert "/api/v1/models/fountain/model.glb" in made.missing
    stage = Usd.Stage.Open(made.root)
    bench = stage.GetPrimAtPath(BENCH)
    assert UsdGeom.Imageable(bench.GetChild("body")).ComputePurpose() == "proxy"
    seen = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.render])
    size = seen.ComputeWorldBound(bench).ComputeAlignedRange().GetSize()
    assert tuple(size) == pytest.approx((0.6, 0.85, 1.8), abs=1e-4)  # it faces along X
    # A tree is made 5 m high and drawn at its own height.
    tree = seen.ComputeWorldBound(stage.GetPrimAtPath("/World/tree_nw")).ComputeAlignedRange().GetSize()
    assert tree[1] == pytest.approx(5.5, abs=1e-3)
    # What Etch does not have is still its plain boxes.
    fountain = next(t for t in world.things if t.model.asset and t.model.asset.etch_name == "fountain")
    boxes = stage.GetPrimAtPath(f"/World/{fountain.slug}")
    assert not boxes.GetChild("Model")
    assert UsdGeom.Imageable(boxes.GetChild("body")).ComputePurpose() == "default"
    checks = UsdValidation.ValidationRegistry().GetOrLoadAllValidators()
    assert [e.GetMessage() for e in UsdValidation.ValidationContext(checks).Validate(stage)] == []


def test_going_in_takes_the_model_of_the_outside_away(etch: ScriptedServer, world: World, tmp_path: Path) -> None:
    stage = Usd.Stage.Open(world_usd.write(world, tmp_path, Models(tmp_path, etch.url)).root)
    house = stage.GetPrimAtPath("/World/bldg_house_42")
    assert stage.GetPrimAtPath("/World/bldg_house_42/Outside/Model/Geometry")
    house.GetVariantSets().SetSelection("view", "inside")
    assert not stage.GetPrimAtPath("/World/bldg_house_42/Outside/Model")
    assert stage.GetPrimAtPath("/World/bldg_house_42/Inside/table_4201/Model/Geometry")


def test_a_model_that_is_not_the_size_published_is_named(etch: ScriptedServer, world: World, tmp_path: Path) -> None:
    said = world_usd.write(world, tmp_path, Models(tmp_path, etch.url)).misfits
    assert f"{THING}table-4201 is 1.40 by 0.76 by 0.90 m and its model 3.00 by 0.75 by 0.75 m" in said
    # One turned part of the way takes up more room.
    doc = json.loads(TOWN.read_text(encoding="utf-8"))
    bench = next(t for t in doc["things"] if t["id"] == f"{THING}bench-sq-e")
    bench["model"]["hint"]["yaw_deg"] = 45
    turned = world_usd.write(World(doc), tmp_path / "turned", Models(tmp_path / "turned", etch.url)).misfits
    assert f"{THING}bench-sq-e is 1.80 by 0.85 by 0.60 m and its model 1.70 by 0.85 by 1.70 m" in turned
    # The house's model is taller than its walls, as a roof is, and as wide and deep as published.
    assert not any("bench" in m or "bldg-house-42" in m for m in said)


def test_a_building_is_drawn_at_its_published_size_when_etch_can_make_it(
    http_server: ScriptedServer, world: World, tmp_path: Path
) -> None:
    house = next(t for t in world.things if t.slug == "bldg_house_42")
    path, _, query = (measured_address(house, in_a_row=True) or "").partition("?")
    assert path == "/api/v1/buildings/townhouse/model.glb"
    asked = dict(urllib.parse.parse_qsl(query))
    assert (asked["width"], asked["depth"], asked["height"]) == ("6.4", "7.6", "7.2")
    assert asked["material.roof"] == "slate"
    # Its eaves reach past its walls, which is not a wrong size.
    etch = _stock(http_server, world, {"townhouse": _glb(7.1, 11, 8.9)})
    made = world_usd.write(world, tmp_path, Models(tmp_path, etch.url))
    sent = [
        {k: v[0] for k, v in r.query.items()}
        for r in etch.requests
        if r.path.startswith("/api/v1/buildings/townhouse/")
    ]
    assert sent == [asked]
    stage = Usd.Stage.Open(made.root)
    seen = UsdGeom.BBoxCache(Usd.TimeCode.Default(), [UsdGeom.Tokens.render])
    outside = stage.GetPrimAtPath("/World/bldg_house_42/Outside/Model")
    size = seen.ComputeUntransformedBound(outside).ComputeAlignedRange().GetSize()
    assert tuple(size) == pytest.approx((7.1, 11, 8.9), abs=1e-4)
    assert (
        UsdGeom.Xformable(outside).GetLocalTransformation().ExtractRotationMatrix().GetDeterminant() == 1
    )  # not scaled
    assert not any("bldg-house-42" in m for m in made.misfits)
    assert not any("/buildings/" in m for m in made.missing)
    assert asked.pop("joined") == "true"  # number 43 is against it
    assert "joined" not in (measured_address(house) or "")
    # Turned a quarter round, its width is along the building's depth; turned less, no size would fit.
    for yaw, width in ((90, "7.6"), (-180, "6.4"), (45, None)):
        hint = house.model.hint.model_copy(update={"yaw_deg": yaw})
        turned = house.model_copy(update={"model": house.model.model_copy(update={"hint": hint})})
        path = measured_address(turned)
        assert (path and dict(urllib.parse.parse_qsl(path.partition("?")[2]))["width"]) == width
    assert measured_address(next(t for t in world.things if t.slug == "bench_sq_e")) is None


def test_only_buildings_side_by_side_are_in_a_row(world: World) -> None:
    rows = {t.slug for t in world.of_kind("building") if world.in_a_row(t)}
    assert rows == {"bldg_house_42", "bldg_house_43", "bldg_house_44", "bldg_house_45"}


def test_a_row_is_a_row_whichever_way_it_faces() -> None:
    def row(yaw: float, second: float) -> list[bool]:
        x, z = turned(5, 0, yaw)
        poses = [{"yaw": yaw}, {"x": x, "z": z, "yaw": (yaw + second) % 360}, None]
        size = {"width": 5, "depth": 5, "height": 6}
        things = [{"id": f"b{i}", "type": ["building"], "pose": p, "size": size} for i, p in enumerate(poses)]
        world = World({"id": "w", "name": "W", "size": size, "things": things})
        return [world.in_a_row(t) for t in world.things]

    assert row(0, 180) == row(179.9, 180) == row(30, 90) == [True, True, False]  # the last is in no known place
    assert row(0, 45) == [False, False, False]


def test_what_is_asked_for_is_what_the_web_app_asks_for(world: World) -> None:
    asked = {t.slug: address(t) for t in world.things}
    assert asked["cabinet_4201"] is None
    assert (
        asked["bldg_house_42"] == "/api/v1/models/townhouse/model.glb?material.roof=slate&material.walls=brick+material"
    )
    bottle = next(t for t in world.things if t.model.hint.material == "porcelain" and t.model.hint.colour)
    query = dict(urllib.parse.parse_qsl(urllib.parse.urlsplit(address(bottle) or "").query))
    assert query["material"] == "porcelain"
    assert query["colour"] == bottle.model.hint.colour


def test_a_picture_becomes_its_average_colour(tmp_path: Path) -> None:
    plain, had = painted(_glb(1, 1, 1, picture=True))
    assert had
    doc, _ = gltf.split_glb(plain)
    red, green, blue = doc["materials"][0]["pbrMetallicRoughness"]["baseColorFactor"][:3]
    assert red > green > blue == 0
    assert "images" not in doc
    untouched = _glb(1, 1, 1)
    assert painted(untouched) == (untouched, False)


def test_etch_being_away_stops_it(http_server: ScriptedServer, world: World, tmp_path: Path) -> None:
    bench = next(t for t in world.things if t.slug == "bench_sq_e")
    http_server.route("GET", "/api/v1/models/bench/model.glb", b"", status=503, once=True)
    http_server.route("GET", "/api/v1/models/bench/model.glb", b"not a model", once=True)
    with pytest.raises(ValueError, match="Etch answered 503"):
        Models(tmp_path, http_server.url).file(bench)
    http_server.route("GET", "/api/v1/models/table/model.glb", b"cut", headers={"Content-Length": "9"}, once=True)
    table = next(t for t in world.things if t.slug == "table_4201")
    with pytest.raises(ValueError, match="not reachable"):
        Models(tmp_path, http_server.url).file(table)
    with pytest.raises(ValueError, match="cannot be written as OpenUSD"):
        Models(tmp_path, http_server.url).file(bench)
    with pytest.raises(ValueError, match="not reachable"):
        Models(tmp_path, "http://127.0.0.1:1").file(bench)


def test_the_command_says_what_the_models_lack(
    etch: ScriptedServer, tmp_path: Path, capsys: pytest.CaptureFixture[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("GAME_ETCH_URL", etch.url)
    assert cli.main(["world-usd", str(tmp_path), "--models", "--document", str(TOWN)]) == 0
    said = capsys.readouterr().out
    assert "14 drawn as strata-etch's models" in said
    assert "Etch does not have /api/v1/models/fountain/model.glb" in said
    assert "painted the average of its pictures: bench-detailed" in said
    assert "not the size published: urn:strata:instance:table-4201" in said
    stage = Usd.Stage.Open(str(tmp_path / "market-town.usda"))
    mesh = next(p for p in Usd.PrimRange(stage.GetPrimAtPath(f"{BENCH}/Model")) if p.IsA(UsdGeom.Mesh))
    assert UsdShade.MaterialBindingAPI(mesh).ComputeBoundMaterial()[0]
