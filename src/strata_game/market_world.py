"""Market World's town and the insides of its buildings, built from the world strata-taxonomy publishes.

The world says what is there: the streets, buildings, rooms, walls, furniture and forks. This says how a visitor meets it:
where they start, where the camera stands, and what the explorer's payloads (`strata_game.world`) call each thing. The ids
in them come from the things' own, so `urn:strata:instance:cabinet-4201` is `cabinet_4201`."""

import math
from functools import lru_cache
from typing import Any, cast, get_args

from strata_python.model3d.floorplan import FloorplanDocument, OpeningKind, OpeningSpec, RoomSpec, WallBox, WallSpec
from strata_python.model3d.params import COMPLEXITY_NAMES, ComplexityTier, parse_complexity
from strata_python.model3d.town import (
    AssetRef,
    GridSurface,
    GroundPatch,
    NetworkLink,
    NetworkNode,
    PlacedBuilding,
    PlacedFixture,
    TownDocument,
    TownEnvironment,
    TownGrid,
    TownNetwork,
    TownPlace,
    TownPlot,
    ZoneKind,
)

from strata_game.world import (
    DEFAULT_CHUNK_SIZE_M,
    WORLD_ID,
    FixtureKind,
    ItemShape,
    RoofStyle,
    WorldAssetHint,
    WorldBuildingMeta,
    WorldDistrictSlice,
    WorldDistrictSummary,
    WorldFixture,
    WorldInteriorPayload,
    WorldItemInstance,
    WorldJointBinding,
    WorldRoom,
    WorldUsableVolume,
    WorldWallSegment,
)
from strata_game.world_source import WorldSource
from strata_game.world_things import CONCEPT, Hint, Pose, Thing, World, turned

START = "n_sq_south"
TILE_M = 4.0
EYE_M = 1.55
STEP_IN_M = 1.1  # how far inside the door a visitor appears
PLAIN = "#b0a89a"  # what a thing with no colour recorded is drawn in
# What the game says to someone who has gone in; a building with nothing here says its own description.
NOTES = {
    "house_42": "Six stainless forks sit inside drawer-4201 (limits 0.00-0.35 m; 40% open = 0.14 m).",
    "house_43": "Known empty drawer (0 items, shorter 0.28 m rail) ready as the Milestone 1 fork-move destination.",
    "potion_shop": "Step inside, or launch Potion Shop for the full game.",
    "bakery": "Warm morning bakery across from the Clock Tower, shared with Turn the Day and Cube Cakes.",
    "cottage_1": "Unpopulated building shell: contents are unknown (distinct from an empty room).",
    "theatre": "Step into the auditorium or launch The Silly Theatre to direct the puppets.",
}


def _one_of[T](words: Any, said: str, otherwise: T) -> T:
    """`said` when this version of the game can draw it, else the plain one: a new shape must not close the town."""
    return cast("T", said) if said in get_args(words) else otherwise


def _hint(hint: Hint, yaw: float = 0.0) -> WorldAssetHint:
    return WorldAssetHint.model_validate(hint.model_dump() | {"yaw_deg": hint.yaw_deg + yaw})


def _asset(asset: AssetRef | None, tier: ComplexityTier) -> AssetRef:
    if asset is None:
        return AssetRef(params={"complexity": tier})
    return asset.model_copy(deep=True, update={"params": {**asset.params, "complexity": tier}})


# --- the town ---------------------------------------------------------------------------------------------------------


def _node_id(thing: str) -> str:
    return "n_" + _slug(thing).removeprefix("node_")


def _slug(thing: str) -> str:
    return Thing(id=thing, type=["item"]).slug


def _patches(world: World) -> list[GroundPatch]:
    out: list[GroundPatch] = []
    for t in world.of_kind("ground-patch", "road", "bridge"):
        at, size = world.place(t), t.box()
        out.append(
            GroundPatch(
                name=t.slug,
                surface=cast("GridSurface", t.surface),
                x=at.x,
                y=at.y,
                z=at.z,
                width_m=size.width,
                depth_m=size.depth,
                tags=("unwalkable",) if t.surface == "water" else (),
            )
        )
    return out


