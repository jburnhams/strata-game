"""A made-up world as strata-taxonomy publishes it: a flat list of things, each with one holder and a pose.

The form is strata-taxonomy's (`docs/game-worlds.md` there) and is checked there before a world is published, so this
reads only what a builder here needs and ignores the rest: a new field or kind of thing must not stop a game. Every pose
is of the middle of the base, right-handed, Y up, +Z to the front, in metres and degrees."""

import math
from collections.abc import Iterator, Mapping
from typing import Annotated, Any, Literal

from pydantic import BeforeValidator, Field
from strata_python.contracts import ApiModel
from strata_python.model3d.town import AssetRef

INSTANCE = "urn:strata:instance:"
CONCEPT = "urn:strata:concept:"

Vec3 = tuple[float, float, float]


def _listed(value: object) -> object:
    return [value] if isinstance(value, str) else value


class Pose(ApiModel):
    """Where a thing is in the frame of `of`, which is the world's when absent."""

    of: str | None = None
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0
    yaw: float = 0.0


class Size(ApiModel):
    width: float = Field(gt=0.0)
    height: float = Field(default=0.0, ge=0.0)  # an area has none
    depth: float = Field(gt=0.0)


class Axis(ApiModel):
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0


class Joint(ApiModel):
    """`slide` in metres, `hinge` in degrees; `openness` is how far open it starts, 0 to 1."""

    kind: Literal["slide", "hinge"]
    axis: Axis
    lower: float
    upper: float
    openness: float = Field(default=0.0, ge=0.0, le=1.0)


class UsableVolume(Size):
    x: float = 0.0
    y: float = 0.0
    z: float = 0.0


class Hint(ApiModel):
    """How a model from strata-etch is fitted to its thing."""

    model_scale: float = Field(default=1.0, gt=0.0)
    yaw_deg: float = 0.0
    supports_lod: bool = False
    colour: str = ""
    material: str = ""


class Model(ApiModel):
    asset: AssetRef | None = None
    hint: Hint = Field(default_factory=Hint)


class Thing(ApiModel):
    id: str
    type: Annotated[list[str], BeforeValidator(_listed)] = Field(min_length=1)
    name: str = ""
    description: str = ""
    concept: str = ""
    inside: str | None = None
    on: str | None = None
    partOf: str | None = None
    attachedTo: str | None = None
    pose: Pose | None = None
    size: Size | None = None
    start: str | None = None
    end: str | None = None
    opensOnto: str | None = None
    joint: Joint | None = None
    usableVolume: UsableVolume | None = None
    shelves: list[float] = Field(default_factory=list[float])
    contents: Literal["known", "unknown"] | None = None
    enterable: bool = False
    game: str | None = None
    surface: str = ""
    flow: Axis | None = None
    use: str = "none"
    colours: dict[str, str] = Field(default_factory=dict[str, str])
    shape: str = ""
    model: Model = Field(default_factory=Model)
    detail: int = 1

    @property
    def kind(self) -> str:
        """What it is; the other types are roles it has."""
        return self.type[0]

    @property
    def holder(self) -> str | None:
        return self.inside or self.on or self.partOf or self.attachedTo

    @property
    def slug(self) -> str:
        """Its own name, as ids are written in this app: `cabinet-4201` is `cabinet_4201`."""
        return self.id.removeprefix(INSTANCE).replace("-", "_")

    def box(self) -> Size:
        if self.size is None:
            raise ValueError(f"{self.id} has no size.")
        return self.size


class WorldThings(ApiModel):
    """A published world. `revision` is absent from a draft."""

    id: str
    name: str
    revision: int = 0
    size: Size
    things: list[Thing]


def turned(x: float, z: float, degrees: float) -> tuple[float, float]:
    """`(x, z)` turned about the vertical, so that +Z at 90 degrees points along +X."""
    a = math.radians(degrees)
    return x * math.cos(a) + z * math.sin(a), z * math.cos(a) - x * math.sin(a)


EAVES_M = 0.9  # two roofs' overhangs together


class World:
    """The things of a world, found by id and by what holds them, and where each is."""

    def __init__(self, document: Mapping[str, Any]) -> None:
        read = WorldThings.model_validate(document)
        self.id, self.name, self.revision, self.size = read.id, read.name, read.revision, read.size
        self.things = read.things
        self.by_id = {t.id: t for t in read.things}
        self._held: dict[str, list[Thing]] = {}
        for t in read.things:
            if t.holder is not None:
                self._held.setdefault(t.holder, []).append(t)

    def of_kind(self, *kinds: str) -> list[Thing]:
        return [t for t in self.things if t.kind in kinds]

    def held(self, id: str, *kinds: str) -> list[Thing]:
        """What `id` holds directly, in the document's order."""
        return [t for t in self._held.get(id, []) if not kinds or t.kind in kinds]

    def within(self, id: str) -> Iterator[Thing]:
        """Everything `id` holds, however deep, each after its holder."""
        for t in self._held.get(id, []):
            yield t
            yield from self.within(t.id)

    def holder_of_kind(self, thing: Thing, kind: str) -> Thing | None:
        """The nearest thing of `kind` that holds `thing`."""
        at = self.by_id.get(thing.holder or "")
        while at is not None and at.kind != kind:
            at = self.by_id.get(at.holder or "")
        return at

    def place(self, thing: Thing, frame: str | None = None) -> Pose:
        """Where `thing` is in the frame of `frame` (the world's when None), with every joint shut."""
        if thing.id == frame:
            return Pose()
        if thing.pose is None:
            raise ValueError(f"{thing.id} is in no known place.")
        x, y, z, yaw = thing.pose.x, thing.pose.y, thing.pose.z, thing.pose.yaw
        of = thing.pose.of
        while of != frame:
            if of is None:
                raise ValueError(f"{thing.id} is not placed in the frame of {frame}.")
            outer = self.by_id[of].pose
            if outer is None:
                raise ValueError(f"{of} is in no known place.")
            x, z = turned(x, z, outer.yaw)
            x, y, z, yaw = x + outer.x, y + outer.y, z + outer.z, yaw + outer.yaw
            of = outer.of
        return Pose(of=frame, x=_tidy(x), y=_tidy(y), z=_tidy(z), yaw=yaw)

    def in_a_row(self, building: Thing) -> bool:
        """Whether another building stands so near its left or right side that eaves over both would meet."""
        if building.pose is None or building.size is None:
            return False
        at, own = self.place(building), building.size
        for other in self.of_kind("building"):
            if other.id == building.id or other.pose is None or other.size is None:
                continue
            there = self.place(other)
            quarters = (there.yaw - at.yaw) / 90
            if abs(quarters - round(quarters)) > 0.01:  # at an angle no two walls meet
                continue
            across, along = (
                (other.size.depth, other.size.width) if round(quarters) % 2 else (other.size.width, other.size.depth)
            )
            x, z = turned(there.x - at.x, there.z - at.z, -at.yaw)
            if abs(x) - (own.width + across) / 2 < EAVES_M and abs(z) < (own.depth + along) / 2:
                return True
        return False


def _tidy(value: float) -> float:
    """A tenth of a millimetre is exact enough, and never -0.0."""
    return round(value, 4) + 0.0
