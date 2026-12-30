"""Freight Shift's job maker and rules: a level and a seed in, one job out, and whether a packed van can do its round.

A van floor of one-square tiles, loose cargo on the apron, and for later jobs a row of stops. The spec is learning-research
`games/freight-shift/`; this is its depot: fit, turning, corners and delivery order. The docks and airfield are not here.

The floor's `x` runs from the cab to the rear doors and `z` across the van. A piece's `cells` are its squares unturned, the
first being the dot it is held and turned about. A turn is a quarter, taking `(x, z)` to `(z, -x)`. Nothing is ever flipped.

`web/src/games/freight-shift/rules.ts` judges by the same rules. `web/src/mocks/freight-shift-runs.json`, written by
`tests/utils/freight_shift_runs.py`, holds the two to the same answers.
"""

import random
from collections.abc import Iterator, Sequence
from dataclasses import dataclass

from strata_python.contracts import ApiModel

Cell = tuple[int, int]

_ONE: tuple[Cell, ...] = ((0, 0),)
_TWO: tuple[Cell, ...] = ((0, 0), (1, 0))
_THREE: tuple[Cell, ...] = ((0, 0), (1, 0), (2, 0))
_CORNER: tuple[Cell, ...] = ((0, 0), (1, 0), (0, 1))
SHAPES: dict[str, tuple[Cell, ...]] = {
    "piano": ((0, 1), (0, 0), (1, 1)),  # a corner: keys across the front, long strings behind their left end
    "chaise-sofa": ((2, 0), (1, 0), (0, 0), (2, 1)),  # an L
    "corner-seat": _CORNER,
    "corner-seat-b": _CORNER,
    "corner-desk": _CORNER,
    "corner-counter": ((0, 0), (1, 0), (2, 0), (0, 1), (0, 2)),
    "curly-seat": ((1, 0), (0, 0), (1, 1), (2, 1)),  # an S: two seats that face opposite ways
    "stage-plane": ((1, 0), (0, 0), (2, 0), (1, 1)),  # a T: wings, and a tail behind them
    "canoe": ((0, 0), (1, 0), (2, 0), (3, 0)),
    "bench": _TWO,
    "sofa": _TWO,
    "bread-trolley": _TWO,
    "wardrobe": _TWO,
    "long-bench": _THREE,
    "rolled-rug": _THREE,
    "crate": _ONE,
    "tea-chest": _ONE,
    "harp": _ONE,
    "trunk-mask": _ONE,
    "trunk-drum": _ONE,
    "trunk-crown": _ONE,
}
"""Each model's footprint, which is that of its base in strata-etch's `makers/freight_cargo.py`."""


class Piece(ApiModel):
    id: str
    cargo: str  # the model's name, a key of SHAPES
    cells: list[Cell]
    turn: int  # quarters it starts turned by
    stop: int  # which stop it is for, from 1; 0 in a job that only has to fit


class Job(ApiModel):
    id: str
    name: str
    columns: int  # cab to doors
    rows: int  # across
    pieces: list[Piece]
    stops: list[str]  # the places called at, in order; none in a job that only has to fit


class Pose(ApiModel):
    x: int
    z: int
    turn: int


def piece(ident: str, cargo: str, turn: int = 0, stop: int = 0) -> Piece:
    return Piece(id=ident, cargo=cargo, cells=list(SHAPES[cargo]), turn=turn, stop=stop)


def turned(cell: Cell, turn: int) -> Cell:
    x, z = cell
    for _ in range(turn % 4):
        x, z = z, -x
    return x, z


def squares(one: Piece, pose: Pose) -> list[Cell]:
    """The squares a piece covers with its dot on (x, z)."""
    ax, az = one.cells[0]
    out: list[Cell] = []
    for x, z in one.cells:
        dx, dz = turned((x - ax, z - az), pose.turn)
        out.append((pose.x + dx, pose.z + dz))
    return out


def fits(job: Job, one: Piece, pose: Pose, taken: set[Cell]) -> bool:
    return all(0 <= x < job.columns and 0 <= z < job.rows and (x, z) not in taken for x, z in squares(one, pose))


def blocked(job: Job, packed: dict[str, Pose]) -> tuple[int, str, str] | None:
    """The first stop that cannot be made: (stop, what is wanted, what is in its way). None when the round can be driven.

    A due piece slides straight to the doors, so every square between each of its own and the doors must be empty. Any
    order within a stop will do, and taking one out never gets in another's way."""
    aboard = {one.id: squares(one, packed[one.id]) for one in job.pieces}
    for stop in range(1, len(job.stops) + 1):
        due = [one.id for one in job.pieces if one.stop == stop]
        while due:
            stuck: list[tuple[str, str]] = []  # each due piece that cannot leave, with what stops it
            for ident in due:
                path = {(far, z) for x, z in aboard[ident] for far in range(x + 1, job.columns)}
                others = [other for other, cells in aboard.items() if other != ident and path.intersection(cells)]
                if not others:
                    del aboard[ident]
                    due.remove(ident)
                    break
                stuck.append((ident, others[0]))
            else:
                return (stop, *stuck[0])
    return None


