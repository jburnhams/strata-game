"""The payloads of Market World (`world`, the explorer), and *Turn the Day*'s own slice of a town.

Market World's town is data in strata-taxonomy; `market_world.py` builds these payloads from it. Coordinates use Strata's
canonical right-handed Y-up metre frame (`+Z` front, `+Y` up). The browser engine (`web/src/engine/frames.ts`) converts
positions, yaw angles, and joint axes into `ignifx` / Babylon Lite's left-handed Y-up runtime space (ADR-0011).

Districts ship only exterior geometry metadata, doorways, asset refs, and navigation graphs (`contents_known` flags
tell callers whether an interior has been populated). Interiors are loaded lazily per building in building-local
coordinates (origin at floor centre, front exit door on `+Z`), mirroring OpenUSD payload boundaries."""

from __future__ import annotations

from typing import Literal

from pydantic import Field
from strata_python.contracts import ApiModel
from strata_python.model3d.floorplan import DoorwaySpec, FloorplanDocument, OpeningBox
from strata_python.model3d.params import ComplexityTier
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
)

Vec3 = tuple[float, float, float]
RoofStyle = Literal["gable", "hip", "flat", "spire"]
FixtureKind = Literal["cabinet", "counter", "table", "shelf", "cauldron_bench", "oven"]
ItemShape = Literal["fork", "mug", "bottle", "loaf", "box"]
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
    complexity: ComplexityTier = 3
    complexity_name: str = "detailed"
    frame: CoordinateFrame = Field(default_factory=CoordinateFrame)
    width_m: float = Field(gt=0.0)
    depth_m: float = Field(gt=0.0)
    chunk_size_m: float = Field(default=32.0, gt=0.0)
    start_node_id: str = "n_sq_south"
    town: TownDocument
    buildings_meta: dict[str, WorldBuildingMeta]
    fixture_hints: dict[str, WorldAssetHint]  # by the fixture's id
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
    shape: ItemShape
    asset: AssetRef | None = None
    asset_hint: WorldAssetHint = Field(default_factory=WorldAssetHint)


class WorldFixture(ApiModel):
    """Interior fixture or articulated container in building-local coordinates."""

    id: str
    instance_id: str
    concept_id: str
    name: str
    room_id: str
    kind: FixtureKind
    x: float
    y: float
    z: float
    # Which way it faces. What it holds and how its drawer slides are told in its own frame, so they turn with it.
    yaw_deg: float = 0.0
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
DEFAULT_CHUNK_SIZE_M = 32.0


class WorldTurnTheDaySlice(ApiModel):
    """Read-only Market World slice backing *Turn the Day* in canonical RH Y-up metres."""

    world_id: str = WORLD_ID
    world_revision: str = "v1"
    game_slug: str = "turn-the-day"
    frame: CoordinateFrame = Field(default_factory=CoordinateFrame)
    town: TownDocument
    building_styles: dict[str, WorldSliceBuildingStyle]
    fixture_meta: dict[str, WorldSliceFixtureMeta]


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
                (-5.2, 3.0, 6.6),
                (-5.2, 1.4, -2.0),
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
                (20.8, 4.8, 10.6),
                (16.8, 1.2, -2.0),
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
                (-18.5, 5.0, 21.5),
                (-18.2, 1.5, 6.0),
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
                (0.0, 5.2, 20.5),
                (0.0, 2.2, 2.5),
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


def get_turn_the_day_slice() -> WorldTurnTheDaySlice:
    """Return a deep copy of the read-only *Turn the Day* Market World slice."""
    return _TURN_THE_DAY_SLICE.model_copy(deep=True)
