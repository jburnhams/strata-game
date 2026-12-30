"""A made-up world as OpenUSD, built from the things strata-taxonomy publishes.

    game world-usd out/market-town        writes market-town.usda and one file per building that can be entered

What is written, and why it is so:

- **One prim per thing, side by side in its building's frame**, not one inside the next. A fork that moves from a drawer
  to a table then keeps its path, and a drawer can be a rigid body with forks in it: USD's physics does not allow one
  rigid body under another. What holds a thing is a relationship (`strata:inside`, `on`, `partOf`, `attachedTo`).
- **A building's inside is a payload**, so the town opens without any, and each is loaded when somebody goes in. Its
  `view` variant says which is seen: `outside`, or `inside` with the outside taken away.
- **Shapes are plain boxes of the exact sizes published**, hollow where something can be inside. They are what is bumped
  into. With `--models`, what is seen is strata-etch's model of the thing, referenced from `models/`, and the boxes are its
  `proxy`; `strata:asset` names the model either way. The model is fitted as the web app fits it, and where it is not the
  size published the report says so: the published size is the one that is right.
- Frame and units are the world's own: right-handed, Y up, +Z to the front, metres. A prim's origin is the middle of its
  thing's base.

The files hold how a world starts. What moves in play is the game's own state, laid over them by thing id."""

import json
import math
from collections.abc import Iterable, Sequence
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from pydantic import Field
from strata_python.contracts import ApiModel
from strata_python.model3d.floorplan import WallBox
from strata_python.model3d.usd import ColliderBox, hollow_drawer_boxes, validate_stage

from strata_game.market_world import fixture_type, wall_boxes
from strata_game.world_models import Models
from strata_game.world_things import Pose, Thing, World, turned

# pxr has no complete type stubs.
# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false, reportUnknownArgumentType=false
# pyright: reportMissingTypeStubs=false, reportAttributeAccessIssue=false, reportMissingModuleSource=false

PANEL_M = 0.02  # how thick the boards of a cabinet, a drawer and a shelf are
LINE_M = 0.05  # how thick flat ground is drawn
NEAR_M = 0.001
# Etch makes these at one height, and the web app draws each at its own (`scene-builder.ts`).
MADE_HIGH_M = {"tree": 5.0, "bush": 1.1}
MISFIT, MISFIT_M = 0.15, 0.05  # how far a model may be from the size published, as a share and at the least
HOLDS = ("inside", "on", "partOf", "attachedTo")
LEADS_TO = ("start", "end", "opensOnto")
GROUND = ("ground-patch", "road", "bridge", "plot", "town")
MARKINGS = ("plot", "town")  # areas that are not a surface of their own
# The colours of the ground, as the web app draws it (`scene-builder.ts`): a town document says the surface, not a colour.
SURFACES = {
    "grass": "#6b9454",
    "cobble": "#a49d91",
    "road": "#545861",
    "water": "#4c86b3",
    "bridge": "#c9bfb0",
    "park": "#5c8c4a",
    "plaza": "#b8b1a3",
}
Vec3 = tuple[float, float, float]


class UsdReport(ApiModel):
    """What was written. `problems` is empty for a world that is all there and in its place."""

    root: str
    files: list[str]
    things: int
    bodies: int
    joints: int
    models: int = 0  # how many things are drawn as strata-etch's model of them
    missing: list[str] = Field(default_factory=list[str], description="Models the world names and Etch does not have.")
    averaged: list[str] = Field(default_factory=list[str], description="Models painted the average of their pictures.")
    misfits: list[str] = Field(default_factory=list[str], description="Models that are not the size published.")
    problems: list[str] = Field(default_factory=list[str])


@dataclass(frozen=True)
class _Usd:
    """The parts of pxr used here, imported when they are needed: the `usd` extra may not be installed."""

    Usd: Any
    Geom: Any
    Physics: Any
    Labels: Any
    Sdf: Any
    Gf: Any


