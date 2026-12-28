"""The Treasure Maze's chapters and maze maker: a level and a seed in, one maze out, with a safe way to the treasure.

The spec is learning-research `games/treasure-maze/README.md`. Carving, ways through and the annealing that shapes a
maze to its recipe are `strata_python.games.maze`; what a level asks (traps, how the camera looks, what help there is)
is here. The levels made by hand are in `web/src/games/treasure-maze/levels.json`, first written by
`tests/utils/treasure_maze_levels.py` from these recipes and free to change by hand.
"""

import itertools
import random
from dataclasses import dataclass
from typing import Literal

from strata_python.contracts import ApiModel
from strata_python.games import maze

Camera = Literal["whole", "near", "behind"]


@dataclass(frozen=True)
class Recipe:
    name: str
    size: int  # rooms each way
    choices: int  # splits on the way there
    length: int | None = None  # steps between cells on the way there
    traps: int = 0
    point: bool = False  # the maze itself can be pressed to walk
    camera: Camera = "whole"
    study: int | None = None  # seconds to look before setting off; None for until the first move
    zooms: int | None = None  # looks from above on the way; None for as many as liked
    overview: bool = True  # the little map in the corner
    trail: int | None = None  # steps the trail lasts; None for the whole go
    gate: bool = False  # a locked gate on the way, with its key down a side path


class Spot(ApiModel):
    x: int
    y: int


class MazeOut(ApiModel):
    """One maze, in the shape of the game's own `levels.json`."""

    id: str
    name: str
    chapter: str
    grid: list[str]
    start: Spot
    facing: maze.Heading
    treasure: Spot
    traps: list[Spot]
    point: bool
    camera: Camera
    study: int | None
    zooms: int | None
    overview: bool
    trail: int | None
    key: Spot | None = None
    gate: Spot | None = None


def _start(name: str, size: int, choices: int) -> Recipe:
    return Recipe(name, size, choices, point=True)


# A chapter brings in one new thing, and the mazes in it are of a kind. `web/src/games/treasure-maze/chapters.json` has
# their titles and hints. A first guess, to move when children have played them.
CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "find": (_start("In you go", 3, 1), _start("Round the corner", 3, 2), _start("Two turnings", 4, 2)),
    "arrows": (Recipe("Arrows only", 4, 2), Recipe("Deeper in", 4, 3), Recipe("The long hedge", 5, 3)),
    "mud": (
        Recipe("Mind the mud", 4, 2, traps=1),
        Recipe("Sticky corners", 4, 3, traps=2),
        Recipe("Bog", 5, 3, traps=3),
    ),
    "keys": (
        Recipe("The garden gate", 4, 2, gate=True),
        Recipe("Fetch it first", 4, 3, gate=True),
        Recipe("Key in the mud", 5, 3, traps=1, gate=True),
    ),
    "close": (
        Recipe("A closer look", 5, 3, camera="near"),
        Recipe("Off the edge", 5, 4, traps=1, camera="near"),
        Recipe("Big garden", 6, 4, traps=2, camera="near"),
    ),
    "inside": (
        Recipe("Come down inside", 3, 1, camera="behind"),
        Recipe("Left or right", 4, 2, camera="behind"),
        Recipe("Among the hedges", 4, 3, traps=1, camera="behind"),
    ),
    "quick": (
        Recipe("Look quickly", 4, 2, camera="behind", study=30, zooms=3, overview=False, trail=16),
        Recipe("Only two looks", 4, 3, traps=1, camera="behind", study=20, zooms=2, overview=False, trail=8),
        Recipe("From memory", 5, 4, traps=2, camera="behind", study=20, zooms=1, overview=False, trail=4),
    ),
}
LADDER: tuple[Recipe, ...] = tuple(itertools.chain.from_iterable(CHAPTERS.values()))


def chapter_of(level: int) -> str:
    return [chapter for chapter, recipes in CHAPTERS.items() for _ in recipes][level - 1]


