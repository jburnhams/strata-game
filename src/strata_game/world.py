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
from strata_python.model3d.floorplan import FloorplanDocument, OpeningBox, PortalSpec, RoomSpec, rectangular_floorplan
from strata_python.model3d.params import COMPLEXITY_NAMES, ComplexityTier, SeededRNG, parse_complexity
from strata_python.model3d.town import (
    AssetRef,
    DistrictChunk,
    NetworkEdge,
    NetworkNode,
    PlacedBuilding,
    PlacedProp,
    TerrainPatch,
    TownDocument,
    TownEnvironment,
    TownGrid,
    TownLot,
    TownNetwork,
    TownPlace,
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
    """Client rendering hints for an Etch `AssetRef` (fitted scale, how far it is turned to face the room, and whether
    non-full LODs exist)."""

    model_scale: float = Field(default=1.0, gt=0.0)
    yaw_deg: float = 0.0
    supports_lod: bool = False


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
    prop_hints: dict[str, WorldAssetHint]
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


class WorldFurniture(ApiModel):
    """Interior furniture item or articulated container in building-local coordinates."""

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
    furniture: list[WorldFurniture]
    items: list[WorldItemInstance]
    floorplan: FloorplanDocument | None = None
    openings: list[OpeningBox] = Field(default_factory=list[OpeningBox])
    portals: list[PortalSpec] = Field(default_factory=list[PortalSpec])
    game_slug: str | None = None
    notes: str = ""


WORLD_ID = "market-town"
WORLD_REVISION = "v1"
DEFAULT_CHUNK_SIZE_M = 32.0

_DISTRICT_DEFS: tuple[tuple[str, str, str], ...] = (
    ("market_square", "Market Square", "Clock Tower square, shops, market stall, and original cottages."),
    ("east_quarter", "East Quarter", "Theatre plaza, terrace houses, and the Freight Shift depot."),
    ("riverside_park", "Riverside Park", "Across the stone bridge: bandstand hedge garden, cottage, and boathouse."),
)

# Textured Etch buildings/props return HTTP 400 on `?detail=low|medium|tiny|speck`; plain solid models opt into LODs.
_PROP_HINTS: dict[str, WorldAssetHint] = {
    "lamp": WorldAssetHint(model_scale=1.0, supports_lod=False),
    "tree": WorldAssetHint(model_scale=1.22, supports_lod=True),
    "bush": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "bench": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "fountain": WorldAssetHint(model_scale=0.6, supports_lod=True),
    "postbox": WorldAssetHint(model_scale=1.0, supports_lod=True),
    "bollard": WorldAssetHint(model_scale=1.0, supports_lod=False),
    "hedgerow": WorldAssetHint(model_scale=1.0, supports_lod=False),
}

_PROP_ASSET_DEFAULTS: dict[str, tuple[str, str]] = {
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
) -> tuple[TownLot, PlacedBuilding, TownPlace, WorldBuildingMeta]:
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
    lot_id = f"lot_{bldg_id}"
    dx = door_world[0] - x
    dz = door_world[2] - z
    dlen = (dx * dx + dz * dz) ** 0.5 or 1.0
    nx, nz = dx / dlen, dz / dlen
    stand_spot: Vec3 = (approach_node.x, 0.0, approach_node.z)
    camera_spot: Vec3 = (door_world[0] + nx * 10.0, 8.0, door_world[2] + nz * 10.0)

    lot = TownLot(
        id=lot_id,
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
        lot_id=lot_id,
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
        lot_id=lot_id,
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
    return lot, placed, place, bmeta


def _prop(
    prop_id: str,
    prop_type: str,
    x: float,
    z: float,
    complexity: ComplexityTier,
    *,
    yaw_deg: float = 0.0,
    scale: float = 1.0,
    etch_name: str | None = None,
    variant: str | None = None,
) -> PlacedProp:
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
    default_name, default_variant = _PROP_ASSET_DEFAULTS[prop_type]
    return PlacedProp(
        id=prop_id,
        label=prop_type.capitalize(),
        prop_type=prop_type,
        x=x,
        y=0.0,
        z=z,
        yaw_deg=yaw_deg,
        size_m=size_by_type[prop_type],
        asset=AssetRef(
            etch_name=default_name if etch_name is None else etch_name,
            variant=default_variant if variant is None else variant,
            generator_kind="street_prop",
            generator_type=prop_type,
            params={"complexity": complexity},
        ),
    )


def build_district_slice(*, complexity: int | str = 3, seed: int = 0) -> WorldDistrictSlice:
    """Build the immutable Market Town district slice as a 6-layer `TownDocument`."""
    tier = parse_complexity(complexity)
    rng = SeededRNG(seed)
    bldg_rng = rng.fork("buildings")
    prop_rng = rng.fork("props")

    # Split the grass plane around the river channel (z = 16.5..20.5) so opaque grass never covers the water.
    patches = [
        TerrainPatch(name="ground_north", surface="grass", x=0.0, z=-11.75, width_m=112.0, depth_m=56.5, y=-0.02),
        TerrainPatch(name="ground_south", surface="grass", x=0.0, z=30.25, width_m=112.0, depth_m=19.5, y=-0.02),
        TerrainPatch(name="square", surface="cobble", x=0.0, z=-2.0, width_m=22.0, depth_m=13.0, y=0.0, zone="civic"),
        TerrainPatch(
            name="east_plaza", surface="plaza", x=39.0, z=-3.0, width_m=24.0, depth_m=13.0, y=0.0, zone="commercial"
        ),
        TerrainPatch(name="main_street", surface="road", x=0.0, z=6.5, width_m=108.0, depth_m=4.0, y=0.01),
        TerrainPatch(name="bridge_path", surface="cobble", x=0.0, z=16.5, width_m=6.0, depth_m=16.0, y=0.02),
        TerrainPatch(
            name="river",
            surface="water",
            x=0.0,
            z=18.5,
            width_m=112.0,
            depth_m=4.0,
            y=-0.08,
            tags=("unwalkable",),
        ),
        TerrainPatch(name="bridge", surface="bridge", x=0.0, z=18.5, width_m=6.4, depth_m=4.6, y=0.06),
        TerrainPatch(
            name="park_green", surface="park", x=0.0, z=29.25, width_m=106.0, depth_m=17.5, y=0.0, zone="park"
        ),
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
        NetworkNode(id="n_bridge_n", x=0.0, z=14.8, kind="crossing"),
        NetworkNode(id="n_bridge_s", x=0.0, z=22.2, kind="crossing"),
        NetworkNode(id="n_cottage", x=10.5, z=21.6, kind="door"),
        NetworkNode(id="n_boathouse", x=30.5, z=21.4, kind="door"),
        NetworkNode(id="n_park_west", x=-12.0, z=23.0, kind="junction"),
        NetworkNode(id="n_bandstand", x=-12.0, z=26.8, kind="door"),
    ]
    node_by_id = {n.id: n for n in nodes}

    edges = [
        NetworkEdge(id="e_road_w", start="n_sq_west", end="n_sq_south", kind="road", width_m=4.0),
        NetworkEdge(id="e_road_e", start="n_sq_south", end="n_sq_east", kind="road", width_m=4.0),
        NetworkEdge(id="e_road_east_q", start="n_sq_east", end="n_east_road", kind="road", width_m=4.0),
        NetworkEdge(id="e_road_east_end", start="n_east_road", end="n_east_end", kind="road", width_m=4.0),
        NetworkEdge(id="e_sq_axis", start="n_sq_south", end="n_sq_center", kind="footpath"),
        NetworkEdge(id="e_clock", start="n_sq_center", end="n_clock", kind="footpath"),
        NetworkEdge(id="e_sq_nw", start="n_sq_center", end="n_sq_nw", kind="footpath"),
        NetworkEdge(id="e_sq_ne", start="n_sq_center", end="n_sq_ne", kind="footpath"),
        NetworkEdge(id="e_w_bakery", start="n_sq_nw", end="n_bakery", kind="footpath"),
        NetworkEdge(id="e_bakery_road", start="n_bakery", end="n_sq_west", kind="footpath"),
        NetworkEdge(id="e_h42_nw", start="n_sq_nw", end="n_h42", kind="footpath"),
        NetworkEdge(id="e_h42_h43", start="n_h42", end="n_h43", kind="footpath"),
        NetworkEdge(id="e_h43_nw", start="n_h43", end="n_sq_nw", kind="footpath"),
        NetworkEdge(id="e_school_nw", start="n_sq_nw", end="n_school", kind="footpath"),
        NetworkEdge(id="e_school_ne", start="n_sq_ne", end="n_school", kind="footpath"),
        NetworkEdge(id="e_stall_ne", start="n_sq_ne", end="n_stall", kind="footpath"),
        NetworkEdge(id="e_post_ne", start="n_sq_ne", end="n_post", kind="footpath"),
        NetworkEdge(id="e_lib_ne", start="n_sq_ne", end="n_library", kind="footpath"),
        NetworkEdge(id="e_lib_road", start="n_library", end="n_sq_east", kind="footpath"),
        NetworkEdge(id="e_potion", start="n_sq_west", end="n_potion", kind="footpath"),
        NetworkEdge(id="e_east_plaza", start="n_east_road", end="n_east_plaza", kind="footpath"),
        NetworkEdge(id="e_theatre", start="n_east_plaza", end="n_theatre", kind="footpath"),
        NetworkEdge(id="e_h44", start="n_east_plaza", end="n_h44", kind="footpath"),
        NetworkEdge(id="e_h45", start="n_h44", end="n_h45", kind="footpath"),
        NetworkEdge(id="e_depot", start="n_east_road", end="n_depot", kind="footpath"),
        NetworkEdge(id="e_bridge_approach", start="n_sq_south", end="n_bridge_n", kind="footpath"),
        NetworkEdge(id="e_bridge_span", start="n_bridge_n", end="n_bridge_s", kind="bridge", width_m=4.6),
        NetworkEdge(id="e_cottage", start="n_bridge_s", end="n_cottage", kind="footpath"),
        NetworkEdge(id="e_boathouse", start="n_cottage", end="n_boathouse", kind="footpath"),
        NetworkEdge(id="e_park_west", start="n_bridge_s", end="n_park_west", kind="footpath"),
        NetworkEdge(id="e_bandstand", start="n_park_west", end="n_bandstand", kind="footpath"),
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

    lots = [entry[0] for entry in entries]
    buildings = [entry[1] for entry in entries]
    places = {entry[2].id: entry[2] for entry in entries}
    buildings_meta = {entry[1].id: entry[3] for entry in entries}

    # Tier-gated streetscape props driven by `strata_python.model3d.params.ComplexityTier`.
    props: list[PlacedProp] = [
        _prop("lamp_sq_w", "lamp", -5.5, 2.2, tier),
        _prop("lamp_sq_e", "lamp", 5.5, 2.2, tier),
        _prop("fountain_sq", "fountain", 0.0, 2.0, tier),
        _prop("postbox_1", "postbox", 10.8, -8.2, tier),
        _prop("tree_nw", "tree", -24.5, -10.0, tier, scale=1.1, etch_name="deciduous tree", variant="oak"),
        _prop("tree_ne", "tree", 25.0, -10.5, tier, scale=1.15, etch_name="deciduous tree", variant="birch"),
        _prop("hedgerow_band_w", "hedgerow", -16.5, 31.0, tier, yaw_deg=90.0),
        _prop("hedgerow_band_e", "hedgerow", -7.5, 31.0, tier, yaw_deg=90.0),
    ]
    if tier >= 2:
        props.extend(
            [
                _prop("lamp_h42", "lamp", -14.0, -5.5, tier),
                _prop("lamp_road_w", "lamp", -10.0, 8.8, tier),
                _prop("lamp_bridge", "lamp", -3.2, 15.8, tier),
                _prop("lamp_park", "lamp", 4.0, 22.0, tier),
                _prop("lamp_east_plaza", "lamp", 39.0, -4.5, tier),
                _prop("lamp_depot", "lamp", 34.0, 9.2, tier),
                _prop("tree_sw", "tree", -22.5, 12.0, tier, scale=1.15, etch_name="deciduous tree", variant="apple"),
                _prop("tree_se", "tree", 16.5, 12.5, tier, scale=1.15, etch_name="evergreen tree", variant="spruce"),
                _prop("bush_sq_w", "bush", -8.8, 3.6, tier, etch_name="bush", variant="flowering"),
                _prop("bush_sq_e", "bush", 8.8, 3.6, tier, etch_name="bush", variant="berry"),
                _prop("hedgerow_band_sw", "hedgerow", -14.0, 35.0, tier),
                _prop("hedgerow_band_se", "hedgerow", -10.0, 35.0, tier),
            ]
        )
    if tier >= 3:
        props.extend(
            [
                _prop("bench_sq_w", "bench", -6.2, -1.5, tier, yaw_deg=90.0),
                _prop("bench_sq_e", "bench", 6.2, -1.5, tier, yaw_deg=-90.0),
                _prop("bench_park", "bench", -6.0, 24.0, tier),
                _prop("bench_east", "bench", 39.0, -0.5, tier),
                _prop(
                    "tree_park_w", "tree", -14.5, 25.5, tier, scale=1.15, etch_name="deciduous tree", variant="willow"
                ),
                _prop(
                    "tree_park_e", "tree", 22.0, 25.0, tier, scale=1.05, etch_name="deciduous tree", variant="poplar"
                ),
                _prop("tree_east_n", "tree", 28.0, -14.5, tier, scale=1.1, etch_name="deciduous tree", variant="oak"),
                _prop("bush_cottage", "bush", 6.2, 23.6, tier, etch_name="bush", variant="flowering"),
                _prop("bush_park", "bush", -10.5, 24.5, tier, etch_name="bush", variant=""),
            ]
        )
    if tier >= 4:
        props.extend(
            [
                _prop("bollard_sq_nw", "bollard", -7.5, 4.2, tier),
                _prop("bollard_sq_ne", "bollard", 7.5, 4.2, tier),
                _prop("bollard_bridge_w", "bollard", -2.8, 15.6, tier),
                _prop("bollard_bridge_e", "bollard", 2.8, 15.6, tier),
                _prop("bench_park_e", "bench", 6.0, 24.0, tier),
                _prop("bush_school_w", "bush", -4.8, -14.0, tier, etch_name="bush", variant="berry"),
            ]
        )
    if tier >= 5:
        props.extend(
            [
                _prop(
                    "tree_edge_w",
                    "tree",
                    round(-24.0 + prop_rng.uniform(-0.4, 0.4), 2),
                    round(24.5 + prop_rng.uniform(-0.4, 0.4), 2),
                    tier,
                    scale=1.1,
                    etch_name="deciduous tree",
                    variant="oak",
                ),
                _prop(
                    "tree_edge_e",
                    "tree",
                    round(24.0 + prop_rng.uniform(-0.4, 0.4), 2),
                    round(24.5 + prop_rng.uniform(-0.4, 0.4), 2),
                    tier,
                    scale=1.1,
                    etch_name="evergreen tree",
                    variant="spruce",
                ),
                _prop(
                    "lamp_corner_nw",
                    "lamp",
                    round(-24.0 + prop_rng.uniform(-0.4, 0.4), 2),
                    round(-24.0 + prop_rng.uniform(-0.4, 0.4), 2),
                    tier,
                ),
                _prop(
                    "lamp_corner_ne",
                    "lamp",
                    round(24.0 + prop_rng.uniform(-0.4, 0.4), 2),
                    round(-24.0 + prop_rng.uniform(-0.4, 0.4), 2),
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
        network=TownNetwork(nodes=nodes, edges=edges),
        lots=lots,
        buildings=buildings,
        props=props,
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
        prop_hints={k: v.model_copy(deep=True) for k, v in _PROP_HINTS.items()},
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
) -> tuple[list[WorldRoom], list[WorldWallSegment], list[OpeningBox], list[PortalSpec]]:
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
    return rooms, walls, fp.opening_boxes(), fp.portals()


class _Piece(ApiModel):
    """What any piece of the bakery says of its Etch model. Without `etch` it is drawn as plain shapes."""

    etch: str | None = None
    variant: str = ""
    scale: float = 1.0
    turn: float = 0.0

    def asset(self) -> AssetRef | None:
        return AssetRef(etch_name=self.etch, variant=self.variant) if self.etch else None

    def hint(self) -> WorldAssetHint:
        return WorldAssetHint(model_scale=self.scale, yaw_deg=self.turn)


class _Fixture(_Piece):
    """A piece of the bakery that stays put, standing on `at` (x, floor, z)."""

    id: str
    instance: str
    concept: str
    name: str
    kind: Literal["counter", "shelf", "oven"]
    at: Vec3
    size: Vec3
    colour: str
    trim: str


class _Ware(_Piece):
    """Something to eat on one of the fixtures. Market World lists those with a name."""

    id: str | None = None
    label: str | None = None
    concept: str = "bread"
    on: str
    at: Vec3
    size: Vec3
    colour: str


class _Bakery(ApiModel):
    name: str
    size: Vec3
    floor: str
    wall: str
    fixtures: list[_Fixture]
    wares: list[_Ware]


def _bakery_interior() -> WorldInteriorPayload:
    """The one bakery, from `bakery.json`, which Turn the Day and Cube Cakes draw from as well."""
    plan = _Bakery.model_validate_json((Path(__file__).parent / "bakery.json").read_text(encoding="utf-8"))
    width, height, depth = plan.size
    fixtures = {piece.id: piece for piece in plan.fixtures}
    furniture = [
        WorldFurniture(
            id=piece.id,
            instance_id=f"urn:strata:instance:{piece.instance}",
            concept_id=f"urn:strata:concept:{piece.concept}",
            name=piece.name,
            room_id="bakery_floor",
            kind=piece.kind,
            x=piece.at[0],
            y=round(piece.at[1] + piece.size[1] / 2, 2),
            z=piece.at[2],
            width_m=piece.size[0],
            height_m=piece.size[1],
            depth_m=piece.size[2],
            colour=piece.colour,
            trim_colour=piece.trim,
            asset=piece.asset(),
            asset_hint=piece.hint(),
        )
        for piece in plan.fixtures
    ]
    items: list[WorldItemInstance] = []
    for ware in plan.wares:
        if ware.label is None or ware.id is None:
            continue
        under = fixtures[ware.on]
        items.append(
            WorldItemInstance(
                instance_id=f"urn:strata:instance:{ware.id}",
                concept_id=f"urn:strata:concept:{ware.concept}",
                name=ware.label,
                room_id="bakery_floor",
                parent_instance_id=f"urn:strata:instance:{under.instance}",
                relation="ontop",
                local_pos=(
                    round(ware.at[0] - under.at[0], 2),
                    round(ware.at[1] + ware.size[1] / 2 - under.at[1] - under.size[1] / 2 + 0.01, 2),
                    round(ware.at[2] - under.at[2], 2),
                ),
                size=ware.size,
                colour=ware.colour,
                shape="loaf",
                asset=ware.asset(),
                asset_hint=ware.hint(),
            )
        )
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
    rooms, walls, openings, portals = _interior_from_floorplan(bakery_fp)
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
        furniture=furniture,
        items=items,
        floorplan=bakery_fp,
        openings=openings,
        portals=portals,
        game_slug="cube-cakes",
        notes="Warm morning bakery across from the Clock Tower, shared with Turn the Day and Cube Cakes.",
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
    h42_rooms, h42_walls, h42_openings, h42_portals = _interior_from_floorplan(h42_fp)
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
        portals=h42_portals,
        furniture=[
            WorldFurniture(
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
            WorldFurniture(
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
            WorldFurniture(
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
    h43_rooms, h43_walls, h43_openings, h43_portals = _interior_from_floorplan(h43_fp)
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
        portals=h43_portals,
        furniture=[
            WorldFurniture(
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

    potion_fp = rectangular_floorplan(
        plan_id="potion_shop",
        name="Bramble's Potion Shop",
        width_m=7.0,
        depth_m=6.0,
        height_m=3.2,
        wall_colour="#4c4158",
        rooms=[
            RoomSpec(
                id="shop_floor",
                concept_id="urn:strata:concept:shop",
                name="Shop Floor",
                x=0.0,
                z=0.0,
                width_m=7.0,
                depth_m=6.0,
                floor_colour="#5b4636",
                wall_colour="#4c4158",
            )
        ],
        front_windows=(-2.1, 2.1),
        side_windows=(0.0,),
        spawn_pos=(0.0, 1.55, 2.0),
    )
    potion_rooms, potion_walls, potion_openings, potion_portals = _interior_from_floorplan(potion_fp)
    potion_shop = WorldInteriorPayload(
        world_id=WORLD_ID,
        world_revision=WORLD_REVISION,
        building_id="potion_shop",
        building_instance_id="urn:strata:instance:bldg-potion-shop",
        name="Bramble's Potion Shop",
        width_m=7.0,
        depth_m=6.0,
        height_m=3.2,
        contents_known=True,
        exit_door_pos=potion_fp.exit_door_pos,
        spawn_pos=potion_fp.spawn_pos,
        spawn_yaw_deg=potion_fp.spawn_yaw_deg,
        rooms=potion_rooms,
        walls=potion_walls,
        floorplan=potion_fp,
        openings=potion_openings,
        portals=potion_portals,
        furniture=[
            WorldFurniture(
                id="potion_shelf",
                instance_id="urn:strata:instance:shelf-potion-1",
                concept_id="urn:strata:concept:shelf",
                name="Apothecary Shelf",
                room_id="shop_floor",
                kind="shelf",
                x=-2.1,
                y=0.95,
                z=-2.55,
                width_m=2.0,
                height_m=1.9,
                depth_m=0.5,
                colour="#614231",
                trim_colour="#d7b97c",
            ),
            WorldFurniture(
                id="cauldron_bench",
                instance_id="urn:strata:instance:bench-cauldron-1",
                concept_id="urn:strata:concept:table",
                name="Cauldron Bench",
                room_id="shop_floor",
                kind="cauldron_bench",
                x=0.8,
                y=0.45,
                z=-1.6,
                width_m=2.4,
                height_m=0.9,
                depth_m=1.0,
                colour="#554032",
                trim_colour="#9a82b5",
            ),
        ],
        items=[
            WorldItemInstance(
                instance_id="urn:strata:instance:potion-9001",
                concept_id="urn:strata:concept:bottle",
                name="Fizzy Green Vial",
                room_id="shop_floor",
                parent_instance_id="urn:strata:instance:bench-cauldron-1",
                relation="ontop",
                local_pos=(-0.6, 0.56, 0.0),
                size=(0.14, 0.24, 0.14),
                colour="#56c77a",
                shape="bottle",
                asset=AssetRef(etch_name="potion bottle"),
                asset_hint=WorldAssetHint(model_scale=0.65, supports_lod=False),
            ),
            WorldItemInstance(
                instance_id="urn:strata:instance:potion-9002",
                concept_id="urn:strata:concept:bottle",
                name="Starlight Blue Vial",
                room_id="shop_floor",
                parent_instance_id="urn:strata:instance:bench-cauldron-1",
                relation="ontop",
                local_pos=(0.0, 0.56, 0.0),
                size=(0.14, 0.24, 0.14),
                colour="#54a7de",
                shape="bottle",
                asset=AssetRef(etch_name="potion bottle"),
                asset_hint=WorldAssetHint(model_scale=0.65, supports_lod=False),
            ),
            WorldItemInstance(
                instance_id="urn:strata:instance:potion-9003",
                concept_id="urn:strata:concept:bottle",
                name="Giggleberry Vial",
                room_id="shop_floor",
                parent_instance_id="urn:strata:instance:bench-cauldron-1",
                relation="ontop",
                local_pos=(0.6, 0.56, 0.0),
                size=(0.14, 0.24, 0.14),
                colour="#c66bd8",
                shape="bottle",
                asset=AssetRef(etch_name="potion bottle"),
                asset_hint=WorldAssetHint(model_scale=0.65, supports_lod=False),
            ),
        ],
        game_slug="potion-shop",
        notes="Preview of Bramble's shop inside the master world; launch Potion Shop for the full game.",
    )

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
    cottage_rooms, cottage_walls, cottage_openings, cottage_portals = _interior_from_floorplan(cottage_fp)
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
        portals=cottage_portals,
        furniture=[],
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
    theatre_rooms, theatre_walls, theatre_openings, theatre_portals = _interior_from_floorplan(theatre_fp)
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
        portals=theatre_portals,
        furniture=[
            WorldFurniture(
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
            WorldFurniture(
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


_DEFAULT_DISTRICT = build_district_slice(complexity=3, seed=0)
_INTERIORS = _build_interiors()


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