def _usd() -> _Usd:
    try:
        from pxr import Gf, Sdf, Usd, UsdGeom, UsdPhysics, UsdSemantics
    except ImportError as e:
        raise ValueError("Writing OpenUSD needs the usd extra: uv sync --extra usd") from e
    return _Usd(Usd, UsdGeom, UsdPhysics, UsdSemantics, Sdf, Gf)


def _linear(colour: str) -> Vec3:
    """`#rrggbb` as USD's linear light."""

    def one(at: int) -> float:
        c = int(colour[at : at + 2], 16) / 255
        return round(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4, 5)

    return one(1), one(3), one(5)


def _name(thing: Thing) -> str:
    return thing.slug if thing.slug[0].isalpha() else f"_{thing.slug}"


# --- the shapes -------------------------------------------------------------------------------------------------------


def _board(id: str, low: Vec3, high: Vec3) -> ColliderBox | None:
    """The box between two corners, or None when there is nothing between them."""
    size = (high[0] - low[0], high[1] - low[1], high[2] - low[2])
    if min(size) < NEAR_M:
        return None
    return ColliderBox(id=id, center=tuple((a + b) / 2 for a, b in zip(low, high, strict=True)), size=size)  # type: ignore[arg-type]


def _drawer(part: Thing) -> list[ColliderBox]:
    """Boards round the space published: that is what must stay free."""
    v = part.usableVolume
    if v is None:
        return []
    boxes, _ = hollow_drawer_boxes(
        v.width + 2 * PANEL_M, v.height + PANEL_M, v.depth + 2 * PANEL_M, PANEL_M, offset=(v.x, v.y - PANEL_M, v.z)
    )
    return boxes


def _round_a_gap(size: Vec3, low: Vec3, high: Vec3) -> list[ColliderBox]:
    """A solid of `size` standing on the origin with a hole from `low` to `high`, open to the front."""
    w, h, d = size[0] / 2, size[1], size[2] / 2
    boards = [
        _board("below", (-w, 0, -d), (w, low[1], d)),
        _board("above", (-w, high[1], -d), (w, h, d)),
        _board("left", (-w, low[1], -d), (low[0], high[1], d)),
        _board("right", (high[0], low[1], -d), (w, high[1], d)),
        _board("back", (low[0], low[1], -d), (high[0], high[1], low[2])),
    ]
    return [b for b in boards if b]


def _shelves(t: Thing) -> list[ColliderBox]:
    """A back, two sides, and a board under each height things stand at."""
    size = t.box()
    w, h, d, p = size.width / 2, size.height, size.depth / 2, PANEL_M
    boards = [
        _board("back", (-w, 0, -d), (w, h, -d + p)),
        _board("left", (-w, 0, -d + p), (-w + p, h, d)),
        _board("right", (w - p, 0, -d + p), (w, h, d)),
        *(_board(f"shelf_{i}", (-w + p, y - p, -d + p), (w - p, y, d)) for i, y in enumerate(t.shelves)),
    ]
    return [b for b in boards if b]


def _solid(world: World, t: Thing) -> list[ColliderBox]:
    """The boxes a thing is made of, in its own frame."""
    if t.kind == "part":
        return _drawer(t)
    if t.kind in ("doorway", "opening", "room", "network-link", "road-segment") or t.size is None:
        return []  # a hole, the air in a room, or a line
    size = t.size
    if t.kind in GROUND:
        return [ColliderBox(id="ground", center=(0, -LINE_M / 2, 0), size=(size.width, LINE_M, size.depth))]
    if t.shelves:
        return _shelves(t)
    if size.height <= 0:
        raise ValueError(f"{t.id} is solid and has no height.")
    whole = (size.width, size.height, size.depth)
    for part in world.held(t.id, "part"):
        if (v := part.usableVolume) and part.joint:
            at, p = world.place(part, t.id), PANEL_M
            low = (at.x + v.x - v.width / 2 - p, at.y + v.y - p, at.z + v.z - v.depth / 2 - p)
            high = (at.x + v.x + v.width / 2 + p, at.y + v.y + v.height, at.z + v.z + v.depth / 2 + p)
            return _round_a_gap(whole, low, high)  # no fixture has two of them yet
    return [ColliderBox(id="body", center=(0, size.height / 2, 0), size=whole)]


