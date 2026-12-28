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
        Recipe("A closer look", 4, 2, length=8, camera="near"),
        Recipe("Peep over", 4, 3, length=10, camera="near"),
        Recipe("Just off the edge", 5, 2, length=12, camera="near"),
        Recipe("Off the edge", 5, 3, length=14, camera="near"),
        Recipe("Wide hedges", 5, 4, length=16, camera="near"),
    ),
    "close-mud": (
        Recipe("One puddle", 4, 2, length=10, traps=1, camera="near"),
        Recipe("Muddy edge", 5, 2, length=12, traps=1, camera="near"),
        Recipe("Two puddles", 5, 3, length=16, traps=2, camera="near"),
        Recipe("Soggy path", 5, 4, length=18, traps=2, camera="near"),
    ),
    "close-keys": (
        Recipe("A near gate", 4, 2, length=12, gate=True, camera="near"),
        Recipe("Which way for the key", 5, 3, length=14, gate=True, camera="near"),
        Recipe("Long fetch", 5, 4, length=18, gate=True, camera="near"),
        Recipe("Muddy key", 5, 3, length=20, traps=1, gate=True, camera="near"),
    ),
    "big": (
        Recipe("A bigger garden", 6, 3, length=20, camera="near"),
        Recipe("Far corner", 6, 4, length=22, camera="near"),
        Recipe("Big and muddy", 6, 4, length=24, traps=1, camera="near"),
        Recipe("Big garden", 6, 4, length=28, traps=2, camera="near"),
        Recipe("Great garden", 7, 4, length=32, traps=2, camera="near"),
    ),
    "inside": (
        Recipe("Come down inside", 3, 1, length=4, camera="behind"),
        Recipe("Turn and walk", 3, 1, length=6, camera="behind"),
        Recipe("Two turns", 3, 2, length=8, camera="behind"),
        Recipe("A little further", 4, 1, length=10, camera="behind"),
        Recipe("Round you go", 4, 2, length=12, camera="behind"),
    ),
    "turns": (
        Recipe("Left or right", 4, 2, length=12, camera="behind"),
        Recipe("Think and turn", 4, 3, length=14, camera="behind"),
        Recipe("Twisty", 5, 2, length=16, camera="behind"),
        Recipe("Twistier", 5, 3, length=18, camera="behind"),
    ),
    "inside-mud": (
        Recipe("Watch your feet", 4, 2, length=12, traps=1, camera="behind"),
        Recipe("Puddle ahead", 4, 3, length=14, traps=1, camera="behind"),
        Recipe("Among the hedges", 4, 3, length=16, traps=2, camera="behind"),
        Recipe("Squelch", 5, 3, length=20, traps=2, camera="behind"),
    ),
    "inside-keys": (
        Recipe("Key inside", 4, 2, length=12, gate=True, camera="behind"),
        Recipe("Back to the gate", 4, 3, length=14, gate=True, camera="behind"),
        Recipe("Deep fetch", 5, 3, length=18, gate=True, camera="behind"),
        Recipe("Key and puddle", 5, 3, length=20, traps=1, gate=True, camera="behind"),
    ),
    "trail": (
        Recipe("Fading slowly", 4, 2, length=14, trail=24, camera="behind"),
        Recipe("Fading", 4, 3, length=16, trail=16, camera="behind"),
        Recipe("Fading faster", 5, 3, length=18, trail=12, camera="behind"),
        Recipe("Nearly gone", 5, 3, length=20, traps=1, trail=8, camera="behind"),
    ),
    "looks": (
        Recipe("Three looks", 4, 3, length=16, zooms=3, trail=16, camera="behind"),
        Recipe("Choose your moment", 5, 3, length=18, zooms=3, trail=12, camera="behind"),
        Recipe("Two looks", 5, 3, length=20, zooms=2, trail=12, camera="behind"),
        Recipe("Save one", 5, 4, length=22, traps=1, zooms=2, trail=8, camera="behind"),
    ),
    "quick": (
        Recipe("Look quickly", 4, 2, length=12, camera="behind", study=30, zooms=3, trail=16),
        Recipe("Half a minute", 4, 3, length=16, camera="behind", study=30, zooms=3, trail=12),
        Recipe("A bit quicker", 5, 3, length=18, camera="behind", study=25, zooms=2, trail=12),
        Recipe("Sharp eyes", 5, 3, length=22, traps=1, camera="behind", study=20, zooms=2, trail=8),
    ),
    "memory": (
        Recipe("Short memory", 3, 2, length=8, overview=False, camera="behind", study=30, zooms=3, trail=16),
        Recipe("Remember it", 4, 2, length=12, overview=False, camera="behind", study=30, zooms=3, trail=12),
        Recipe("Only two looks", 4, 3, length=14, traps=1, overview=False, camera="behind", study=20, zooms=2, trail=8),
        Recipe("Hold it in your head", 5, 3, length=16, overview=False, camera="behind", study=25, zooms=2, trail=8),
        Recipe("From memory", 5, 4, length=20, traps=2, overview=False, camera="behind", study=20, zooms=1, trail=4),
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
    best: tuple[int, maze.Design, list[maze.Cell], tuple[maze.Cell, maze.Cell] | None] | None = None
    for _ in range(20):
        made = maze.design(recipe.size, aim, rng, iters=300)
        if made.error:
            continue
        traps = lay_traps(made.grid, made.start, made.goal, recipe.traps, rng)
        lock = lay_gate(made.grid, made.start, made.goal, traps, rng) if recipe.gate else None
        if len(traps) == recipe.traps and (lock is not None or not recipe.gate):
            # The annealing only aims at a length, so the nearest of the tries is kept: the ladder climbs by it.
            walk = maze.shortest_path(made.grid, made.start, made.goal, set(traps)) or []
            off = abs(len(walk) - 1 - recipe.length) if recipe.length else 0
            if best is None or off < best[0]:
                best = (off, made, traps, lock)
            if off <= 2:
                break
    if best is not None:
        _, made, traps, lock = best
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