def _network(world: World) -> TownNetwork:
    nodes = [
        NetworkNode(id=_node_id(t.id), x=at.x, y=at.y, z=at.z, kind="junction" if t.kind == "junction" else "door")
        for t in world.of_kind("junction", "network-node")
        for at in (world.place(t),)
    ]
    links: list[NetworkLink] = []
    for t in world.of_kind("road-segment", "network-link"):
        whole = world.by_id.get(t.partOf or "")
        kind = "road" if t.kind == "road-segment" else "bridge" if whole and whole.kind == "bridge" else "footpath"
        links.append(
            NetworkLink(
                id="e_" + t.slug.removeprefix("link_"),
                start=_node_id(t.start or ""),
                end=_node_id(t.end or ""),
                kind=kind,
                width_m=t.box().width,
            )
        )
    return TownNetwork(nodes=nodes, links=links)


def _entrance(world: World, building: Thing) -> tuple[Thing, Pose]:
    """The door a visitor uses, and where it is in the world."""
    door = next((t for t in world.within(building.id) if "entrance" in t.type), None)
    if door is None:
        raise ValueError(f"{building.name} has no entrance.")
    return door, world.place(door)


def _building_id(building: Thing) -> str:
    return building.slug.removeprefix("bldg_")


def _building(
    world: World, b: Thing, nodes: dict[str, NetworkNode], tier: ComplexityTier
) -> tuple[TownPlot, PlacedBuilding, TownPlace, WorldBuildingMeta]:
    id, at, size = _building_id(b), world.place(b), b.box()
    ground, district = world.by_id[b.on or ""], world.holder_of_kind(b, "district")
    entrance, door = _entrance(world, b)
    outside = nodes[_node_id(entrance.opensOnto or "")]
    stand = (outside.x, 0.0, outside.z)
    # The camera looks back at the door from ten metres out.
    dx, dz = door.x - at.x, door.z - at.z
    away = math.hypot(dx, dz) or 1.0
    camera = (round(door.x + dx / away * 10.0, 4), 8.0, round(door.z + dz / away * 10.0, 4))
    asset = _asset(b.model.asset, tier)
    plot_at, plot_size = world.place(ground), ground.box()
    plot = TownPlot(
        id=ground.slug,
        x=plot_at.x,
        z=plot_at.z,
        width_m=plot_size.width,
        depth_m=plot_size.depth,
        yaw_deg=plot_at.yaw,
        zone=_one_of(ZoneKind, ground.use, "none"),
        approach_node_id=outside.id,
    )
    placed = PlacedBuilding(
        id=id,
        label=b.name,
        building_type=asset.generator_type or b.concept.removeprefix(CONCEPT),
        plot_id=plot.id,
        x=at.x,
        y=at.y,
        z=at.z,
        yaw_deg=at.yaw,
        size_m=(size.width, size.height, size.depth),
        asset=asset,
        door_world=(door.x, door.y, door.z),
        stand_spot=stand,
        camera_spot=camera,
    )
    place = TownPlace(
        id=id,
        label=b.name,
        target_id=id,
        plot_id=plot.id,
        approach_node_id=outside.id,
        stand_spots=(stand,),
        camera_spot=camera,
        camera_look_at=(at.x, size.height * 0.4, at.z),
        game=b.game,
    )
    meta = WorldBuildingMeta(
        instance_id=b.id,
        concept_id=b.concept,
        district=district.slug if district else "",
        wall_colour=b.colours.get("walls", PLAIN),
        roof_colour=b.colours.get("roof", PLAIN),
        trim_colour=b.colours.get("trim", PLAIN),
        roof_style=_one_of(RoofStyle, b.shape, "gable"),
        approach_node_id=outside.id,
        enterable=b.enterable,
        contents_known=b.contents == "known",
        summary=b.description,
        game_slug=b.game,
        asset_hint=_hint(b.model.hint),
    )
    return plot, placed, place, meta


def _fixture_type(t: Thing) -> str:
    made = t.model.asset.generator_type if t.model.asset else None
    return made or t.concept.removeprefix(CONCEPT)


def _street_fixtures(world: World) -> list[Thing]:
    """What stands outside. A room's own fixtures come with the room."""
    return [t for t in world.of_kind("fixture") if world.holder_of_kind(t, "building") is None]


def _street_fixture(world: World, t: Thing, tier: ComplexityTier) -> PlacedFixture:
    at, size = world.place(t), t.box()
    return PlacedFixture(
        id=t.slug,
        label=t.name,
        fixture_type=_fixture_type(t),
        x=at.x,
        y=at.y,
        z=at.z,
        yaw_deg=at.yaw,
        size_m=(size.width, size.height, size.depth),
        asset=_asset(t.model.asset, tier),
    )