# --- writing ----------------------------------------------------------------------------------------------------------


class _Writer:
    """One layer being written. `scope` is the prim its things are put under, whose frame is `frame`'s."""

    def __init__(
        self, u: _Usd, world: World, stage: Any, scope: str, frame: Thing | None, models: Models | None
    ) -> None:
        self.u, self.world, self.stage, self.scope, self.frame, self.models = u, world, stage, scope, frame, models
        self.bodies = self.joints = self.modelled = 0
        self.misfits: list[str] = []
        self.references: dict[str, str] = {}

    def path(self, thing: Thing) -> str:
        return f"{self.scope}/{_name(thing)}"

    def box(self, path: str, box: ColliderBox, colour: str, *, solid: bool = True, yaw: float = 0.0) -> Any:
        cube = self.u.Geom.Cube.Define(self.stage, path)
        cube.CreateSizeAttr(1.0)
        half = self.u.Gf.Vec3f(0.5, 0.5, 0.5)
        cube.CreateExtentAttr([-half, half])
        cube.AddTranslateOp().Set(self.u.Gf.Vec3d(*box.center))
        if yaw:
            cube.AddRotateYOp().Set(yaw)
        cube.AddScaleOp().Set(self.u.Gf.Vec3f(*box.size))
        if colour:
            cube.CreateDisplayColorAttr([self.u.Gf.Vec3f(*_linear(colour))])
        if solid:
            self.u.Physics.CollisionAPI.Apply(cube.GetPrim())
        return cube

    def thing(self, t: Thing) -> Any:
        """The prim of one thing: where it is, what it is and what holds it."""
        placed = t.pose is not None
        path = self.path(t)
        prim = (self.u.Geom.Xform if placed else self.u.Geom.Scope).Define(self.stage, path).GetPrim()
        if placed:
            at, xform = self.world.place(t, self.frame.id if self.frame else None), self.u.Geom.Xformable(prim)
            xform.AddTranslateOp().Set(self.u.Gf.Vec3d(at.x, at.y, at.z))
            if at.yaw % 360:
                xform.AddRotateYOp().Set(at.yaw)
        self._say(prim, t)
        return prim

    def _say(self, prim: Any, t: Thing) -> None:
        types = self.u.Sdf.ValueTypeNames

        def put(name: str, kind: Any, value: Any) -> None:
            prim.CreateAttribute(f"strata:{name}", kind).Set(value)

        put("instanceId", types.String, t.id)
        put("types", types.TokenArray, t.type)
        if t.name:
            prim.SetDisplayName(t.name)
        if t.description:
            prim.SetDocumentation(t.description)
        if t.concept:
            self.u.Labels.LabelsAPI.Apply(prim, "strata").CreateLabelsAttr().Set([t.concept])
        if t.contents:
            put("contents", types.Token, t.contents)
        if t.surface:
            put("surface", types.Token, t.surface)
        if t.game:
            put("game", types.Token, t.game)
        if t.usableVolume:
            v = t.usableVolume
            put("usableVolume:base", types.Double3, self.u.Gf.Vec3d(v.x, v.y, v.z))
            put("usableVolume:size", types.Double3, self.u.Gf.Vec3d(v.width, v.height, v.depth))
        if t.size:
            put("size", types.Double3, self.u.Gf.Vec3d(t.size.width, t.size.height, t.size.depth))
        if t.model.asset:
            asset = t.model.model_dump(mode="json", exclude_defaults=True)
            put("asset", types.String, json.dumps(asset, sort_keys=True))
        for word in HOLDS:
            holder = self.world.by_id.get(getattr(t, word) or "")
            # A payload cannot point out of itself: what holds a room is the prim the payload is on.
            if holder and holder is not self.frame:
                prim.CreateRelationship(f"strata:{word}").AddTarget(self.path(holder))
        for word in LEADS_TO:
            other = self.world.by_id.get(getattr(t, word) or "")
            if other and (self.frame is None or other.id in {x.id for x in self.world.within(self.frame.id)}):
                prim.CreateRelationship(f"strata:{word}").AddTarget(self.path(other))

    def model(self, t: Thing, under: Any) -> bool:
        """strata-etch's model of a thing, if there is one to use."""
        if self.models is None or any(p.joint for p in self.world.held(t.id, "part")):
            return False  # a model in one piece would hide a drawer and whatever is in it
        made = self.models.file(t, t.kind == "building" and self.world.in_a_row(t))
        if made is None:
            return False
        xform, hint = self.u.Geom.Xform.Define(self.stage, f"{under.GetPath()}/Model"), t.model.hint
        made_high = MADE_HIGH_M.get(fixture_type(t)) if t.kind == "fixture" else None
        scale = 1.0 if made.to_size else hint.model_scale * (t.box().height / made_high if made_high else 1.0)
        if hint.yaw_deg % 360:
            xform.AddRotateYOp().Set(hint.yaw_deg)
        xform.AddScaleOp().Set(self.u.Gf.Vec3f(scale, scale, scale))
        xform.CreatePurposeAttr(self.u.Geom.Tokens.render)
        self.references[str(xform.GetPath())] = f"{'../' if self.frame else './'}models/{made.name}"
        self.modelled += 1
        if not made.to_size:  # its eaves and steps reach past its walls, which are what was asked for
            self._measure(t, self.models.folder / made.name, scale, hint.yaw_deg)
        return True

    def export(self, file: Path) -> None:
        """The layer as a file. The models are referred to only now: a stage in memory has no folder to look for them in,
        and warns of each."""
        layer = self.u.Sdf.Layer.CreateAnonymous(".usda")
        layer.TransferContent(self.stage.GetRootLayer())
        for path, model in self.references.items():
            layer.GetPrimAtPath(path).referenceList.prependedItems.append(self.u.Sdf.Reference(model))
        layer.Export(str(file))

    def _measure(self, t: Thing, file: Path, scale: float, yaw: float) -> None:
        if t.size is None:
            return
        made = self.u.Usd.Stage.Open(str(file))
        cache = self.u.Geom.BBoxCache(self.u.Usd.TimeCode.Default(), [self.u.Geom.Tokens.default_])
        bound = cache.ComputeWorldBound(made.GetDefaultPrim())
        bound.Transform(self.u.Gf.Matrix4d().SetRotate(self.u.Gf.Rotation(self.u.Gf.Vec3d(0, 1, 0), yaw)))
        x, y, z = (float(n) * scale for n in bound.ComputeAlignedRange().GetSize())
        said = (t.size.width, t.size.height, t.size.depth)
        if t.kind == "building" and y >= t.size.height - MISFIT_M:
            y = t.size.height  # a building's height is that of its walls, and its roof is above them
        if any(abs(a - b) > max(MISFIT_M, MISFIT * b) for a, b in zip((x, y, z), said, strict=True)):
            wrote = " by ".join(f"{n:.2f}" for n in said)
            self.misfits.append(f"{t.id} is {wrote} m and its model {x:.2f} by {y:.2f} by {z:.2f} m")

    def solid(self, t: Thing, prim: Any) -> None:
        stand_in = self.model(t, prim)
        colour = t.colours.get("body") or t.colours.get("walls") or SURFACES.get(t.surface, "")
        for box in _solid(self.world, t):
            # A town's edge and a plot are where something is, not something to stand on.
            made = self.box(f"{prim.GetPath()}/{box.id}", box, colour, solid=t.kind not in MARKINGS)
            if t.kind in MARKINGS:
                made.CreatePurposeAttr(self.u.Geom.Tokens.guide)
            elif stand_in:
                made.CreatePurposeAttr(self.u.Geom.Tokens.proxy)
        if t.kind == "item" or t.joint:
            self.u.Physics.RigidBodyAPI.Apply(prim)
            self.bodies += 1
        if t.joint:
            self.joint(t)

    def line(self, t: Thing, prim: Any) -> None:
        """A link between two nodes, drawn for whoever looks at the file."""
        ends = [self.world.place(self.world.by_id[n]) for n in (t.start, t.end) if n]
        curve = self.u.Geom.BasisCurves.Define(self.stage, f"{prim.GetPath()}/line")
        points = [self.u.Gf.Vec3f(p.x, p.y + LINE_M, p.z) for p in ends]
        curve.CreateTypeAttr(self.u.Geom.Tokens.linear)
        curve.CreatePointsAttr(points)
        curve.CreateCurveVertexCountsAttr([len(points)])
        curve.CreateWidthsAttr([LINE_M])
        curve.SetWidthsInterpolation(self.u.Geom.Tokens.constant)
        curve.CreateExtentAttr(self.u.Geom.PointBased.ComputeExtent(points))
        curve.CreatePurposeAttr(self.u.Geom.Tokens.guide)

    def joint(self, t: Thing) -> None:
        """How a drawer slides or a door turns, against what it is part of."""
        j, whole = t.joint, self.world.by_id.get(t.holder or "")
        if j is None or whole is None:
            raise ValueError(f"{t.id} moves and is part of nothing.")
        axes = {"X": j.axis.x, "Y": j.axis.y, "Z": j.axis.z}
        along = [(name, n) for name, n in axes.items() if n]
        if len(along) != 1 or along[0][1] != 1:
            raise ValueError(f"{t.id} moves along {axes}: only a whole X, Y or Z is written.")
        slides = j.kind == "slide"
        kind = self.u.Physics.PrismaticJoint if slides else self.u.Physics.RevoluteJoint
        joint = kind.Define(self.stage, f"{self.path(t)}_joint")
        joint.CreateAxisAttr(along[0][0])
        joint.CreateLowerLimitAttr(j.lower)
        joint.CreateUpperLimitAttr(j.upper)
        joint.CreateBody0Rel().SetTargets([self.path(whole)])
        joint.CreateBody1Rel().SetTargets([self.path(t)])
        at = self.world.place(t, whole.id)
        joint.CreateLocalPos0Attr(self.u.Gf.Vec3f(at.x, at.y, at.z))
        half = math.radians(at.yaw) / 2
        joint.CreateLocalRot0Attr(self.u.Gf.Quatf(math.cos(half), 0, math.sin(half), 0))
        joint.CreateLocalPos1Attr(self.u.Gf.Vec3f(0, 0, 0))
        joint.CreateLocalRot1Attr(self.u.Gf.Quatf(1, 0, 0, 0))
        # Every pose is with its joint shut, so how far open it starts is said, and whoever plays the world opens it.
        opened = joint.GetPrim().CreateAttribute("strata:openness", self.u.Sdf.ValueTypeNames.Double)
        opened.Set(j.openness)
        self.joints += 1

    def walls(self, boxes: Iterable[tuple[Thing, WallBox]]) -> None:
        """Walls with their holes left out, each wall's pieces under its own prim."""
        for wall, b in boxes:
            at = self.world.place(wall, self.frame.id if self.frame else None)
            x, z = turned(b.x - at.x, b.z - at.z, -at.yaw)
            box = ColliderBox(id=b.id, center=(x, b.y - at.y, z), size=(b.width_m, b.height_m, b.depth_m))
            self.box(f"{self.path(wall)}/{b.id}", box, b.colour, yaw=b.yaw_deg - at.yaw)