def _poses(job: Job, one: Piece) -> Iterator[Pose]:
    seen: set[frozenset[Cell]] = set()
    for turn in range(4):
        for x in range(job.columns):
            for z in range(job.rows):
                pose = Pose(x=x, z=z, turn=turn)
                covered = frozenset(squares(one, pose))
                if covered not in seen:  # a bench turned twice about one end is the same bench about the other
                    seen.add(covered)
                    yield pose


def layouts(job: Job, rng: random.Random | None = None) -> Iterator[dict[str, Pose]]:
    """Every way of getting all of it in, biggest pieces first, whether or not the round can then be driven."""
    order = sorted(job.pieces, key=lambda one: -len(one.cells))

    def place(at: int, taken: set[Cell], so_far: dict[str, Pose]) -> Iterator[dict[str, Pose]]:
        if at == len(order):
            yield dict(so_far)
            return
        one = order[at]
        options = list(_poses(job, one))
        if rng:
            rng.shuffle(options)
        for pose in options:
            if fits(job, one, pose, taken):
                so_far[one.id] = pose
                yield from place(at + 1, taken | set(squares(one, pose)), so_far)
                del so_far[one.id]

    yield from place(0, set(), {})


def solve(job: Job) -> dict[str, Pose] | None:
    return next((packed for packed in layouts(job) if blocked(job, packed) is None), None)


def lie(one: Piece, turn: int) -> frozenset[Cell]:
    """The shape a piece makes turned by this much, wherever it is: a bench half round lies as it did."""
    cells = [turned(cell, turn) for cell in one.cells]
    left, top = min(x for x, _ in cells), min(z for _, z in cells)
    return frozenset((x - left, z - top) for x, z in cells)


def turns_needed(job: Job) -> int | None:
    """The fewest pieces that must be turned from how they start to do the job; None when it cannot be done."""
    start = {one.id: lie(one, one.turn) for one in job.pieces}
    fewest: int | None = None
    for packed in layouts(job):
        turns = sum(lie(one, packed[one.id].turn) != start[one.id] for one in job.pieces)
        if (fewest is None or turns < fewest) and blocked(job, packed) is None:
            fewest = turns
            if not fewest:
                break
    return fewest


@dataclass(frozen=True)
class Recipe:
    name: str
    floors: tuple[tuple[int, int], ...]  # (columns, rows) it can ask for
    loads: tuple[tuple[str, ...], ...]  # and what it can put on the apron
    stops: int = 0
    turns: tuple[int, int] = (0, 9)  # the fewest and most pieces that may have to be turned


NO_TURN, ONE_TURN, TURNS = (0, 0), (1, 1), (2, 9)

CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "both_in": (  # two things, squares to spare, nothing to turn
        Recipe("Two things", ((3, 2),), (("sofa", "crate"), ("piano", "crate"), ("sofa", "bench")), turns=NO_TURN),
        Recipe(
            "Two big things",
            ((4, 2),),
            (("piano", "bench"), ("piano", "sofa"), ("long-bench", "wardrobe")),
            turns=NO_TURN,
        ),
    ),
    "fuller": (  # three things, a fuller van, still nothing to turn
        Recipe(
            "Three things",
            ((3, 2),),
            (("piano", "crate", "tea-chest"), ("long-bench", "bench", "crate"), ("sofa", "bench", "wardrobe")),
            turns=NO_TURN,
        ),
        Recipe(
            "A fuller van",
            ((4, 2),),
            (("piano", "long-bench", "crate"), ("rolled-rug", "sofa", "bench"), ("piano", "wardrobe", "bench")),
            turns=NO_TURN,
        ),
    ),
    "turn": (  # two things, one of which must be turned
        Recipe(
            "Turn it round",
            ((3, 2),),
            (("long-bench", "bench"), ("long-bench", "sofa"), ("long-bench", "wardrobe")),
            turns=ONE_TURN,
        ),
        Recipe(
            "Turn to fit",
            ((4, 2), (3, 3)),
            (("canoe", "long-bench"), ("canoe", "bench"), ("rolled-rug", "sofa")),
            turns=ONE_TURN,
        ),
    ),
    "busy": (  # more things, still only one to turn
        Recipe(
            "One to turn",
            ((3, 2), (4, 2)),
            (
                ("long-bench", "bench", "crate"),
                ("rolled-rug", "sofa", "crate"),
                ("long-bench", "sofa", "harp"),
            ),
            turns=ONE_TURN,
        ),
        Recipe(
            "A tight load",
            ((4, 2), (3, 3)),
            (
                ("long-bench", "bench", "sofa", "crate"),
                ("rolled-rug", "wardrobe", "bench", "harp"),
                ("canoe", "long-bench", "crate"),
            ),
            turns=ONE_TURN,
        ),
    ),
    "spins": (  # several to turn
        Recipe(
            "Turn and turn again",
            ((3, 2), (4, 2)),
            (
                ("long-bench", "sofa"),
                ("long-bench", "sofa", "crate"),
                ("long-bench", "wardrobe", "crate"),
            ),
            turns=TURNS,
        ),
        Recipe(
            "All turned about",
            ((4, 2), (3, 3)),
            (
                ("canoe", "sofa", "bench"),
                ("long-bench", "rolled-rug", "bench"),
                ("canoe", "wardrobe", "sofa"),
            ),
            turns=TURNS,
        ),
    ),
    "corners": (
        Recipe("Two corners", ((3, 2),), (("corner-seat", "corner-seat-b"), ("corner-seat", "corner-desk"))),
        Recipe(
            "Corners and more",
            ((3, 3), (4, 2)),
            (
                ("corner-seat", "corner-seat-b", "bench"),
                ("corner-seat", "long-bench", "bench"),
                ("corner-desk", "corner-seat-b", "sofa"),
            ),
        ),
    ),
    "shapes": (
        Recipe(
            "Funny shapes",
            ((3, 3), (4, 2)),
            (
                ("piano", "corner-desk", "crate"),
                ("stage-plane", "corner-desk"),
                ("curly-seat", "bench", "crate"),
                ("chaise-sofa", "corner-seat", "tea-chest"),
            ),
        ),
        Recipe(
            "Funny shapes, full van",
            ((3, 3), (4, 3)),
            (
                ("corner-counter", "corner-desk", "crate"),
                ("corner-counter", "bench", "sofa"),
                ("piano", "chaise-sofa", "corner-seat", "crate"),
                ("canoe", "stage-plane", "corner-desk", "crate"),
                ("curly-seat", "piano", "wardrobe", "harp"),
            ),
        ),
    ),
    "stops": (
        Recipe(
            "Two stops",
            ((3, 1), (4, 1)),
            (("trunk-mask", "trunk-drum", "trunk-crown"), ("crate", "bench", "harp")),
            stops=2,
        ),
        Recipe(
            "Three stops",
            ((3, 2), (4, 2)),
            (
                ("bench", "sofa", "crate", "tea-chest"),
                ("corner-seat", "harp", "bread-trolley", "crate"),
                ("corner-desk", "tea-chest", "sofa"),
            ),
            stops=3,
        ),
    ),
}
"""The levels by chapter. The words of each are in `web/src/games/freight-shift/chapters.json`."""

LADDER: tuple[Recipe, ...] = tuple(recipe for recipes in CHAPTERS.values() for recipe in recipes)
PLACES: tuple[str, ...] = ("theatre", "bakery", "school")


def make(level: int, seed: int) -> Job:
    """The job for a level (from 1) and a seed; the same two always give the same job. A job with stops has at least one
    way of getting everything in that cannot be unloaded, so the order is something to think about."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"Freight Shift has levels 1 to {len(LADDER)}, not {level}.")
    recipe, rng = LADDER[level - 1], random.Random(f"freight:{level}:{seed}")  # noqa: S311  (a repeatable job, not security)
    while True:
        columns, rows = rng.choice(recipe.floors)
        load: Sequence[str] = rng.choice(recipe.loads)
        stops = rng.sample(PLACES, recipe.stops)
        due = [1 + n % recipe.stops if recipe.stops else 0 for n in range(len(load))]
        rng.shuffle(due)
        job = Job(
            id=f"made-{level}-{seed}",
            name=recipe.name,
            columns=columns,
            rows=rows,
            pieces=[
                piece(f"p{n}", cargo, turn=rng.randrange(4), stop=stop)
                for n, (cargo, stop) in enumerate(zip(load, due, strict=True))
            ],
            stops=stops,
        )
        needed = turns_needed(job)
        if needed is None or not recipe.turns[0] <= needed <= recipe.turns[1]:
            continue
        if not recipe.stops or any(blocked(job, packed) for packed in layouts(job)):
            return job