def _spot(cell: maze.Cell) -> Spot:
    return Spot(x=cell[0], y=cell[1])


def lay_traps(grid: list[str], start: maze.Cell, goal: maze.Cell, count: int, rng: random.Random) -> list[maze.Cell]:
    """Up to `count` traps that leave a way through, the first on the tempting short way where there is another.

    Never beside the start, nor in a room next to it (one press of an arrow walks a whole room): a child should get going
    before anything happens to them."""
    short = maze.shortest_path(grid, start, goal) or []
    beside = maze.neighbours(grid, start)
    next_rooms = [(2 * x - start[0], 2 * y - start[1]) for x, y in beside]
    kept = {start, goal, *beside, *next_rooms}
    open_rooms = [c for c in maze.rooms(len(grid) // 2) if c not in kept]
    tempting = [c for c in short if c in open_rooms]
    rng.shuffle(tempting)
    rng.shuffle(open_rooms)
    traps: list[maze.Cell] = []
    for cell in (*tempting, *open_rooms):
        if len(traps) < count and cell not in traps and maze.shortest_path(grid, start, goal, {*traps, cell}):
            traps.append(cell)
    return traps


def lay_gate(
    grid: list[str], start: maze.Cell, goal: maze.Cell, traps: list[maze.Cell], rng: random.Random
) -> tuple[maze.Cell, maze.Cell] | None:
    """A gate that shuts the only safe way, and a key down a dead end on this side of it: `(gate, key)`, or None.

    The gate stands in a passage between two rooms, as far along as leaves somewhere to hide the key."""
    walk = maze.shortest_path(grid, start, goal, set(traps)) or []
    # Cells with one odd and one even number are the passages between rooms. Not the first, so there is room to set off.
    passages = [c for c in walk[2:] if sum(c) % 2]
    off_the_way = [c for c in maze.rooms(len(grid) // 2) if c not in walk and c not in traps]
    for gate in reversed(passages):
        shut = {gate, *traps}
        if maze.shortest_path(grid, start, goal, shut):
            continue  # there is a way round
        ends = [
            c for c in off_the_way if len(maze.neighbours(grid, c)) == 1 and maze.shortest_path(grid, start, c, shut)
        ]
        if ends:
            return gate, rng.choice(ends)
    return None


def make(level: int, seed: int) -> MazeOut:
    """A maze for this level: always the same one for the same two numbers."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"The Treasure Maze has levels 1 to {len(LADDER)}, not {level}.")
    recipe = LADDER[level - 1]
    rng = random.Random(f"treasure-maze:{level}:{seed}")  # noqa: S311  (the same maze again, not a secret)
    # A trap needs another way round, so there are walls down for it.
    aim = maze.Aim(choices=recipe.choices, length=recipe.length, loops=recipe.traps)
    for _ in range(20):
        made = maze.design(recipe.size, aim, rng, iters=300)
        if made.error:
            continue
        traps = lay_traps(made.grid, made.start, made.goal, recipe.traps, rng)
        lock = lay_gate(made.grid, made.start, made.goal, traps, rng) if recipe.gate else None
        if len(traps) == recipe.traps and (lock is not None or not recipe.gate):
            return MazeOut(
                id=f"made-{level}-{seed}",
                name=recipe.name,
                chapter=chapter_of(level),
                grid=made.grid,
                start=_spot(made.start),
                facing=maze.facing(made.grid, made.start),
                treasure=_spot(made.goal),
                traps=[_spot(cell) for cell in traps],
                point=recipe.point,
                camera=recipe.camera,
                study=recipe.study,
                zooms=recipe.zooms,
                overview=recipe.overview,
                trail=recipe.trail,
                gate=_spot(lock[0]) if lock else None,
                key=_spot(lock[1]) if lock else None,
            )
    raise RuntimeError(f"No maze for level {level}, seed {seed}.")