def _stage(u: _Usd, root: str) -> Any:
    # Nothing is loaded while it is written: the payloads are not on disk yet.
    stage = u.Usd.Stage.CreateInMemory(u.Usd.Stage.LoadNone)
    u.Geom.SetStageUpAxis(stage, u.Geom.Tokens.y)
    u.Geom.SetStageMetersPerUnit(stage, 1.0)
    u.Physics.SetStageKilogramsPerUnit(stage, 1.0)
    stage.SetDefaultPrim(u.Geom.Xform.Define(stage, root).GetPrim())
    return stage


def _inside(u: _Usd, world: World, building: Thing, models: Models | None) -> _Writer:
    """The layer of one building's inside, in the building's frame."""
    stage = _stage(u, "/Inside")
    w = _Writer(u, world, stage, "/Inside", building, models)
    for t in world.within(building.id):
        prim = w.thing(t)
        if t.kind == "wall":
            continue
        w.solid(t, prim)
        if t.kind == "room":
            floor = ColliderBox(id="floor", center=(0, -LINE_M / 2, 0), size=(t.box().width, LINE_M, t.box().depth))
            w.box(f"{prim.GetPath()}/floor", floor, t.colours.get("floor", ""))
    w.walls(wall_boxes(world, building))
    return w


def write(world: World, folder: Path, models: Models | None = None) -> UsdReport:
    """Write `world` into `folder`, then read the files back and say what is wrong with them. `models` gives what is seen
    strata-etch's shapes; without it everything is plain boxes."""
    u = _usd()
    slug = world.id.rsplit(":", 1)[-1]
    stage = _stage(u, "/World")
    top = stage.GetPrimAtPath("/World")
    u.Usd.ModelAPI(top).SetKind("assembly")
    top.CreateAttribute("strata:worldId", u.Sdf.ValueTypeNames.String).Set(world.id)
    top.CreateAttribute("strata:revision", u.Sdf.ValueTypeNames.Int).Set(world.revision)
    u.Physics.Scene.Define(stage, "/World/physics").CreateGravityDirectionAttr(u.Gf.Vec3f(0, -1, 0))
    town = _Writer(u, world, stage, "/World", None, models)
    entered = [b for b in world.of_kind("building") if b.enterable]
    indoors = {t.id for b in entered for t in world.within(b.id)}
    layers: dict[str, _Writer] = {}
    for t in world.things:
        if t.id in indoors:
            continue
        prim = town.thing(t)
        if t.start and t.end:
            town.line(t, prim)
        if t.kind != "building":
            town.solid(t, prim)
            continue
        u.Usd.ModelAPI(prim).SetKind("component")
        shell = u.Geom.Xform.Define(stage, f"{prim.GetPath()}/Outside").GetPrim()
        stand_in = town.model(t, shell)
        for box in _solid(world, t):
            made = town.box(f"{shell.GetPath()}/{box.id}", box, t.colours.get("walls", ""))
            if stand_in:
                made.CreatePurposeAttr(u.Geom.Tokens.proxy)
        if t not in entered:
            continue
        layers[f"buildings/{t.slug}.usda"] = _inside(u, world, t, models)
        within = u.Geom.Xform.Define(stage, f"{prim.GetPath()}/Inside").GetPrim()
        within.GetPayloads().AddPayload(f"./buildings/{t.slug}.usda")
        view = prim.GetVariantSets().AddVariantSet("view")
        for name in ("outside", "inside"):
            view.AddVariant(name)
            view.SetVariantSelection(name)
            with view.GetVariantEditContext():
                # Shut away altogether: a hidden solid would still be in the way of whoever is inside.
                shell.SetActive(name == "outside")
                # Out of sight only: a fork in a drawer can still be found from the street.
                shown = u.Geom.Tokens.invisible if name == "outside" else u.Geom.Tokens.inherited
                u.Geom.Imageable(within).CreateVisibilityAttr(shown)
        view.SetVariantSelection("outside")
    (folder / "buildings").mkdir(parents=True, exist_ok=True)
    layers[f"{slug}.usda"] = town
    for name, layer in layers.items():
        layer.export(folder / name)
    writers = [town, *(w for w in layers.values() if w is not town)]
    root = folder / f"{slug}.usda"
    return UsdReport(
        root=str(root),
        files=sorted(layers),
        things=len(world.things),
        bodies=sum(w.bodies for w in writers),
        joints=sum(w.joints for w in writers),
        models=sum(w.modelled for w in writers),
        missing=models.missing if models else [],
        averaged=sorted(models.pictures) if models else [],
        misfits=[m for w in writers for m in w.misfits],
        problems=problems(world, root),
    )