def _districts(world: World, town: TownDocument, meta: dict[str, WorldBuildingMeta]) -> list[WorldDistrictSummary]:
    out: list[WorldDistrictSummary] = []
    for d in world.of_kind("district"):
        members = [b for b in town.buildings if meta[b.id].district == d.slug]
        if not members:
            continue
        size = DEFAULT_CHUNK_SIZE_M
        out.append(
            WorldDistrictSummary(
                id=d.slug,
                name=d.name,
                summary=d.description,
                center_x=round(sum(b.x for b in members) / len(members), 2),
                center_z=round(sum(b.z for b in members) / len(members), 2),
                chunk_coords=sorted({(math.floor(b.x / size), math.floor(b.z / size)) for b in members}),
                building_ids=[b.id for b in members],
            )
        )
    return out


def build_town(world: World, tier: ComplexityTier) -> WorldDistrictSlice:
    """The streets and the outsides of the buildings. `tier` is how much stands in the streets, 1 to 5."""
    network = _network(world)
    nodes = network.node_map()
    entries = [_building(world, b, nodes, tier) for b in world.of_kind("building")]
    outside = _street_fixtures(world)
    river = next((t.flow for t in world.of_kind("ground-patch") if t.flow), None)
    town = TownDocument(
        id=WORLD_ID,
        name=world.name,
        style_region="market_town",
        grid=TownGrid(
            tile_m=TILE_M,
            width_tiles=math.ceil(world.size.width / TILE_M),
            depth_tiles=math.ceil(world.size.depth / TILE_M),
            chunk_size=round(DEFAULT_CHUNK_SIZE_M / TILE_M),
            patches=_patches(world),
        ),
        network=network,
        plots=[plot for plot, _, _, _ in entries],
        buildings=[placed for _, placed, _, _ in entries],
        fixtures=[_street_fixture(world, t, tier) for t in outside if t.detail <= tier],
        places={place.id: place for _, _, place, _ in entries},
        environment=TownEnvironment(
            default_look="lamplit",
            overview_camera_pos=(0.0, 34.0, 52.0),
            overview_camera_look_at=(6.0, 0.8, 2.0),
            river_flow_dir=(river.x, river.z) if river else (1.0, 0.0),
        ),
    )
    meta = {placed.id: m for _, placed, _, m in entries}
    drawn = {f.id for f in town.fixtures}  # at this level of detail
    return WorldDistrictSlice(
        world_id=WORLD_ID,
        world_revision=f"v{world.revision}",
        name=world.name,
        complexity=tier,
        complexity_name=COMPLEXITY_NAMES[tier],
        width_m=world.size.width,
        depth_m=world.size.depth,
        chunk_size_m=DEFAULT_CHUNK_SIZE_M,
        start_node_id=START if START in nodes else network.nodes[0].id,
        town=town,
        buildings_meta=meta,
        fixture_hints={t.slug: _hint(t.model.hint) for t in outside if t.slug in drawn},
        chunks=town.chunks(DEFAULT_CHUNK_SIZE_M),
        districts=_districts(world, town, meta),
    )


# --- inside a building ------------------------------------------------------------------------------------------------


def _inside(building: str, thing: Thing, kind: str) -> str:
    """A room's, wall's or opening's own name: `room_house_42_kitchen` is `kitchen` in house 42."""
    return thing.slug.removeprefix(f"{kind}_{building}_")


def _wall(world: World, b: Thing, wall: Thing, rooms: list[RoomSpec], half: tuple[float, float]) -> WallSpec:
    """A wall's own x runs along it; one that runs front to back is turned a quarter."""
    id, at, size = _building_id(b), world.place(wall, b.id), wall.box()
    turn = at.yaw % 180.0
    if turn not in (0.0, 90.0):
        raise ValueError(f"{wall.id} stands at a slant, which the explorer cannot draw.")
    along = (0.0, size.width / 2) if turn else (size.width / 2, 0.0)
    openings: list[OpeningSpec] = []
    for op in world.held(wall.id, "opening", "doorway"):
        spot, hole = world.place(op, b.id), op.box()
        openings.append(
            OpeningSpec(
                id=_inside(id, op, "opening").removeprefix(_inside(id, wall, "wall") + "_"),
                kind=_one_of(OpeningKind, op.shape, "archway"),
                offset_m=round(spot.z - at.z if turn else spot.x - at.x, 4),
                width_m=hole.width,
                height_m=hole.height,
                sill_m=spot.y,
            )
        )
    return WallSpec(
        id="wall_" + _inside(id, wall, "wall"),
        start=(round(at.x - along[0], 4), round(at.z - along[1], 4)),
        end=(round(at.x + along[0], 4), round(at.z + along[1], 4)),
        thickness_m=size.depth,
        height_m=size.height,
        colour=wall.colours.get("walls", PLAIN),
        exterior=math.isclose(abs(at.x) if turn else abs(at.z), half[0] if turn else half[1], abs_tol=0.01),
        room_ids=tuple(r.id for r in rooms),
        openings=openings,
    )


