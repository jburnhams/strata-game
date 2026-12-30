"""Immutable master world slice definitions for Market World (`world` explorer in `strata-game`).

Built on the shared `strata_python.model3d.town` 6-layer `TownDocument` schema and `strata_python.model3d.params`
(`ComplexityTier`, `parse_complexity`, `SeededRNG`) so `strata-etch` and `strata-game` share one town representation.

Coordinates use Strata's canonical right-handed Y-up metre frame (`+Z` front, `+Y` up). The browser engine
(`web/src/engine/frames.ts`) converts positions, yaw angles, and joint axes into `ignifx` / Babylon Lite's
left-handed Y-up runtime space (ADR-0011).

Districts ship only exterior geometry metadata, doorways, asset refs, and navigation graphs (`contents_known` flags
tell callers whether an interior has been populated). Interiors are loaded lazily per building in building-local
coordinates (origin at floor centre, front exit door on `+Z`), mirroring OpenUSD payload boundaries."""

from __future__ import annotations

import math
from pathlib import Path
from typing import Literal

from pydantic import Field
from strata_python.contracts import ApiModel
from strata_python.model3d.floorplan import DoorwaySpec, FloorplanDocument, OpeningBox, RoomSpec, rectangular_floorplan
from strata_python.model3d.params import COMPLEXITY_NAMES, ComplexityTier, SeededRNG, parse_complexity
from strata_python.model3d.town import (
    AssetRef,
    DistrictChunk,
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

Vec3 = tuple[float, float, float]
RoofStyle = Literal["gable", "hip", "flat", "spire"]
BuildingKind = Literal["landmark", "terraced_house", "shop", "cottage", "civic"]
JointKind = Literal["prismatic", "revolute"]
RelationKind = Literal["inside", "ontop"]


class CoordinateFrame(ApiModel):
    """Explicit coordinate convention carried by every world slice and payload."""

    up_axis: Literal["Y", "Z"] = "Y"
    handedness: Literal["right", "left"] = "right"
    meters_per_unit: float = Field(default=1.0, gt=0.0)
    front_axis: Literal["+Z", "-Z", "+X", "+Y"] = "+Z"


class WorldAssetHint(ApiModel):
    """Client rendering hints for an Etch `AssetRef` (fitted scale, yaw, recolour/material, and LOD flag)."""

    model_scale: float = Field(default=1.0, gt=0.0)
    yaw_deg: float = 0.0
    supports_lod: bool = False
    colour: str = ""
    material: str = ""


class WorldDistrictSummary(ApiModel):
    """Named neighbourhood grouping sparse town chunks and building IDs."""

    id: str
    name: str
    summary: str
    center_x: float
    center_z: float
    chunk_coords: list[tuple[int, int]]
    building_ids: list[str]


class WorldBuildingMeta(ApiModel):
    """Market World metadata paired with each `TownDocument` `PlacedBuilding`."""

    instance_id: str
    concept_id: str
    kind: BuildingKind
    district: str = "market_square"
    wall_colour: str
    roof_colour: str
    trim_colour: str
    roof_style: RoofStyle
    approach_node_id: str
    enterable: bool
    contents_known: bool
    summary: str
    game_slug: str | None = None
    asset_hint: WorldAssetHint = Field(default_factory=WorldAssetHint)


class WorldDistrictSlice(ApiModel):
    """Read-only district slice of the immutable master world."""

    world_id: str
    world_revision: str
    name: str
    seed: int = 0
    complexity: ComplexityTier = 3
    complexity_name: str = "detailed"
    frame: CoordinateFrame = Field(default_factory=CoordinateFrame)
    width_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    chunk_size_m: float = Field(default=32.0, gt=0.0)
    start_node_id: str = "n_sq_south"
    town: TownDocument
    buildings_meta: dict[str, WorldBuildingMeta]
    fixture_hints: dict[str, WorldAssetHint]
    chunks: list[DistrictChunk] = Field(default_factory=list[DistrictChunk])
    districts: list[WorldDistrictSummary] = Field(default_factory=list[WorldDistrictSummary])


class WorldWallSegment(ApiModel):
    """Axis-aligned interior or exterior wall box in building-local RH Y-up metres."""

    id: str
    x: float
    y: float
    z: float
    width_m: float = Field(gt=0.0)
    height_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    colour: str
    is_lintel: bool = False
    is_sill: bool = False


class WorldRoom(ApiModel):
    """One interior room footprint in building-local coordinates."""

    id: str
    concept_id: str
    name: str
    x: float
    z: float
    width_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    floor_colour: str
    wall_colour: str


class WorldJointBinding(ApiModel):
    """Articulated joint mapping semantic openness `[0, 1]` to authored limits."""

    joint_id: str
    kind: JointKind
    axis: Vec3
    lower_limit: float
    upper_limit: float
    default_openness: float = Field(ge=0.0, le=1.0)


class WorldUsableVolume(ApiModel):
    """Container usable inner box in the moving container's local frame (RH Y-up metres)."""

    center: Vec3
    size: Vec3


class WorldItemInstance(ApiModel):
    """One persistent world instance positioned relative to its parent container or room."""

    instance_id: str
    concept_id: str
    name: str
    room_id: str
    parent_instance_id: str | None = None
    relation: RelationKind
    local_pos: Vec3
    size: Vec3
    colour: str
    shape: Literal["fork", "mug", "bottle", "loaf", "box"]
    asset: AssetRef | None = None
    asset_hint: WorldAssetHint = Field(default_factory=WorldAssetHint)


class WorldFixture(ApiModel):
    """Interior fixture or articulated container in building-local coordinates."""

    id: str
    instance_id: str
    concept_id: str
    name: str
    room_id: str
    kind: Literal["cabinet", "counter", "table", "shelf", "cauldron_bench", "oven"]
    x: float
    y: float
    z: float
    width_m: float = Field(gt=0.0)
    height_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    colour: str
    trim_colour: str
    drawer_instance_id: str | None = None
    drawer_concept_id: str | None = None
    joint: WorldJointBinding | None = None
    usable_volume: WorldUsableVolume | None = None
    contents_known: bool = True
    tiers: list[float] = Field(default_factory=list[float])
    asset: AssetRef | None = None
    asset_hint: WorldAssetHint = Field(default_factory=WorldAssetHint)


class WorldInteriorPayload(ApiModel):
    """Lazy-loaded building interior slice in building-local RH Y-up metres."""

    world_id: str
    world_revision: str
    building_id: str
    building_instance_id: str
    name: str
    frame: CoordinateFrame = Field(default_factory=CoordinateFrame)
    width_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    height_m: float = Field(gt=0.0)
    contents_known: bool
    exit_door_pos: Vec3
    spawn_pos: Vec3
    spawn_yaw_deg: float = 0.0
    rooms: list[WorldRoom]
    walls: list[WorldWallSegment]
    fixtures: list[WorldFixture]
    items: list[WorldItemInstance]
    floorplan: FloorplanDocument | None = None
    openings: list[OpeningBox] = Field(default_factory=list[OpeningBox])
    doorways: list[DoorwaySpec] = Field(default_factory=list[DoorwaySpec])
    game_slug: str | None = None
    notes: str = ""


class WorldSliceBuildingStyle(ApiModel):
    """Fallback exterior paint colours for a game-slice building."""

    wall_colour: str
    roof_colour: str


class WorldFixturePlainFallback(ApiModel):
    """Plain-shape fallback geometry for a game-slice fixture when its Etch model is unavailable."""

    shape: Literal["box", "ball", "cone", "post"]
    colour: str
    size: Vec3


class WorldSliceFixtureMeta(ApiModel):
    """Scale and plain-shape fallback paired with a game-slice `PlacedFixture`."""

    scale: float = Field(default=1.0, gt=0.0)
    plain: WorldFixturePlainFallback


WORLD_ID = "market-town"
WORLD_REVISION = "v1"
DEFAULT_CHUNK_SIZE_M = 32.0


class WorldTurnTheDaySlice(ApiModel):
    """Read-only Market World slice backing *Turn the Day* in canonical RH Y-up metres."""

    world_id: str = WORLD_ID
    world_revision: str = WORLD_REVISION
    game_slug: str = "turn-the-day"
    frame: CoordinateFrame = Field(default_factory=CoordinateFrame)
    town: TownDocument
    building_styles: dict[str, WorldSliceBuildingStyle]
    fixture_meta: dict[str, WorldSliceFixtureMeta]


_DISTRICT_DEFS: tuple[tuple[str, str, str], ...] = (
    ("market_square", "Market Square", "Clock Tower square, shops, market stall, and original cottages."),
    ("east_quarter", "East Quarter", "Theatre plaza, terrace houses, and the Freight Shift depot."),
    ("riverside_park", "Riverside Park", "Across the stone bridge: bandstand hedge garden, cottage, and boathouse."),
)

# Textured Etch buildings/fixtures return HTTP 400 on `?detail=low|medium|tiny|speck`; plain solid models opt into LODs.
_FIXTURE_HINTS: dict[str, WorldAssetHint] = {
    "lamp": WorldAssetHint(model_scale=1.0, supports_lod=False),
    "tree": WorldAssetHint(model_scale=1.22, supports_lod=True),
    "bush": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "bench": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "fountain": WorldAssetHint(model_scale=0.6, supports_lod=True),
    "postbox": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "bollard": WorldAssetHint(model_scale=1.0, supports_lod=False),
    "hedgerow": WorldAssetHint(model_scale=1.0, supports_lod=False),
}

_FIXTURE_ASSET_DEFAULTS: dict[str, tuple[str, str]] = {
    "lamp": ("street lamp", ""),
    "tree": ("deciduous tree", "oak"),
    "bush": ("bush", ""),
    "bench": ("bench", "detailed"),
    "fountain": ("fountain", ""),
    "postbox": ("postbox", ""),
    "bollard": ("bollard", ""),
    "hedgerow": ("hedgerow", ""),
}


def _building_spec(
    *,
    bldg_id: str,
    label: str,
    kind: BuildingKind,
    zone: ZoneKind,
    x: float,
    z: float,
    size_m: Vec3,
    yaw_deg: float,
    door_world: Vec3,
    approach_node: NetworkNode,
    etch_name: str,
    variant: str,
    generator_type: str,
    model_scale: float,
    bldg_seed: int,
    complexity: ComplexityTier,
    meta: tuple[str, str, str, str, str, RoofStyle, bool, bool, str, str | None],
    district: str = "market_square",
    part_colours: dict[str, str] | None = None,
    part_materials: dict[str, str] | None = None,
) -> tuple[TownPlot, PlacedBuilding, TownPlace, WorldBuildingMeta]:
    width_m, height_m, depth_m = size_m
    (
        instance_id,
        concept_id,
        wall_colour,
        roof_colour,
        trim_colour,
        roof_style,
        enterable,
        contents_known,
        summary,
        game_slug,
    ) = meta
    plot_id = f"plot_{bldg_id}"
    dx = door_world[0] - x
    dz = door_world[2] - z
    dlen = (dx * dx + dz * dz) ** 0.5 or 1.0
    nx, nz = dx / dlen, dz / dlen
    stand_spot: Vec3 = (approach_node.x, 0.0, approach_node.z)
    camera_spot: Vec3 = (door_world[0] + nx * 10.0, 8.0, door_world[2] + nz * 10.0)

    plot = TownPlot(
        id=plot_id,
        x=x,
        z=z,
        width_m=width_m,
        depth_m=depth_m,
        yaw_deg=yaw_deg,
        zone=zone,
        approach_node_id=approach_node.id,
        unlock_level=1,
    )
    placed = PlacedBuilding(
        id=bldg_id,
        label=label,
        building_type=generator_type,
        plot_id=plot_id,
        x=x,
        y=0.0,
        z=z,
        yaw_deg=yaw_deg,
        size_m=size_m,
        asset=AssetRef(
            etch_name=etch_name,
            variant=variant,
            generator_kind="building",
            generator_type=generator_type,
            seed=bldg_seed,
            params={"complexity": complexity},
            part_colours=dict(part_colours or {}),
            part_materials=dict(part_materials or {}),
        ),
        door_world=door_world,
        stand_spot=stand_spot,
        camera_spot=camera_spot,
        unlock_level=1,
    )
    place = TownPlace(
        id=bldg_id,
        label=label,
        target_id=bldg_id,
        plot_id=plot_id,
        approach_node_id=approach_node.id,
        stand_spots=(stand_spot,),
        camera_spot=camera_spot,
        camera_look_at=(x, height_m * 0.4, z),
        game=game_slug,
    )
    bmeta = WorldBuildingMeta(
        instance_id=instance_id,
        concept_id=concept_id,
        kind=kind,
        district=district,
        wall_colour=wall_colour,
        roof_colour=roof_colour,
        trim_colour=trim_colour,
        roof_style=roof_style,
        approach_node_id=approach_node.id,
        enterable=enterable,
        contents_known=contents_known,
        summary=summary,
        game_slug=game_slug,
        asset_hint=WorldAssetHint(model_scale=model_scale, supports_lod=False),
    )
    return plot, placed, place, bmeta


def _fixture(
    fixture_id: str,
    fixture_type: str,
    x: float,
    z: float,
    complexity: ComplexityTier,
    *,
    yaw_deg: float = 0.0,
    scale: float = 1.0,
    etch_name: str | None = None,
    variant: str | None = None,
) -> PlacedFixture:
    size_by_type: dict[str, Vec3] = {
        "lamp": (0.45, 3.44, 0.45),
        "tree": (2.6 * scale, 5.0 * scale, 2.6 * scale),
        "bush": (1.7 * scale, 1.1 * scale, 1.6 * scale),
        "bench": (1.8, 0.85, 0.6),
        "fountain": (3.0, 2.4, 3.0),
        "postbox": (0.84, 1.4, 0.6),
        "bollard": (0.26, 0.92, 0.26),
        "hedgerow": (2.95, 1.29, 0.68),
    }
    default_name, default_variant = _FIXTURE_ASSET_DEFAULTS[fixture_type]
    return PlacedFixture(
        id=fixture_id,
        label=fixture_type.capitalize(),
        fixture_type=fixture_type,
        x=x,
        y=0.0,
        z=z,
        yaw_deg=yaw_deg,
        size_m=size_by_type[fixture_type],
        asset=AssetRef(
            etch_name=default_name if etch_name is None else etch_name,
            variant=default_variant if variant is None else variant,
            generator_kind="street_prop",
            generator_type=fixture_type,
            params={"complexity": complexity},
        ),
    )


def build_district_slice(*, complexity: int | str = 3, seed: int = 0) -> WorldDistrictSlice:
    """Build the immutable Market Town district slice as a 6-layer `TownDocument`."""
    tier = parse_complexity(complexity)
    rng = SeededRNG(seed)
    bldg_rng = rng.fork("buildings")
    fixture_rng = rng.fork("props")

    # Split the grass plane around the river channel (z = 16.5..20.5) so opaque grass never covers the water.
    patches = [
        GroundPatch(name="ground_north", surface="grass", x=0.0, z=-11.75, width_m=112.0, depth_m=56.5, y=-0.02),
        GroundPatch(name="ground_south", surface="grass", x=0.0, z=30.25, width_m=112.0, depth_m=19.5, y=-0.02),
        GroundPatch(name="square", surface="cobble", x=0.0, z=-2.0, width_m=22.0, depth_m=13.0, y=0.0, zone="civic"),
        GroundPatch(
            name="east_plaza", surface="plaza", x=39.0, z=-3.0, width_m=24.0, depth_m=13.0, y=0.0, zone="commercial"
        ),
        GroundPatch(name="main_street", surface="road", x=0.0, z=6.5, width_m=108.0, depth_m=4.0, y=0.01),
        GroundPatch(name="bridge_path", surface="cobble", x=0.0, z=16.5, width_m=6.0, depth_m=16.0, y=0.02),
        GroundPatch(
            name="river",
            surface="water",
            x=0.0,
            z=18.5,
            width_m=112.0,
            depth_m=4.0,
            y=-0.08,
            tags=("unwalkable",),
        ),
        GroundPatch(name="bridge", surface="bridge", x=0.0, z=18.5, width_m=6.4, depth_m=4.6, y=0.06),
        GroundPatch(name="park_green", surface="park", x=0.0, z=29.25, width_m=106.0, depth_m=17.5, y=0.0, zone="park"),
    ]

    nodes = [
        NetworkNode(id="n_sq_south", x=0.0, z=6.5, kind="junction"),
        NetworkNode(id="n_sq_west", x=-12.0, z=6.5, kind="junction"),
        NetworkNode(id="n_sq_east", x=12.0, z=6.5, kind="junction"),
        NetworkNode(id="n_sq_center", x=0.0, z=2.0, kind="junction"),
        NetworkNode(id="n_sq_nw", x=-11.5, z=-3.5, kind="junction"),
        NetworkNode(id="n_sq_ne", x=11.5, z=-3.5, kind="junction"),
        NetworkNode(id="n_clock", x=0.0, z=1.2, kind="door"),
        NetworkNode(id="n_h42", x=-16.0, z=-5.6, kind="door"),
        NetworkNode(id="n_h43", x=-9.6, z=-5.6, kind="door"),
        NetworkNode(id="n_school", x=2.0, z=-10.2, kind="door"),
        NetworkNode(id="n_stall", x=6.8, z=-3.5, kind="door"),
        NetworkNode(id="n_post", x=15.5, z=-7.8, kind="door"),
        NetworkNode(id="n_bakery", x=-13.2, z=0.0, kind="door"),
        NetworkNode(id="n_library", x=12.6, z=-1.0, kind="door"),
        NetworkNode(id="n_potion", x=-12.0, z=8.0, kind="door"),
        NetworkNode(id="n_east_road", x=34.0, z=6.5, kind="junction"),
        NetworkNode(id="n_east_end", x=46.0, z=6.5, kind="junction"),
        NetworkNode(id="n_east_plaza", x=39.0, z=-2.5, kind="junction"),
        NetworkNode(id="n_theatre", x=34.0, z=-6.2, kind="door"),
        NetworkNode(id="n_h44", x=43.5, z=-6.2, kind="door"),
        NetworkNode(id="n_h45", x=49.0, z=-6.2, kind="door"),
        NetworkNode(id="n_depot", x=40.0, z=8.2, kind="door"),
        NetworkNode(id="n_bridge_n", x=0.0, z=14.8, kind="junction"),
        NetworkNode(id="n_bridge_s", x=0.0, z=22.2, kind="junction"),
        NetworkNode(id="n_cottage", x=10.5, z=21.6, kind="door"),
        NetworkNode(id="n_boathouse", x=30.5, z=21.4, kind="door"),
        NetworkNode(id="n_park_west", x=-12.0, z=23.0, kind="junction"),
        NetworkNode(id="n_bandstand", x=-12.0, z=26.8, kind="door"),
    ]
    node_by_id = {n.id: n for n in nodes}

    links = [
        NetworkLink(id="e_road_w", start="n_sq_west", end="n_sq_south", kind="road", width_m=4.0),
        NetworkLink(id="e_road_e", start="n_sq_south", end="n_sq_east", kind="road", width_m=4.0),
        NetworkLink(id="e_road_east_q", start="n_sq_east", end="n_east_road", kind="road", width_m=4.0),
        NetworkLink(id="e_road_east_end", start="n_east_road", end="n_east_end", kind="road", width_m=4.0),
        NetworkLink(id="e_sq_axis", start="n_sq_south", end="n_sq_center", kind="footpath"),
        NetworkLink(id="e_clock", start="n_sq_center", end="n_clock", kind="footpath"),
        NetworkLink(id="e_sq_nw", start="n_sq_center", end="n_sq_nw", kind="footpath"),
        NetworkLink(id="e_sq_ne", start="n_sq_center", end="n_sq_ne", kind="footpath"),
        NetworkLink(id="e_w_bakery", start="n_sq_nw", end="n_bakery", kind="footpath"),
        NetworkLink(id="e_bakery_road", start="n_bakery", end="n_sq_west", kind="footpath"),
        NetworkLink(id="e_h42_nw", start="n_sq_nw", end="n_h42", kind="footpath"),
        NetworkLink(id="e_h42_h43", start="n_h42", end="n_h43", kind="footpath"),
        NetworkLink(id="e_h43_nw", start="n_h43", end="n_sq_nw", kind="footpath"),
        NetworkLink(id="e_school_nw", start="n_sq_nw", end="n_school", kind="footpath"),
        NetworkLink(id="e_school_ne", start="n_sq_ne", end="n_school", kind="footpath"),
        NetworkLink(id="e_stall_ne", start="n_sq_ne", end="n_stall", kind="footpath"),
        NetworkLink(id="e_post_ne", start="n_sq_ne", end="n_post", kind="footpath"),
        NetworkLink(id="e_lib_ne", start="n_sq_ne", end="n_library", kind="footpath"),
        NetworkLink(id="e_lib_road", start="n_library", end="n_sq_east", kind="footpath"),
        NetworkLink(id="e_potion", start="n_sq_west", end="n_potion", kind="footpath"),
        NetworkLink(id="e_east_plaza", start="n_east_road", end="n_east_plaza", kind="footpath"),
        NetworkLink(id="e_theatre", start="n_east_plaza", end="n_theatre", kind="footpath"),
        NetworkLink(id="e_h44", start="n_east_plaza", end="n_h44", kind="footpath"),
        NetworkLink(id="e_h45", start="n_h44", end="n_h45", kind="footpath"),
        NetworkLink(id="e_depot", start="n_east_road", end="n_depot", kind="footpath"),
        NetworkLink(id="e_bridge_approach", start="n_sq_south", end="n_bridge_n", kind="footpath"),
        NetworkLink(id="e_bridge_span", start="n_bridge_n", end="n_bridge_s", kind="bridge", width_m=4.6),
        NetworkLink(id="e_cottage", start="n_bridge_s", end="n_cottage", kind="footpath"),
        NetworkLink(id="e_boathouse", start="n_cottage", end="n_boathouse", kind="footpath"),
        NetworkLink(id="e_park_west", start="n_bridge_s", end="n_park_west", kind="footpath"),
        NetworkLink(id="e_bandstand", start="n_park_west", end="n_bandstand", kind="footpath"),
    ]

    entries = [
        _building_spec(
            bldg_id="clock_tower",
            label="Clock Tower",
            kind="landmark",
            zone="civic",
            x=0.0,
            z=-2.0,
            size_m=(4.0, 14.0, 4.0),
            yaw_deg=0.0,
            door_world=(0.0, 0.0, 0.0),
            approach_node=node_by_id["n_clock"],
            etch_name="clock tower",
            variant="",
            generator_type="clock_tower",
            model_scale=0.64,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-clock-tower",
                "urn:strata:concept:clock_tower",
                "#d7cbb8",
                "#46515c",
                "#6c5642",
                "spire",
                False,
                False,
                "Central town landmark hosting Turn the Day.",
                "turn-the-day",
            ),
        ),
        _building_spec(
            bldg_id="house_42",
            label="42 Market Row",
            kind="terraced_house",
            zone="residential",
            x=-16.0,
            z=-12.0,
            size_m=(6.4, 7.2, 7.6),
            yaw_deg=0.0,
            door_world=(-16.0, 0.0, -8.2),
            approach_node=node_by_id["n_h42"],
            etch_name="townhouse",
            variant="",
            generator_type="townhouse",
            model_scale=0.78,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            part_materials={"walls": "brick material", "roof": "slate"},
            meta=(
                "urn:strata:instance:bldg-house-42",
                "urn:strata:concept:terraced_house",
                "#d9b29a",
                "#7f4332",
                "#ede7da",
                "gable",
                True,
                True,
                "Terraced home with a hallway, kitchen, articulated drawer cabinet, and six forks.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="house_43",
            label="43 Market Row",
            kind="terraced_house",
            zone="residential",
            x=-9.6,
            z=-12.0,
            size_m=(6.4, 7.2, 7.6),
            yaw_deg=0.0,
            door_world=(-9.6, 0.0, -8.2),
            approach_node=node_by_id["n_h43"],
            etch_name="house",
            variant="town",
            generator_type="house",
            model_scale=0.84,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            part_materials={"walls": "plaster", "roof": "slate"},
            meta=(
                "urn:strata:instance:bldg-house-43",
                "urn:strata:concept:terraced_house",
                "#c8d0be",
                "#5f4a3f",
                "#f0ebe0",
                "gable",
                True,
                True,
                "Neighbouring terraced home with an interchangeable cabinet and known empty drawer.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="school",
            label="Market School",
            kind="civic",
            zone="civic",
            x=2.0,
            z=-16.5,
            size_m=(11.0, 6.8, 7.4),
            yaw_deg=0.0,
            door_world=(2.0, 0.0, -12.8),
            approach_node=node_by_id["n_school"],
            etch_name="school",
            variant="town",
            generator_type="school",
            model_scale=0.84,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-school",
                "urn:strata:concept:school",
                "#c68f6f",
                "#484f59",
                "#f3efe6",
                "hip",
                False,
                False,
                "Exterior school hall completing the north edge of the square.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="post_office",
            label="Post Office",
            kind="civic",
            zone="civic",
            x=15.5,
            z=-13.5,
            size_m=(7.6, 6.4, 7.0),
            yaw_deg=0.0,
            door_world=(15.5, 0.0, -10.0),
            approach_node=node_by_id["n_post"],
            etch_name="post office",
            variant="town",
            generator_type="post_office",
            model_scale=0.72,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-post-office",
                "urn:strata:concept:post_office",
                "#d7cab4",
                "#6f3f34",
                "#9c2f29",
                "hip",
                False,
                False,
                "Sorting office linked to Post Island.",
                "post-island",
            ),
        ),
        _building_spec(
            bldg_id="bakery",
            label="Corner Bakery",
            kind="shop",
            zone="commercial",
            x=-19.0,
            z=0.0,
            size_m=(7.2, 5.8, 6.8),
            yaw_deg=90.0,
            door_world=(-15.6, 0.0, 0.0),
            approach_node=node_by_id["n_bakery"],
            etch_name="bakery",
            variant="",
            generator_type="bakery",
            model_scale=0.82,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-bakery",
                "urn:strata:concept:bakery",
                "#e4cda8",
                "#8d5536",
                "#5b412e",
                "gable",
                True,
                True,
                "Warm corner bakery sharing its floorplan with Turn the Day and Cube Cakes.",
                "cube-cakes",
            ),
        ),
        _building_spec(
            bldg_id="library",
            label="Town Library",
            kind="civic",
            zone="civic",
            x=18.5,
            z=-1.0,
            size_m=(7.4, 6.6, 7.2),
            yaw_deg=-90.0,
            door_world=(14.9, 0.0, -1.0),
            approach_node=node_by_id["n_library"],
            etch_name="library",
            variant="town",
            generator_type="library",
            model_scale=0.63,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-library",
                "urn:strata:concept:library",
                "#c5cbd4",
                "#46515c",
                "#edeae3",
                "flat",
                False,
                False,
                "Quiet stone library on the east side of the cobble square.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="potion_shop",
            label="Bramble's Potion Shop",
            kind="shop",
            zone="commercial",
            x=-12.0,
            z=12.6,
            size_m=(7.0, 6.0, 6.0),
            yaw_deg=180.0,
            door_world=(-12.0, 0.0, 9.6),
            approach_node=node_by_id["n_potion"],
            etch_name="potion shop",
            variant="",
            generator_type="potion_shop",
            model_scale=0.79,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            meta=(
                "urn:strata:instance:bldg-potion-shop",
                "urn:strata:concept:shop",
                "#6f5a7e",
                "#3e3552",
                "#e2c68f",
                "gable",
                True,
                True,
                "Enter to peek inside or launch the standalone Potion Shop game.",
                "potion-shop",
            ),
        ),
        _building_spec(
            bldg_id="cottage_1",
            label="Meadow Cottage",
            kind="cottage",
            zone="residential",
            x=10.5,
            z=25.5,
            size_m=(6.8, 5.2, 6.0),
            yaw_deg=180.0,
            door_world=(10.5, 0.0, 22.5),
            approach_node=node_by_id["n_cottage"],
            etch_name="cottage",
            variant="town",
            generator_type="cottage",
            model_scale=0.83,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="riverside_park",
            part_materials={"walls": "sandstone", "roof": "thatch"},
            meta=(
                "urn:strata:instance:bldg-cottage-1",
                "urn:strata:concept:cottage",
                "#ebe1cd",
                "#9a7d4c",
                "#5b6e52",
                "hip",
                True,
                False,
                "Cross the stone bridge to inspect an unpopulated house (`contents_known = false`).",
                None,
            ),
        ),
        _building_spec(
            bldg_id="market_stall",
            label="Market Stall",
            kind="shop",
            zone="commercial",
            x=6.8,
            z=-6.2,
            size_m=(3.3, 2.4, 3.0),
            yaw_deg=0.0,
            door_world=(6.8, 0.0, -4.7),
            approach_node=node_by_id["n_stall"],
            etch_name="market stall",
            variant="",
            generator_type="market_stall",
            model_scale=0.90,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="market_square",
            part_colours={"awning": "#c95b3c"},
            meta=(
                "urn:strata:instance:bldg-market-stall",
                "urn:strata:concept:market_stall",
                "#c79d6c",
                "#c95b3c",
                "#7a5233",
                "flat",
                False,
                False,
                "Striped-awning stall on the cobble square.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="theatre",
            label="Market Theatre",
            kind="civic",
            zone="civic",
            x=34.0,
            z=-12.5,
            size_m=(9.0, 7.8, 7.4),
            yaw_deg=0.0,
            door_world=(34.0, 0.0, -8.8),
            approach_node=node_by_id["n_theatre"],
            etch_name="theatre",
            variant="",
            generator_type="theatre",
            model_scale=0.62,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="east_quarter",
            meta=(
                "urn:strata:instance:bldg-theatre",
                "urn:strata:concept:theatre",
                "#9c3b34",
                "#3e3f4b",
                "#e2c98d",
                "hip",
                True,
                True,
                "Enter the foyer and auditorium or launch The Silly Theatre.",
                "silly-theatre",
            ),
        ),
        _building_spec(
            bldg_id="house_44",
            label="44 East Terrace",
            kind="terraced_house",
            zone="residential",
            x=43.5,
            z=-12.5,
            size_m=(5.4, 7.8, 7.6),
            yaw_deg=0.0,
            door_world=(43.5, 0.0, -8.7),
            approach_node=node_by_id["n_h44"],
            etch_name="terrace house",
            variant="",
            generator_type="terrace_house",
            model_scale=0.84,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="east_quarter",
            part_materials={"walls": "limestone", "roof": "terracotta"},
            meta=(
                "urn:strata:instance:bldg-house-44",
                "urn:strata:concept:terraced_house",
                "#ded6c4",
                "#b45f3f",
                "#4f5954",
                "gable",
                False,
                False,
                "Limestone terrace house demonstrating live Etch material overrides.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="house_45",
            label="45 East Terrace",
            kind="terraced_house",
            zone="residential",
            x=49.0,
            z=-12.5,
            size_m=(5.4, 7.8, 7.6),
            yaw_deg=0.0,
            door_world=(49.0, 0.0, -8.7),
            approach_node=node_by_id["n_h45"],
            etch_name="terrace house",
            variant="",
            generator_type="terrace_house",
            model_scale=0.84,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="east_quarter",
            part_colours={"walls": "#d9b29a"},
            part_materials={"walls": "sandstone", "roof": "slate"},
            meta=(
                "urn:strata:instance:bldg-house-45",
                "urn:strata:concept:terraced_house",
                "#d9b29a",
                "#4a5159",
                "#f2ece0",
                "gable",
                False,
                False,
                "Sandstone terrace house styled with live Etch colour and material overrides.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="freight_depot",
            label="Freight Depot",
            kind="civic",
            zone="commercial",
            x=40.0,
            z=12.6,
            size_m=(9.8, 6.5, 6.0),
            yaw_deg=180.0,
            door_world=(40.0, 0.0, 9.6),
            approach_node=node_by_id["n_depot"],
            etch_name="station",
            variant="town",
            generator_type="station",
            model_scale=0.68,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="east_quarter",
            meta=(
                "urn:strata:instance:bldg-freight-depot",
                "urn:strata:concept:station",
                "#a45335",
                "#767b80",
                "#dfd4c0",
                "gable",
                False,
                False,
                "Loading bay and station yard linked to Freight Shift.",
                "freight-shift",
            ),
        ),
        _building_spec(
            bldg_id="boathouse",
            label="River Boathouse",
            kind="civic",
            zone="park",
            x=30.5,
            z=25.2,
            size_m=(6.2, 5.0, 6.6),
            yaw_deg=180.0,
            door_world=(30.5, 0.0, 21.9),
            approach_node=node_by_id["n_boathouse"],
            etch_name="boathouse",
            variant="",
            generator_type="boathouse",
            model_scale=0.78,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="riverside_park",
            meta=(
                "urn:strata:instance:bldg-boathouse",
                "urn:strata:concept:boathouse",
                "#6d8898",
                "#4d5962",
                "#ede5d7",
                "gable",
                False,
                False,
                "River landing earmarked for The Ferry.",
                None,
            ),
        ),
        _building_spec(
            bldg_id="bandstand",
            label="Hedge Bandstand",
            kind="civic",
            zone="park",
            x=-12.0,
            z=31.0,
            size_m=(5.2, 5.5, 5.6),
            yaw_deg=180.0,
            door_world=(-12.0, 0.0, 28.2),
            approach_node=node_by_id["n_bandstand"],
            etch_name="bandstand",
            variant="",
            generator_type="bandstand",
            model_scale=0.78,
            bldg_seed=bldg_rng.randint(1, 9999),
            complexity=tier,
            district="riverside_park",
            meta=(
                "urn:strata:instance:bldg-bandstand",
                "urn:strata:concept:bandstand",
                "#e6e0d2",
                "#4c685e",
                "#5c4a39",
                "spire",
                False,
                False,
                "Hedge-garden bandstand linked to The Treasure Maze.",
                "treasure-maze",
            ),
        ),
    ]

    plots = [entry[0] for entry in entries]
    buildings = [entry[1] for entry in entries]
    places = {entry[2].id: entry[2] for entry in entries}
    buildings_meta = {entry[1].id: entry[3] for entry in entries}

    # Tier-gated streetscape fixtures driven by `strata_python.model3d.params.ComplexityTier`.
    fixtures: list[PlacedFixture] = [
        _fixture("lamp_sq_w", "lamp", -5.5, 2.2, tier),
        _fixture("lamp_sq_e", "lamp", 5.5, 2.2, tier),
        _fixture("fountain_sq", "fountain", 0.0, 2.0, tier),
        _fixture("postbox_1", "postbox", 10.8, -8.2, tier),
        _fixture("tree_nw", "tree", -24.5, -10.0, tier, scale=1.1, etch_name="deciduous tree", variant="oak"),
        _fixture("tree_ne", "tree", 25.0, -10.5, tier, scale=1.15, etch_name="deciduous tree", variant="birch"),
        _fixture("hedgerow_band_w", "hedgerow", -16.5, 31.0, tier, yaw_deg=90.0),
        _fixture("hedgerow_band_e", "hedgerow", -7.5, 31.0, tier, yaw_deg=90.0),
    ]
    if tier >= 2:
        fixtures.extend(
            [
                _fixture("lamp_h42", "lamp", -14.0, -5.5, tier),
                _fixture("lamp_road_w", "lamp", -10.0, 8.8, tier),
                _fixture("lamp_bridge", "lamp", -3.2, 15.8, tier),
                _fixture("lamp_park", "lamp", 4.0, 22.0, tier),
                _fixture("lamp_east_plaza", "lamp", 39.0, -4.5, tier),
                _fixture("lamp_depot", "lamp", 34.0, 9.2, tier),
                _fixture("tree_sw", "tree", -22.5, 12.0, tier, scale=1.15, etch_name="deciduous tree", variant="apple"),
                _fixture("tree_se", "tree", 16.5, 12.5, tier, scale=1.15, etch_name="evergreen tree", variant="spruce"),
                _fixture("bush_sq_w", "bush", -8.8, 3.6, tier, etch_name="bush", variant="flowering"),
                _fixture("bush_sq_e", "bush", 8.8, 3.6, tier, etch_name="bush", variant="berry"),
                _fixture("hedgerow_band_sw", "hedgerow", -14.0, 35.0, tier),
                _fixture("hedgerow_band_se", "hedgerow", -10.0, 35.0, tier),
            ]
        )
    if tier >= 3:
        fixtures.extend(
            [
                _fixture("bench_sq_w", "bench", -6.2, -1.5, tier, yaw_deg=90.0),
                _fixture("bench_sq_e", "bench", 6.2, -1.5, tier, yaw_deg=-90.0),
                _fixture("bench_park", "bench", -6.0, 24.0, tier),
                _fixture("bench_east", "bench", 39.0, -0.5, tier),
                _fixture(
                    "tree_park_w", "tree", -14.5, 25.5, tier, scale=1.15, etch_name="deciduous tree", variant="willow"
                ),
                _fixture(
                    "tree_park_e", "tree", 22.0, 25.0, tier, scale=1.05, etch_name="deciduous tree", variant="poplar"
                ),
                _fixture(
                    "tree_east_n", "tree", 28.0, -14.5, tier, scale=1.1, etch_name="deciduous tree", variant="oak"
                ),
                _fixture("bush_cottage", "bush", 6.2, 23.6, tier, etch_name="bush", variant="flowering"),
                _fixture("bush_park", "bush", -10.5, 24.5, tier, etch_name="bush", variant=""),
            ]
        )
    if tier >= 4:
        fixtures.extend(
            [
                _fixture("bollard_sq_nw", "bollard", -7.5, 4.2, tier),
                _fixture("bollard_sq_ne", "bollard", 7.5, 4.2, tier),
                _fixture("bollard_bridge_w", "bollard", -2.8, 15.6, tier),
                _fixture("bollard_bridge_e", "bollard", 2.8, 15.6, tier),
                _fixture("bench_park_e", "bench", 6.0, 24.0, tier),
                _fixture("bush_school_w", "bush", -4.8, -14.0, tier, etch_name="bush", variant="berry"),
            ]
        )
    if tier >= 5:
        fixtures.extend(
            [
                _fixture(
                    "tree_edge_w",
                    "tree",
                    round(-24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    round(24.5 + fixture_rng.uniform(-0.4, 0.4), 2),
                    tier,
                    scale=1.1,
                    etch_name="deciduous tree",
                    variant="oak",
                ),
                _fixture(
                    "tree_edge_e",
                    "tree",
                    round(24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    round(24.5 + fixture_rng.uniform(-0.4, 0.4), 2),
                    tier,
                    scale=1.1,
                    etch_name="evergreen tree",
                    variant="spruce",
                ),
                _fixture(
                    "lamp_corner_nw",
                    "lamp",
                    round(-24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    round(-24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    tier,
                ),
                _fixture(
                    "lamp_corner_ne",
                    "lamp",
                    round(24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    round(-24.0 + fixture_rng.uniform(-0.4, 0.4), 2),
                    tier,
                ),
            ]
        )

    town = TownDocument(
        id=WORLD_ID,
        name="Market Town",
        seed=seed,
        style_region="market_town",
        grid=TownGrid(tile_m=4.0, width_tiles=28, depth_tiles=20, chunk_size=8, patches=patches),
        network=TownNetwork(nodes=nodes, links=links),
        plots=plots,
        buildings=buildings,
        fixtures=fixtures,
        places=places,
        environment=TownEnvironment(
            default_look="lamplit",
            overview_camera_pos=(0.0, 34.0, 52.0),
            overview_camera_look_at=(6.0, 0.8, 2.0),
        ),
    )
    chunks = town.chunks(DEFAULT_CHUNK_SIZE_M)

    return WorldDistrictSlice(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        name="Market Town",
        seed=seed,
        complexity=tier,
        complexity_name=COMPLEXITY_NAMES[tier],
        width_m=112.0,
        depth_m=80.0,
        chunk_size_m=DEFAULT_CHUNK_SIZE_M,
        town=town,
        buildings_meta=buildings_meta,
        fixture_hints={k: v.model_copy(deep=True) for k, v in _FIXTURE_HINTS.items()},
        chunks=chunks,
        districts=_build_districts(town, buildings_meta, DEFAULT_CHUNK_SIZE_M),
    )


def _build_districts(
    town: TownDocument, buildings_meta: dict[str, WorldBuildingMeta], chunk_size_m: float
) -> list[WorldDistrictSummary]:
    out: list[WorldDistrictSummary] = []
    for district_id, name, summary in _DISTRICT_DEFS:
        member_bldgs = [b for b in town.buildings if buildings_meta[b.id].district == district_id]
        if not member_bldgs:
            continue
        coords = sorted({(math.floor(b.x / chunk_size_m), math.floor(b.z / chunk_size_m)) for b in member_bldgs})
        cx = round(sum(b.x for b in member_bldgs) / len(member_bldgs), 2)
        cz = round(sum(b.z for b in member_bldgs) / len(member_bldgs), 2)
        out.append(
            WorldDistrictSummary(
                id=district_id,
                name=name,
                summary=summary,
                center_x=cx,
                center_z=cz,
                chunk_coords=coords,
                building_ids=[b.id for b in member_bldgs],
            )
        )
    return out


def _interior_from_floorplan(
    fp: FloorplanDocument,
) -> tuple[list[WorldRoom], list[WorldWallSegment], list[OpeningBox], list[DoorwaySpec]]:
    rooms = [
        WorldRoom(
            id=r.id,
            concept_id=r.concept_id,
            name=r.name,
            x=r.x,
            z=r.z,
            width_m=r.width_m,
            depth_m=r.depth_m,
            floor_colour=r.floor_colour,
            wall_colour=r.wall_colour,
        )
        for r in fp.rooms
    ]
    walls = [
        WorldWallSegment(
            id=b.id,
            x=b.x,
            y=b.y,
            z=b.z,
            width_m=b.width_m,
            height_m=b.height_m,
            depth_m=b.depth_m,
            colour=b.colour,
            is_lintel=b.is_lintel,
            is_sill=b.is_sill,
        )
        for b in fp.wall_boxes()
    ]
    return rooms, walls, fp.opening_boxes(), fp.doorways()


class _Piece(ApiModel):
    """What any piece of a shared shop says of its Etch model. Without `etch` it is drawn as plain shapes."""

    etch: str | None = None
    variant: str = ""
    scale: float = 1.0
    turn: float = 0.0
    material: str = ""

    def asset(self) -> AssetRef | None:
        return AssetRef(etch_name=self.etch, variant=self.variant) if self.etch else None

    def hint(self, colour: str = "") -> WorldAssetHint:
        return WorldAssetHint(model_scale=self.scale, yaw_deg=self.turn, colour=colour, material=self.material)


class _ShopFixture(_Piece):
    """A piece of a shared shop that stays put, standing on `at` (x, floor, z)."""

    id: str
    instance: str
    concept: str
    name: str
    kind: Literal["counter", "shelf", "oven", "cauldron_bench"]
    at: Vec3
    size: Vec3
    colour: str
    trim: str
    tiers: list[float] = Field(default_factory=list[float])


class _Ware(_Piece):
    """Something standing on a fixture or floor inside a shared shop. Market World lists those with a name."""

    id: str | None = None
    label: str | None = None
    concept: str = "bread"
    kind: str = ""
    shape: Literal["fork", "mug", "bottle", "loaf", "box"] = "loaf"
    on: str
    at: Vec3
    size: Vec3
    colour: str


class _ShopPlan(ApiModel):
    name: str
    size: Vec3
    floor: str
    wall: str
    fixtures: list[_ShopFixture]
    wares: list[_Ware]


def _shop_fixtures(pieces: list[_ShopFixture], room_id: str) -> list[WorldFixture]:
    return [
        WorldFixture(
            id=piece.id,
            instance_id=f"urn:strata:instance:{piece.instance}",
            concept_id=f"urn:strata:concept:{piece.concept}",
            name=piece.name,
            room_id=room_id,
            kind=piece.kind,
            x=piece.at[0],
            y=round(piece.at[1] + piece.size[1] / 2, 2),
            z=piece.at[2],
            width_m=piece.size[0],
            height_m=piece.size[1],
            depth_m=piece.size[2],
            colour=piece.colour,
            trim_colour=piece.trim,
            tiers=list(piece.tiers),
            asset=piece.asset(),
            asset_hint=WorldAssetHint(model_scale=piece.scale, yaw_deg=piece.turn),
        )
        for piece in pieces
    ]


def _shop_items(
    wares: list[_Ware], pieces: dict[str, _ShopFixture], room_id: str, default_shape: Literal["loaf", "bottle", "box"]
) -> list[WorldItemInstance]:
    items: list[WorldItemInstance] = []
    for ware in wares:
        if ware.label is None or ware.id is None:
            continue
        if ware.on == "floor":
            parent_id: str | None = None
            local_pos: Vec3 = (
                round(ware.at[0], 3),
                round(ware.at[1] + ware.size[1] / 2, 3),
                round(ware.at[2], 3),
            )
        else:
            under = pieces[ware.on]
            parent_id = f"urn:strata:instance:{under.instance}"
            local_pos = (
                round(ware.at[0] - under.at[0], 3),
                round(ware.at[1] + ware.size[1] / 2 - under.at[1] - under.size[1] / 2 + 0.01, 3),
                round(ware.at[2] - under.at[2], 3),
            )
        items.append(
            WorldItemInstance(
                instance_id=f"urn:strata:instance:{ware.id}",
                concept_id=f"urn:strata:concept:{ware.concept}",
                name=ware.label,
                room_id=room_id,
                parent_instance_id=parent_id,
                relation="ontop",
                local_pos=local_pos,
                size=ware.size,
                colour=ware.colour,
                shape=ware.shape if "shape" in ware.model_fields_set else default_shape,
                asset=ware.asset(),
                asset_hint=ware.hint(colour=ware.colour if ware.kind in {"bottle", "book"} else ""),
            )
        )
    return items


def _bakery_interior() -> WorldInteriorPayload:
    """The one bakery, from `bakery.json`, which Turn the Day and Cube Cakes draw from as well."""
    plan = _ShopPlan.model_validate_json((Path(__file__).parent / "bakery.json").read_text(encoding="utf-8"))
    width, height, depth = plan.size
    pieces = {piece.id: piece for piece in plan.fixtures}
    fixtures = _shop_fixtures(plan.fixtures, "bakery_floor")
    items = _shop_items(plan.wares, pieces, "bakery_floor", "loaf")
    bakery_fp = rectangular_floorplan(
        plan_id="bakery",
        name=plan.name,
        width_m=width,
        depth_m=depth,
        height_m=height,
        wall_colour=plan.wall,
        rooms=[
            RoomSpec(
                id="bakery_floor",
                concept_id="urn:strata:concept:bakery",
                name="Bakery Floor",
                x=0.0,
                z=0.0,
                width_m=width,
                depth_m=depth,
                floor_colour=plan.floor,
                wall_colour=plan.wall,
            )
        ],
        front_windows=(-2.0, 2.0),
        side_windows=(0.0,),
        spawn_pos=(0.0, 1.55, 2.3),
    )
    rooms, walls, openings, doorways = _interior_from_floorplan(bakery_fp)
    return WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="bakery",
        building_instance_id="urn:strata:instance:bldg-bakery",
        name=plan.name,
        width_m=width,
        depth_m=depth,
        height_m=height,
        contents_known=True,
        exit_door_pos=bakery_fp.exit_door_pos,
        spawn_pos=bakery_fp.spawn_pos,
        spawn_yaw_deg=bakery_fp.spawn_yaw_deg,
        rooms=rooms,
        walls=walls,
        fixtures=fixtures,
        items=items,
        floorplan=bakery_fp,
        openings=openings,
        doorways=doorways,
        game_slug="cube-cakes",
        notes="Warm morning bakery across from the Clock Tower, shared with Turn the Day and Cube Cakes.",
    )


def _potion_shop_interior() -> WorldInteriorPayload:
    """The one Bramble's Potion Shop, from `potion_shop.json`, shared with Potion Shop and Turn the Day."""
    plan = _ShopPlan.model_validate_json((Path(__file__).parent / "potion_shop.json").read_text(encoding="utf-8"))
    width, height, depth = plan.size
    pieces = {piece.id: piece for piece in plan.fixtures}
    fixtures = _shop_fixtures(plan.fixtures, "shop_floor")
    items = _shop_items(plan.wares, pieces, "shop_floor", "bottle")
    potion_fp = rectangular_floorplan(
        plan_id="potion_shop",
        name=plan.name,
        width_m=width,
        depth_m=depth,
        height_m=height,
        wall_colour=plan.wall,
        rooms=[
            RoomSpec(
                id="shop_floor",
                concept_id="urn:strata:concept:shop",
                name="Shop Floor",
                x=0.0,
                z=0.0,
                width_m=width,
                depth_m=depth,
                floor_colour=plan.floor,
                wall_colour=plan.wall,
            )
        ],
        front_windows=(-2.1, 2.1),
        side_windows=(0.0,),
        spawn_pos=(0.0, 1.55, 2.0),
    )
    rooms, walls, openings, doorways = _interior_from_floorplan(potion_fp)
    return WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="potion_shop",
        building_instance_id="urn:strata:instance:bldg-potion-shop",
        name=plan.name,
        width_m=width,
        depth_m=depth,
        height_m=height,
        contents_known=True,
        exit_door_pos=potion_fp.exit_door_pos,
        spawn_pos=potion_fp.spawn_pos,
        spawn_yaw_deg=potion_fp.spawn_yaw_deg,
        rooms=rooms,
        walls=walls,
        floorplan=potion_fp,
        openings=openings,
        doorways=doorways,
        fixtures=fixtures,
        items=items,
        game_slug="potion-shop",
        notes="Shared Potion Shop interior from potion_shop.json; launch Potion Shop for the full game.",
    )


def _build_interiors() -> dict[str, WorldInteriorPayload]:
    h42_forks = [
        WorldItemInstance(
            instance_id=f"urn:strata:instance:fork-{7841 + i}",
            concept_id="urn:strata:concept:fork",
            name=f"Stainless Fork #{i + 1}",
            room_id="kitchen",
            parent_instance_id="urn:strata:instance:drawer-4201",
            relation="inside",
            local_pos=(-0.25 + i * 0.10, 0.22, 0.0),
            size=(0.03, 0.02, 0.18),
            colour="#c6ced6",
            shape="fork",
        )
        for i in range(6)
    ]

    h42_fp = rectangular_floorplan(
        plan_id="house_42",
        name="42 Market Row",
        width_m=6.4,
        depth_m=7.6,
        height_m=3.0,
        wall_colour="#efe7da",
        split_z=0.0,
        rooms=[
            RoomSpec(
                id="hallway",
                concept_id="urn:strata:concept:hallway",
                name="Hallway",
                x=0.0,
                z=1.9,
                width_m=6.4,
                depth_m=3.8,
                floor_colour="#b99e7e",
                wall_colour="#efe7da",
            ),
            RoomSpec(
                id="kitchen",
                concept_id="urn:strata:concept:kitchen",
                name="Kitchen",
                x=0.0,
                z=-1.9,
                width_m=6.4,
                depth_m=3.8,
                floor_colour="#d7d2c6",
                wall_colour="#e5e9e2",
            ),
        ],
        front_windows=(-1.9, 1.9),
        back_windows=(0.0,),
        side_windows=(-1.9, 1.9),
        spawn_pos=(0.0, 1.55, 2.7),
    )
    h42_rooms, h42_walls, h42_openings, h42_doorways = _interior_from_floorplan(h42_fp)
    house_42 = WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="house_42",
        building_instance_id="urn:strata:instance:bldg-house-42",
        name="42 Market Row",
        width_m=6.4,
        depth_m=7.6,
        height_m=3.0,
        contents_known=True,
        exit_door_pos=h42_fp.exit_door_pos,
        spawn_pos=h42_fp.spawn_pos,
        spawn_yaw_deg=h42_fp.spawn_yaw_deg,
        rooms=h42_rooms,
        walls=h42_walls,
        floorplan=h42_fp,
        openings=h42_openings,
        doorways=h42_doorways,
        fixtures=[
            WorldFixture(
                id="cabinet_4201",
                instance_id="urn:strata:instance:cabinet-4201",
                concept_id="urn:strata:concept:cabinet",
                name="Oak Cutlery Cabinet",
                room_id="kitchen",
                kind="cabinet",
                x=0.0,
                y=0.45,
                z=-3.25,
                width_m=0.90,
                height_m=0.90,
                depth_m=0.60,
                colour="#9e764e",
                trim_colour="#ded7ca",
                drawer_instance_id="urn:strata:instance:drawer-4201",
                drawer_concept_id="urn:strata:concept:drawer",
                joint=WorldJointBinding(
                    joint_id="drawer_4201_slide",
                    kind="prismatic",
                    axis=(0.0, 0.0, 1.0),
                    lower_limit=0.0,
                    upper_limit=0.35,
                    default_openness=0.4,
                ),
                usable_volume=WorldUsableVolume(center=(0.0, 0.24, 0.0), size=(0.76, 0.16, 0.46)),
                contents_known=True,
            ),
            WorldFixture(
                id="counter_4201",
                instance_id="urn:strata:instance:counter-4201",
                concept_id="urn:strata:concept:counter",
                name="Side Counter",
                room_id="kitchen",
                kind="counter",
                x=1.55,
                y=0.45,
                z=-3.25,
                width_m=2.0,
                height_m=0.90,
                depth_m=0.60,
                colour="#7b8783",
                trim_colour="#f0ebe2",
            ),
            WorldFixture(
                id="table_4201",
                instance_id="urn:strata:instance:table-4201",
                concept_id="urn:strata:concept:table",
                name="Kitchen Table",
                room_id="kitchen",
                kind="table",
                x=-1.65,
                y=0.38,
                z=-1.6,
                width_m=1.4,
                height_m=0.76,
                depth_m=0.9,
                colour="#a57d56",
                trim_colour="#755336",
                asset=AssetRef(etch_name="table"),
                asset_hint=WorldAssetHint(model_scale=0.75, supports_lod=False),
            ),
        ],
        items=[
            *h42_forks,
            WorldItemInstance(
                instance_id="urn:strata:instance:mug-7850",
                concept_id="urn:strata:concept:mug",
                name="Ceramic Mug",
                room_id="kitchen",
                parent_instance_id="urn:strata:instance:table-4201",
                relation="ontop",
                local_pos=(0.25, 0.44, 0.05),
                size=(0.10, 0.12, 0.10),
                colour="#c46d4c",
                shape="mug",
                asset=AssetRef(etch_name="cup"),
                asset_hint=WorldAssetHint(model_scale=1.0, supports_lod=True),
            ),
        ],
        notes="Six stainless forks sit inside drawer-4201 (limits 0.00-0.35 m; 40% open = 0.14 m).",
    )

    h43_fp = rectangular_floorplan(
        plan_id="house_43",
        name="43 Market Row",
        width_m=6.4,
        depth_m=7.6,
        height_m=3.0,
        wall_colour="#eef0e8",
        split_z=0.0,
        rooms=[
            RoomSpec(
                id="hallway",
                concept_id="urn:strata:concept:hallway",
                name="Hallway",
                x=0.0,
                z=1.9,
                width_m=6.4,
                depth_m=3.8,
                floor_colour="#b7a489",
                wall_colour="#eef0e8",
            ),
            RoomSpec(
                id="kitchen",
                concept_id="urn:strata:concept:kitchen",
                name="Kitchen",
                x=0.0,
                z=-1.9,
                width_m=6.4,
                depth_m=3.8,
                floor_colour="#cfd5cc",
                wall_colour="#e5eae2",
            ),
        ],
        front_windows=(-1.9, 1.9),
        back_windows=(0.0,),
        side_windows=(-1.9, 1.9),
        spawn_pos=(0.0, 1.55, 2.7),
    )
    h43_rooms, h43_walls, h43_openings, h43_doorways = _interior_from_floorplan(h43_fp)
    house_43 = WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="house_43",
        building_instance_id="urn:strata:instance:bldg-house-43",
        name="43 Market Row",
        width_m=6.4,
        depth_m=7.6,
        height_m=3.0,
        contents_known=True,
        exit_door_pos=h43_fp.exit_door_pos,
        spawn_pos=h43_fp.spawn_pos,
        spawn_yaw_deg=h43_fp.spawn_yaw_deg,
        rooms=h43_rooms,
        walls=h43_walls,
        floorplan=h43_fp,
        openings=h43_openings,
        doorways=h43_doorways,
        fixtures=[
            WorldFixture(
                id="cabinet_4301",
                instance_id="urn:strata:instance:cabinet-4301",
                concept_id="urn:strata:concept:cabinet",
                name="Painted Cutlery Cabinet",
                room_id="kitchen",
                kind="cabinet",
                x=0.0,
                y=0.45,
                z=-3.25,
                width_m=0.80,
                height_m=0.90,
                depth_m=0.56,
                colour="#5d7868",
                trim_colour="#ebe7dc",
                drawer_instance_id="urn:strata:instance:drawer-4301",
                drawer_concept_id="urn:strata:concept:drawer",
                joint=WorldJointBinding(
                    joint_id="drawer_4301_slide",
                    kind="prismatic",
                    axis=(0.0, 0.0, 1.0),
                    lower_limit=0.0,
                    upper_limit=0.28,
                    default_openness=0.0,
                ),
                usable_volume=WorldUsableVolume(center=(0.0, 0.24, 0.0), size=(0.66, 0.16, 0.42)),
                contents_known=True,
            ),
        ],
        items=[],
        notes="Known empty drawer (0 items, shorter 0.28 m rail) ready as the Milestone 1 fork-move destination.",
    )

    potion_shop = _potion_shop_interior()

    bakery = _bakery_interior()

    cottage_fp = rectangular_floorplan(
        plan_id="cottage_1",
        name="Meadow Cottage",
        width_m=6.8,
        depth_m=6.0,
        height_m=2.8,
        wall_colour="#ebe5d9",
        split_z=0.0,
        rooms=[
            RoomSpec(
                id="hallway",
                concept_id="urn:strata:concept:hallway",
                name="Hallway",
                x=0.0,
                z=1.5,
                width_m=6.8,
                depth_m=3.0,
                floor_colour="#b9a98d",
                wall_colour="#ebe5d9",
            ),
            RoomSpec(
                id="main_room",
                concept_id="urn:strata:concept:living_room",
                name="Main Room",
                x=0.0,
                z=-1.5,
                width_m=6.8,
                depth_m=3.0,
                floor_colour="#c5b496",
                wall_colour="#ebe5d9",
            ),
        ],
        front_windows=(-2.0, 2.0),
        back_windows=(0.0,),
        window_height_m=1.0,
        window_sill_m=0.85,
        spawn_pos=(0.0, 1.55, 2.0),
    )
    cottage_rooms, cottage_walls, cottage_openings, cottage_doorways = _interior_from_floorplan(cottage_fp)
    cottage_1 = WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="cottage_1",
        building_instance_id="urn:strata:instance:bldg-cottage-1",
        name="Meadow Cottage",
        width_m=6.8,
        depth_m=6.0,
        height_m=2.8,
        contents_known=False,
        exit_door_pos=cottage_fp.exit_door_pos,
        spawn_pos=cottage_fp.spawn_pos,
        spawn_yaw_deg=cottage_fp.spawn_yaw_deg,
        rooms=cottage_rooms,
        walls=cottage_walls,
        floorplan=cottage_fp,
        openings=cottage_openings,
        doorways=cottage_doorways,
        fixtures=[],
        items=[],
        notes="Unpopulated building shell: contents are unknown (distinct from an empty room).",
    )

    theatre_fp = rectangular_floorplan(
        plan_id="theatre",
        name="Market Theatre",
        width_m=9.0,
        depth_m=7.4,
        height_m=3.6,
        wall_colour="#6b2e2d",
        split_z=0.0,
        rooms=[
            RoomSpec(
                id="foyer",
                concept_id="urn:strata:concept:foyer",
                name="Foyer",
                x=0.0,
                z=1.85,
                width_m=9.0,
                depth_m=3.7,
                floor_colour="#7d5f47",
                wall_colour="#8d3f3c",
            ),
            RoomSpec(
                id="auditorium",
                concept_id="urn:strata:concept:theatre",
                name="Auditorium & Stage",
                x=0.0,
                z=-1.85,
                width_m=9.0,
                depth_m=3.7,
                floor_colour="#5a2e32",
                wall_colour="#6b2e2d",
            ),
        ],
        front_windows=(-2.8, 2.8),
        side_windows=(-1.8, 1.8),
        spawn_pos=(0.0, 1.55, 2.6),
    )
    theatre_rooms, theatre_walls, theatre_openings, theatre_doorways = _interior_from_floorplan(theatre_fp)
    theatre = WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="theatre",
        building_instance_id="urn:strata:instance:bldg-theatre",
        name="Market Theatre",
        width_m=9.0,
        depth_m=7.4,
        height_m=3.6,
        contents_known=True,
        exit_door_pos=theatre_fp.exit_door_pos,
        spawn_pos=theatre_fp.spawn_pos,
        spawn_yaw_deg=theatre_fp.spawn_yaw_deg,
        rooms=theatre_rooms,
        walls=theatre_walls,
        floorplan=theatre_fp,
        openings=theatre_openings,
        doorways=theatre_doorways,
        fixtures=[
            WorldFixture(
                id="theatre_stage",
                instance_id="urn:strata:instance:stage-theatre-1",
                concept_id="urn:strata:concept:stage",
                name="Puppet Stage",
                room_id="auditorium",
                kind="table",
                x=0.0,
                y=0.35,
                z=-2.7,
                width_m=4.6,
                height_m=0.7,
                depth_m=1.6,
                colour="#8d5e3a",
                trim_colour="#e2c98d",
            ),
            WorldFixture(
                id="ticket_counter",
                instance_id="urn:strata:instance:counter-theatre-1",
                concept_id="urn:strata:concept:counter",
                name="Ticket Desk",
                room_id="foyer",
                kind="counter",
                x=-2.5,
                y=0.45,
                z=1.5,
                width_m=1.6,
                height_m=0.9,
                depth_m=0.6,
                colour="#6f4331",
                trim_colour="#e2c98d",
            ),
        ],
        items=[
            WorldItemInstance(
                instance_id="urn:strata:instance:prop-theatre-box-1",
                concept_id="urn:strata:concept:box",
                name="Prop Crate",
                room_id="auditorium",
                parent_instance_id="urn:strata:instance:stage-theatre-1",
                relation="ontop",
                local_pos=(-1.2, 0.5, 0.0),
                size=(0.35, 0.3, 0.35),
                colour="#b88d55",
                shape="box",
            )
        ],
        game_slug="silly-theatre",
        notes="Step into the auditorium or launch The Silly Theatre to direct the puppets.",
    )

    return {
        "house_42": house_42,
        "house_43": house_43,
        "potion_shop": potion_shop,
        "bakery": bakery,
        "cottage_1": cottage_1,
        "theatre": theatre,
    }


def _ttd_building(
    bldg_id: str,
    label: str,
    building_type: str,
    x: float,
    z: float,
    size_m: Vec3,
    wall_colour: str,
    roof_colour: str,
    etch_name: str,
    variant: str,
    unlock_level: int,
    yaw_deg: float = 0.0,
) -> tuple[TownPlot, PlacedBuilding, WorldSliceBuildingStyle]:
    plot_id = f"plot_{bldg_id}"
    plot = TownPlot(
        id=plot_id, x=x, z=z, width_m=size_m[0], depth_m=size_m[2], yaw_deg=yaw_deg, unlock_level=unlock_level
    )
    door_z = z + size_m[2] * 0.5
    building = PlacedBuilding(
        id=bldg_id,
        label=label,
        building_type=building_type,
        plot_id=plot_id,
        x=x,
        y=0.0,
        z=z,
        yaw_deg=yaw_deg,
        size_m=size_m,
        asset=AssetRef(etch_name=etch_name, variant=variant, generator_kind="building", generator_type=building_type),
        door_world=(x, 0.0, door_z),
        stand_spot=(x, 0.0, door_z + 1.4),
        camera_spot=(x - 4.0, 8.0, door_z + 12.0),
        unlock_level=unlock_level,
    )
    style = WorldSliceBuildingStyle(wall_colour=wall_colour, roof_colour=roof_colour)
    return plot, building, style


def _ttd_fixture(
    fixture_id: str,
    etch_name: str,
    at: Vec3,
    yaw_deg: float,
    scale: float,
    shape: Literal["box", "ball", "cone", "post"],
    colour: str,
    size: Vec3,
) -> tuple[PlacedFixture, WorldSliceFixtureMeta]:
    fixture_type = etch_name.replace(" ", "_")
    placed = PlacedFixture(
        id=fixture_id,
        label=etch_name.title(),
        fixture_type=fixture_type,
        x=at[0],
        y=at[1],
        z=at[2],
        yaw_deg=yaw_deg,
        size_m=size,
        asset=AssetRef(etch_name=etch_name, variant="", generator_kind="street_prop", generator_type=fixture_type),
    )
    meta = WorldSliceFixtureMeta(scale=scale, plain=WorldFixturePlainFallback(shape=shape, colour=colour, size=size))
    return placed, meta


def build_turn_the_day_slice() -> WorldTurnTheDaySlice:
    """Build the read-only *Turn the Day* slice (`turn_the_day`) in canonical RH Y-up metres (+X East, +Y Up, +Z South)."""
    patches = [
        GroundPatch(name="ground", surface="grass", x=0.0, z=0.0, width_m=64.0, depth_m=44.0, y=-0.05),
        GroundPatch(name="square", surface="cobble", x=0.0, z=2.0, width_m=18.0, depth_m=14.0, y=0.02, zone="civic"),
        GroundPatch(name="high_street", surface="road", x=0.0, z=-7.0, width_m=48.0, depth_m=4.0, y=0.03),
        GroundPatch(name="park", surface="park", x=20.0, z=2.0, width_m=14.0, depth_m=14.0, y=0.01, zone="park"),
        GroundPatch(name="pitch", surface="pitch", x=20.0, z=5.5, width_m=9.0, depth_m=5.5, y=0.02, zone="park"),
        GroundPatch(name="track", surface="road", x=-22.0, z=9.4, width_m=13.0, depth_m=1.8, y=0.02),
        GroundPatch(name="river", surface="water", x=0.0, z=16.0, width_m=64.0, depth_m=6.0, y=-0.04),
        GroundPatch(name="bridge", surface="bridge", x=0.0, z=16.0, width_m=4.5, depth_m=6.8, y=0.14),
    ]
    nodes = [
        NetworkNode(id="sq_center", x=0.0, z=4.5, kind="junction"),
        NetworkNode(id="sq_east", x=-3.5, z=0.0, kind="junction"),
        NetworkNode(id="cross", x=0.0, z=-7.0, kind="crossing"),
        NetworkNode(id="hs_w", x=12.0, z=-7.0, kind="junction"),
        NetworkNode(id="hs_e", x=-12.0, z=-7.0, kind="junction"),
        NetworkNode(id="hs_far_e", x=-18.5, z=-7.0, kind="junction"),
        NetworkNode(id="park_entry", x=13.0, z=2.0, kind="junction"),
        NetworkNode(id="park_pond", x=22.0, z=-1.0, kind="stop"),
        NetworkNode(id="park_pitch", x=20.0, z=5.5, kind="stop"),
        NetworkNode(id="owl_perch", x=24.0, z=9.0, kind="stop"),
        NetworkNode(id="door_bakery", x=10.0, z=-10.0, kind="door"),
        NetworkNode(id="door_school", x=0.0, z=-10.0, kind="door"),
        NetworkNode(id="door_post", x=-10.0, z=-10.0, kind="door"),
        NetworkNode(id="door_potion", x=-18.5, z=-10.0, kind="door"),
        NetworkNode(id="door_library", x=6.8, z=2.0, kind="door"),
        NetworkNode(id="lib_south_e", x=6.8, z=6.0, kind="junction"),
        NetworkNode(id="lib_south_w", x=13.0, z=6.0, kind="junction"),
        NetworkNode(id="door_theatre", x=-6.7, z=2.0, kind="door"),
        NetworkNode(id="the_south_w", x=-6.7, z=6.5, kind="junction"),
        NetworkNode(id="the_south_e", x=-13.5, z=6.5, kind="junction"),
        NetworkNode(id="door_station", x=-16.0, z=7.0, kind="door"),
        NetworkNode(id="landing", x=5.0, z=12.6, kind="landing"),
    ]
    links = [
        NetworkLink(id="e_sq_east", start="sq_center", end="sq_east", kind="footpath", width_m=2.5),
        NetworkLink(id="e_east_cross", start="sq_east", end="cross", kind="footpath", width_m=2.5),
        NetworkLink(id="e_hs_w", start="hs_w", end="cross", kind="road", width_m=4.0),
        NetworkLink(id="e_hs_e", start="cross", end="hs_e", kind="road", width_m=4.0),
        NetworkLink(id="e_hs_far_e", start="hs_e", end="hs_far_e", kind="road", width_m=4.0),
        NetworkLink(id="e_potion", start="hs_far_e", end="door_potion", kind="footpath", width_m=2.0),
        NetworkLink(id="e_bakery", start="hs_w", end="door_bakery", kind="footpath", width_m=2.0),
        NetworkLink(id="e_school", start="cross", end="door_school", kind="footpath", width_m=2.0),
        NetworkLink(id="e_post", start="hs_e", end="door_post", kind="footpath", width_m=2.0),
        NetworkLink(id="e_sq_lib", start="sq_center", end="door_library", kind="footpath", width_m=2.0),
        NetworkLink(id="e_sq_the", start="sq_center", end="door_theatre", kind="footpath", width_m=2.0),
        NetworkLink(id="e_lib_se", start="door_library", end="lib_south_e", kind="footpath", width_m=2.0),
        NetworkLink(id="e_lib_sw", start="lib_south_e", end="lib_south_w", kind="footpath", width_m=2.0),
        NetworkLink(id="e_lib_park", start="lib_south_w", end="park_entry", kind="footpath", width_m=2.0),
        NetworkLink(id="e_park_pond", start="park_entry", end="park_pond", kind="footpath", width_m=2.0),
        NetworkLink(id="e_park_pitch", start="park_entry", end="park_pitch", kind="footpath", width_m=2.0),
        NetworkLink(id="e_pitch_owl", start="park_pitch", end="owl_perch", kind="footpath", width_m=2.0),
        NetworkLink(id="e_the_sw", start="door_theatre", end="the_south_w", kind="footpath", width_m=2.0),
        NetworkLink(id="e_the_se", start="the_south_w", end="the_south_e", kind="footpath", width_m=2.0),
        NetworkLink(id="e_the_sta", start="the_south_e", end="door_station", kind="footpath", width_m=2.0),
        NetworkLink(id="e_sq_land", start="sq_center", end="landing", kind="footpath", width_m=2.0),
    ]
    building_entries = [
        _ttd_building(
            "clock_tower",
            "Clock Tower",
            "clock_tower",
            0.0,
            0.0,
            (3.6, 11.2, 3.6),
            "#dfd5c2",
            "#4c5460",
            "clock tower",
            "",
            1,
        ),
        _ttd_building(
            "bakery", "Bakery", "bakery", 10.0, -13.0, (5.4, 4.8, 4.2), "#d49a6a", "#8c4b39", "bakery", "", 1
        ),
        _ttd_building(
            "school", "School", "school", 0.0, -13.5, (6.8, 5.2, 4.6), "#b86c52", "#4b5563", "school", "town", 1
        ),
        _ttd_building(
            "post_office",
            "Post Office",
            "post_office",
            -10.0,
            -13.0,
            (5.2, 4.6, 4.2),
            "#c89b60",
            "#515b66",
            "post office",
            "town",
            2,
        ),
        _ttd_building(
            "potion_shop",
            "Bramble's Potion Shop",
            "potion_shop",
            -18.5,
            -13.0,
            (5.6, 4.8, 4.5),
            "#6f5a7e",
            "#3e3552",
            "potion shop",
            "",
            1,
        ),
        _ttd_building(
            "library",
            "Library",
            "library",
            10.0,
            2.0,
            (5.2, 4.9, 4.4),
            "#dfd8c8",
            "#525c68",
            "library",
            "town",
            3,
            -90.0,
        ),
        _ttd_building(
            "theatre", "Theatre", "theatre", -10.0, 2.0, (5.8, 5.6, 4.6), "#e8dcc4", "#9e4c36", "theatre", "", 4, 90.0
        ),
        _ttd_building(
            "station", "Station", "station", -16.0, 4.0, (6.0, 4.6, 4.0), "#a85a40", "#4d535c", "station", "town", 5
        ),
        _ttd_building(
            "market_stall",
            "Market Stall",
            "market_stall",
            -5.2,
            -2.5,
            (3.2, 2.7, 2.2),
            "#caa06a",
            "#b83f35",
            "market stall",
            "",
            6,
        ),
        _ttd_building(
            "bandstand", "Bandstand", "bandstand", 17.0, -2.5, (3.8, 3.6, 3.8), "#d8d0c0", "#8f4f3c", "bandstand", "", 7
        ),
        _ttd_building(
            "cottage", "Cottages", "cottage", 18.0, -13.0, (4.6, 4.0, 3.8), "#e2d7c2", "#8f6b42", "cottage", "town", 8
        ),
        _ttd_building(
            "boathouse", "Boathouse", "boathouse", 10.0, 12.2, (4.4, 3.8, 3.4), "#9b6443", "#6b727a", "boathouse", "", 9
        ),
    ]
    plots = [plot for plot, _, _ in building_entries]
    buildings = [b for _, b, _ in building_entries]
    building_styles = {b.id: style for _, b, style in building_entries}
    building_ids = set(building_styles)

    lamp_coords: tuple[Vec3, ...] = (
        (6.5, 0.0, -4.5),
        (-6.5, 0.0, -4.5),
        (6.5, 0.0, 7.5),
        (-6.5, 0.0, 7.5),
    )
    fixtures: list[PlacedFixture] = [
        PlacedFixture(id=f"lamp_{i}", label=f"Lamp {i}", fixture_type="lamp", x=lx, y=ly, z=lz, asset=None)
        for i, (lx, ly, lz) in enumerate(lamp_coords, start=1)
    ]
    fixture_meta: dict[str, WorldSliceFixtureMeta] = {}
    scene_fixtures = [
        _ttd_fixture("duck_pond", "duck pond", (26.6, 0.0, -1.0), 0.0, 0.9, "box", "#4c80a8", (5.0, 0.2, 4.0)),
        _ttd_fixture("duck_1", "duck", (26.0, 0.12, -0.4), -70.0, 2.0, "ball", "#f0e6cf", (0.5, 0.6, 0.8)),
        _ttd_fixture("duck_2", "duck", (27.4, 0.12, -1.3), -130.0, 2.0, "ball", "#f0e6cf", (0.5, 0.6, 0.8)),
        _ttd_fixture(
            "football_goal_w", "football goal", (24.3, 0.0, 5.5), -90.0, 1.1, "box", "#f4f1e8", (0.2, 2.0, 3.4)
        ),
        _ttd_fixture(
            "football_goal_e", "football goal", (15.7, 0.0, 5.5), 90.0, 1.1, "box", "#f4f1e8", (0.2, 2.0, 3.4)
        ),
        _ttd_fixture("oak", "oak", (26.8, 0.0, 10.0), 0.0, 0.6, "cone", "#4d7a3a", (4.5, 6.0, 4.5)),
        _ttd_fixture("owl", "owl", (25.0, 1.8, 8.2), -180.0, 3.0, "ball", "#8a6b4a", (0.8, 1.2, 0.8)),
        _ttd_fixture("ferry", "ferry", (6.4, -0.1, 16.2), -90.0, 0.28, "box", "#c9543c", (7.0, 1.6, 2.6)),
        _ttd_fixture("steam_train", "steam train", (-20.8, 0.05, 9.4), -90.0, 0.8, "box", "#2f6a4e", (4.8, 2.6, 2.0)),
    ]
    for placed_fixture, meta in scene_fixtures:
        fixtures.append(placed_fixture)
        fixture_meta[placed_fixture.id] = meta

    def _place(
        place_id: str,
        label: str,
        target_id: str,
        approach_node_id: str,
        stand_spot: Vec3,
        camera_spot: Vec3,
        camera_look_at: Vec3,
        bell_note: str,
        jobs: tuple[str, ...],
    ) -> TownPlace:
        return TownPlace(
            id=place_id,
            label=label,
            target_id=target_id,
            plot_id=f"plot_{target_id}" if target_id in building_ids else None,
            approach_node_id=approach_node_id,
            stand_spots=(stand_spot,),
            camera_spot=camera_spot,
            camera_look_at=camera_look_at,
            bell_note=bell_note,
            jobs=jobs,
            game="turn-the-day",
        )

    places = {
        p.id: p
        for p in (
            _place(
                "bakery",
                "Bakery",
                "bakery",
                "door_bakery",
                (10.0, 0.0, -9.8),
                (6.2, 3.8, -0.8),
                (10.0, 1.5, -8.5),
                "C4",
                ("The bakery opens",),
            ),
            _place(
                "milk_stand",
                "Cottages",
                "cottage",
                "hs_w",
                (18.0, 0.0, -10.0),
                (14.0, 5.0, 3.5),
                (16.8, 2.1, -11.0),
                "D4",
                ("The milk comes", "Breakfast", "Tea", "Bath time", "Bedtime"),
            ),
            _place(
                "school",
                "School",
                "school",
                "door_school",
                (0.0, 0.0, -9.8),
                (-1.5, 4.5, 2.0),
                (0.0, 2.6, -12.0),
                "E4",
                ("School starts", "Lunch", "School ends"),
            ),
            _place(
                "post_office",
                "Post Office",
                "post_office",
                "door_post",
                (-10.0, 0.0, -9.8),
                (-6.5, 4.5, 1.2),
                (-10.0, 2.4, -11.5),
                "F4",
                ("The post goes out",),
            ),
            _place(
                "potion_shop",
                "Potion Shop",
                "potion_shop",
                "door_potion",
                (-18.5, 0.0, -9.8),
                (-15.5, 3.6, -1.8),
                (-18.5, 1.5, -10.5),
                "C5",
                ("The potion shop opens",),
            ),
            _place(
                "market_stall",
                "Market",
                "market_stall",
                "sq_center",
                (-5.2, 0.0, 0.2),
                (-6.0, 3.2, 5.5),
                (-5.2, 1.2, -2.0),
                "G4",
                ("The market opens",),
            ),
            _place(
                "library",
                "Library",
                "library",
                "door_library",
                (6.5, 0.0, 2.0),
                (-2.6, 4.5, 2.7),
                (8.5, 2.4, 2.0),
                "A4",
                ("The library opens",),
            ),
            _place(
                "bandstand",
                "Bandstand",
                "bandstand",
                "park_entry",
                (17.0, 0.0, 0.5),
                (19.5, 4.0, 8.0),
                (16.5, 1.7, -2.5),
                "B4",
                ("The band practises",),
            ),
            _place(
                "duck_pond",
                "Duck Pond",
                "park_pond",
                "park_pond",
                (22.0, 0.0, -1.0),
                (18.0, 4.2, 2.8),
                (24.8, 0.8, -1.0),
                "C5",
                ("The ducks are fed",),
            ),
            _place(
                "football_pitch",
                "Pitch",
                "park_pitch",
                "park_pitch",
                (20.0, 0.0, 5.5),
                (20.0, 6.0, -6.0),
                (20.0, 0.8, 5.5),
                "D5",
                ("Football",),
            ),
            _place(
                "station",
                "Station",
                "station",
                "door_station",
                (-16.0, 0.0, 7.2),
                (-14.0, 5.0, 18.5),
                (-17.5, 1.8, 5.5),
                "E5",
                ("The train goes",),
            ),
            _place(
                "landing",
                "Landing",
                "boathouse",
                "landing",
                (5.0, 0.0, 12.6),
                (1.0, 4.5, 4.0),
                (6.6, 1.3, 14.5),
                "F5",
                ("The ferry sails",),
            ),
            _place(
                "theatre",
                "Theatre",
                "theatre",
                "door_theatre",
                (-6.5, 0.0, 2.0),
                (2.7, 4.5, 2.7),
                (-8.5, 2.4, 2.0),
                "G5",
                ("The show starts",),
            ),
            _place(
                "square",
                "Square",
                "clock_tower",
                "sq_center",
                (0.0, 0.0, 4.5),
                (0.0, 9.5, 28.0),
                (0.0, 8.6, 0.0),
                "A5",
                ("The street lamps come on",),
            ),
            _place(
                "owl_tree",
                "Owl Tree",
                "owl_perch",
                "owl_perch",
                (24.0, 0.0, 9.0),
                (29.0, 3.5, 1.0),
                (25.2, 2.5, 9.4),
                "B5",
                ("The owl goes to bed", "The owl gets up"),
            ),
        )
    }

    town = TownDocument(
        id="turn_the_day",
        name="Clock Tower Square",
        grid=TownGrid(tile_m=4.0, width_tiles=16, depth_tiles=11, patches=patches),
        network=TownNetwork(nodes=nodes, links=links),
        plots=plots,
        buildings=buildings,
        fixtures=fixtures,
        places=places,
        environment=TownEnvironment(overview_camera_pos=(0.0, 12.5, -42.0), overview_camera_look_at=(0.0, 7.5, 4.0)),
    )
    return WorldTurnTheDaySlice(town=town, building_styles=building_styles, fixture_meta=fixture_meta)


_DEFAULT_DISTRICT = build_district_slice(complexity=3, seed=0)
_INTERIORS = _build_interiors()
_TURN_THE_DAY_SLICE = build_turn_the_day_slice()


def parse_chunk_coords(raw: str) -> list[tuple[int, int]]:
    """Parse `'cx,cz;cx2,cz2'` chunk coordinates, raising `ValueError` on malformed entries."""
    text = raw.strip()
    if not text:
        raise ValueError("chunks must not be empty; expected 'cx,cz' pairs separated by ';'.")
    coords: list[tuple[int, int]] = []
    for part in text.split(";"):
        pair = [item.strip() for item in part.split(",")]
        if len(pair) != 2 or not pair[0] or not pair[1]:
            raise ValueError(f"Invalid chunk coordinate {part!r}; expected 'cx,cz'.")
        try:
            coords.append((int(pair[0]), int(pair[1])))
        except ValueError as exc:
            raise ValueError(f"Invalid chunk coordinate {part!r}; expected integers.") from exc
    return coords


def get_district_slice(
    *, complexity: int | str = 3, seed: int = 0, chunks: list[tuple[int, int]] | None = None
) -> WorldDistrictSlice:
    """Return a deep copy of the immutable Market Town slice, optionally narrowed to `chunks`."""
    tier = parse_complexity(complexity)
    base = (
        _DEFAULT_DISTRICT.model_copy(deep=True)
        if tier == 3 and seed == 0
        else build_district_slice(complexity=tier, seed=seed)
    )
    if chunks is None:
        return base
    sliced_town = base.town.slice_chunks(chunks, chunk_size_m=base.chunk_size_m)
    kept_ids = {b.id for b in sliced_town.buildings}
    kept_meta = {bid: meta for bid, meta in base.buildings_meta.items() if bid in kept_ids}
    return base.model_copy(
        update={
            "town": sliced_town,
            "buildings_meta": kept_meta,
            "chunks": sliced_town.chunks(base.chunk_size_m),
            "districts": _build_districts(sliced_town, kept_meta, base.chunk_size_m),
        }
    )


def get_building_interior(building_id: str) -> WorldInteriorPayload:
    """Return the lazy-loaded interior payload for `building_id`.

    Raises `KeyError` for unknown buildings (404) and `ValueError` for exterior-only buildings (400)."""
    building = next((b for b in _DEFAULT_DISTRICT.town.buildings if b.id == building_id), None)
    if building is None:
        raise KeyError(f"There is no building named '{building_id}'.")
    interior = _INTERIORS.get(building_id)
    if interior is None:
        raise ValueError(f"{building.label} has no enterable interior yet.")
    return interior.model_copy(deep=True)


def get_turn_the_day_slice() -> WorldTurnTheDaySlice:
    """Return a deep copy of the read-only *Turn the Day* Market World slice."""
    return _TURN_THE_DAY_SLICE.model_copy(deep=True)