# --- reading back -----------------------------------------------------------------------------------------------------


def problems(world: World, root: Path) -> list[str]:
    """What the files get wrong about `world`, read with every payload loaded: a thing missing or twice, one not where it
    was published, a relationship to nothing, a rigid body in another, an item outside what holds it."""
    u = _usd()
    stage = u.Usd.Stage.Open(str(root))
    found = [f"{i.path}: {i.message}" for i in validate_stage(stage).issues]
    prims: dict[str, Any] = {}
    cache = u.Geom.XformCache()
    for prim in stage.Traverse():
        if (attr := prim.GetAttribute("strata:instanceId")) and attr.HasValue():
            prims[str(attr.Get())] = prim
        for rel in prim.GetRelationships():
            found += [
                f"{prim.GetPath()} says {rel.GetName()} {t}, which is not there"
                for t in rel.GetTargets()
                if not stage.GetPrimAtPath(t.GetPrimPath())
            ]
        if prim.HasAPI(u.Physics.RigidBodyAPI):
            above = prim.GetParent()
            while above and not above.HasAPI(u.Physics.RigidBodyAPI):
                above = above.GetParent()
            if above:
                found.append(f"{prim.GetPath()} is a rigid body inside another, {above.GetPath()}")
    found += [f"{t.id} is not in the files" for t in world.things if t.id not in prims]
    # The writer has no prim to point at, so the files cannot show these.
    found += [
        f"{t.id} is {word} {other}, which is not in the world"
        for t in world.things
        for word in (*HOLDS, *LEADS_TO)
        if (other := getattr(t, word)) and other not in world.by_id and other != world.id
    ]
    for t in world.things:
        if t.pose is None or t.id not in prims:
            continue
        at, m = world.place(t), cache.GetLocalToWorldTransform(prims[t.id])
        moved = m.ExtractTranslation() - u.Gf.Vec3d(at.x, at.y, at.z)
        front, facing = m.TransformDir(u.Gf.Vec3d(0, 0, 1)), turned(0, 1, at.yaw)
        if moved.GetLength() > NEAR_M or math.dist((front[0], front[2]), facing) > NEAR_M:
            found.append(f"{t.id} is {moved.GetLength():.3f} m from where it was published")
    return found + [f"{t.id} sticks out of {t.holder}" for t in world.of_kind("item") if not _fits(world, t)]


def _fits(world: World, item: Thing) -> bool:
    """Whether an item is inside the space it is said to be in."""
    holder = world.by_id.get(item.inside or "")
    space = holder.usableVolume if holder else None
    if holder is None or space is None:
        return True
    # By way of the world, as an item may be placed in the frame of something other than what holds it.
    a, h = world.place(item), world.place(holder)
    x, z = turned(a.x - h.x, a.z - h.z, -h.yaw)
    at = Pose(x=x, y=a.y - h.y, z=z, yaw=a.yaw - h.yaw)
    size, turn = item.box(), math.radians(at.yaw)
    wide = abs(size.width * math.cos(turn)) + abs(size.depth * math.sin(turn))
    deep = abs(size.width * math.sin(turn)) + abs(size.depth * math.cos(turn))
    sides: Sequence[tuple[float, float, float]] = (
        (at.x - space.x, wide, space.width),
        (at.z - space.z, deep, space.depth),
    )
    return (
        all(abs(off) + size_ / 2 <= room / 2 + NEAR_M for off, size_, room in sides)
        and at.y >= space.y - NEAR_M
        and at.y + size.height <= space.y + space.height + NEAR_M
    )