def _floorplan(world: World, b: Thing) -> FloorplanDocument:
    id = _building_id(b)
    rooms: list[RoomSpec] = []
    height = 0.0
    for t in world.held(b.id, "room"):
        at, size = world.place(t, b.id), t.box()
        height = max(height, size.height)
        rooms.append(
            RoomSpec(
                id=_inside(id, t, "room"),
                concept_id=t.concept,
                name=t.name,
                x=at.x,
                z=at.z,
                width_m=size.width,
                depth_m=size.depth,
                floor_colour=t.colours.get("floor", PLAIN),
                wall_colour=t.colours.get("walls", PLAIN),
            )
        )
    if not rooms:
        raise ValueError(f"{b.name} can be entered but has no rooms.")
    half = (max(abs(r.x) + r.width_m / 2 for r in rooms), max(abs(r.z) + r.depth_m / 2 for r in rooms))
    entrance, _ = _entrance(world, b)
    door = world.place(entrance, b.id)
    # Straight in from the door, whichever wall it is in.
    ix, iz = turned(0.0, STEP_IN_M, door.yaw)
    if ix * door.x + iz * door.z > 0:
        ix, iz = -ix, -iz
    return FloorplanDocument(
        id=id,
        name=b.name,
        width_m=round(half[0] * 2, 4),
        depth_m=round(half[1] * 2, 4),
        height_m=height,
        rooms=rooms,
        walls=[_wall(world, b, w, rooms, half) for w in world.held(b.id, "wall")],
        exit_door_pos=(door.x, door.y, door.z),
        spawn_pos=(round(door.x + ix, 4), EYE_M, round(door.z + iz, 4)),
    )


def wall_boxes(world: World, b: Thing) -> list[tuple[Thing, WallBox]]:
    """The solid pieces of a building's walls, with the doors and windows left out, each with the wall it is part of."""
    walls = {"wall_" + _inside(_building_id(b), w, "wall"): w for w in world.held(b.id, "wall")}
    return [(walls[box.wall_id], box) for box in _floorplan(world, b).wall_boxes()]


def _fixture(world: World, b: Thing, t: Thing, room: str) -> WorldFixture:
    at, size = world.place(t, b.id), t.box()
    drawer = next((d for d in world.held(t.id, "part") if d.joint and d.usableVolume), None)
    moving: dict[str, Any] = {}
    if drawer and drawer.joint and drawer.usableVolume:
        j, v, slides = drawer.joint, drawer.usableVolume, drawer.joint.kind == "slide"
        base = world.place(drawer, t.id)
        moving = {
            "drawer_instance_id": drawer.id,
            "drawer_concept_id": drawer.concept,
            "joint": WorldJointBinding(
                joint_id=f"{drawer.slug}_{j.kind}",
                kind="prismatic" if slides else "revolute",
                axis=(j.axis.x, j.axis.y, j.axis.z),
                lower_limit=j.lower,
                upper_limit=j.upper,
                default_openness=j.openness,
            ),
            # The explorer measures inside a fixture from its middle, the world from its base.
            "usable_volume": WorldUsableVolume(
                center=(v.x + base.x, round(v.y + base.y + v.height / 2 - size.height / 2, 4), v.z + base.z),
                size=(v.width, v.height, v.depth),
            ),
        }
    return WorldFixture(
        id=t.slug,
        instance_id=t.id,
        concept_id=t.concept,
        name=t.name,
        room_id=room,
        kind=_one_of(FixtureKind, t.shape, "table"),
        x=at.x,
        y=round(at.y + size.height / 2, 4),
        z=at.z,
        yaw_deg=at.yaw,
        width_m=size.width,
        height_m=size.height,
        depth_m=size.depth,
        colour=t.colours.get("body", PLAIN),
        trim_colour=t.colours.get("trim", PLAIN),
        contents_known=t.contents != "unknown",
        tiers=t.shelves,
        asset=t.model.asset,
        asset_hint=_hint(t.model.hint),
        **moving,
    )


def _item(world: World, b: Thing, t: Thing, room: Thing) -> WorldItemInstance:
    holder, size = world.by_id[t.holder or ""], t.box()
    if holder is room:
        parent, at, lift = None, world.place(t, b.id), 0.0
    else:
        # A drawer has no height of its own recorded: its frame is its cabinet's.
        tall = holder if holder.size else world.by_id[holder.holder or ""]
        parent, at, lift = holder.id, world.place(t, holder.id), -tall.box().height / 2
    return WorldItemInstance(
        instance_id=t.id,
        concept_id=t.concept,
        name=t.name,
        room_id=_inside(_building_id(b), room, "room"),
        parent_instance_id=parent,
        relation="inside" if parent and t.inside else "ontop",
        local_pos=(at.x, round(at.y + size.height / 2 + lift, 4), at.z),
        size=(size.width, size.height, size.depth),
        colour=t.colours.get("body", PLAIN),
        shape=_one_of(ItemShape, t.shape, "box"),
        asset=t.model.asset,
        asset_hint=_hint(t.model.hint, at.yaw),
    )


def build_interior(world: World, b: Thing) -> WorldInteriorPayload:
    """One building's inside, measured from the middle of its floor."""
    plan, id = _floorplan(world, b), _building_id(b)
    fixtures: list[WorldFixture] = []
    items: list[WorldItemInstance] = []
    for room in world.held(b.id, "room"):
        for t in world.within(room.id):
            if t.kind == "fixture":
                fixtures.append(_fixture(world, b, t, _inside(id, room, "room")))
            elif t.kind == "item":
                items.append(_item(world, b, t, room))
    return WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=f"v{world.revision}",
        building_id=id,
        building_instance_id=b.id,
        name=b.name,
        width_m=plan.width_m,
        depth_m=plan.depth_m,
        height_m=plan.height_m,
        contents_known=b.contents == "known",
        exit_door_pos=plan.exit_door_pos,
        spawn_pos=plan.spawn_pos,
        spawn_yaw_deg=plan.spawn_yaw_deg,
        rooms=[WorldRoom(**r.model_dump()) for r in plan.rooms],
        walls=[
            WorldWallSegment(**box.model_dump(include=set(WorldWallSegment.model_fields))) for box in plan.wall_boxes()
        ],
        fixtures=fixtures,
        items=items,
        floorplan=plan,
        openings=plan.opening_boxes(),
        doorways=plan.doorways(),
        game_slug=b.game,
        notes=NOTES.get(id, b.description),
    )


def build_interiors(world: World) -> dict[str, WorldInteriorPayload]:
    return {_building_id(b): build_interior(world, b) for b in world.of_kind("building") if b.enterable}


# --- what the routes ask ----------------------------------------------------------------------------------------------


def _check(world: World) -> None:
    build_town(world, 5)
    build_interiors(world)


SOURCE = WorldSource(WORLD_ID, _check)


# A `World` is one object for as long as its revision is played, so it can be the key; two while one replaces the other.
@lru_cache(maxsize=10)
def _town(world: World, tier: ComplexityTier) -> WorldDistrictSlice:
    return build_town(world, tier)


@lru_cache(maxsize=2)
def _interiors(world: World) -> dict[str, WorldInteriorPayload]:
    return build_interiors(world)


def get_district_slice(*, complexity: int | str = 3, chunks: list[tuple[int, int]] | None = None) -> WorldDistrictSlice:
    """The town as last published, optionally narrowed to `chunks`. The caller may change what it is given."""
    world = SOURCE.current()
    base = _town(world, parse_complexity(complexity)).model_copy(deep=True)
    if chunks is None:
        return base
    town = base.town.slice_chunks(chunks, chunk_size_m=base.chunk_size_m)
    kept = {b.id: base.buildings_meta[b.id] for b in town.buildings}
    return base.model_copy(
        update={
            "town": town,
            "buildings_meta": kept,
            "chunks": town.chunks(base.chunk_size_m),
            "districts": _districts(world, town, kept),
        }
    )


def get_building_interior(building_id: str) -> WorldInteriorPayload:
    """The inside of `building_id`. `KeyError` for a building there is not (404), `ValueError` for one that cannot be
    entered (400)."""
    world = SOURCE.current()
    building = next((b for b in world.of_kind("building") if _building_id(b) == building_id), None)
    if building is None:
        raise KeyError(f"There is no building named '{building_id}'.")
    interior = _interiors(world).get(building_id)
    if interior is None:
        raise ValueError(f"{building.name} has no enterable interior yet.")
    return interior.model_copy(deep=True)
