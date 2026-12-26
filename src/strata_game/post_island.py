"""Post Island's map maker: a level and a seed in, fresh maps out, each one proved and measured before it is served.

A level is a recipe: the size of the island, which cards there are, how long the shortest plan is and what stands in the
way. Simulated annealing (`strata_python.search.anneal_state`) starts from a scattering of trees and water and changes one
thing at a time until the map fits the recipe. Every step is scored by a solver that finds all the shortest plans, so a map
that cannot be done, or that can be done some easier way, never gets out.

The rules are those of `web/src/games/post-island/rules.ts`. `web/src/mocks/post-island-runs.json`, written by
`tests/utils/post_island_runs.py`, holds the two to the same answers.
"""

import itertools
import random
from collections.abc import Iterator, Sequence
from dataclasses import dataclass
from functools import lru_cache
from typing import Literal, NamedTuple

from strata_python.contracts import ApiModel
from strata_python.search import anneal_state

Heading = Literal["up", "right", "down", "left"]
Card = Literal["up", "right", "down", "left", "forward", "turn_left", "turn_right", "jump"]
Cards = Literal["point", "turn"]
End = Literal["delivered", "stopped short", "bump", "splash"]
Grid = tuple[str, ...]

HEADINGS: tuple[Heading, ...] = ("up", "right", "down", "left")
STEPS = ((0, -1), (1, 0), (0, 1), (-1, 0))
MAX_CARDS = 8  # what the strip holds
WALKS = 200  # searches before giving up on a map; a handful is usual
RUN = 5  # maps in a run
DECKS: dict[Cards, tuple[Card, ...]] = {
    "point": ("up", "right", "down", "left"),
    "turn": ("forward", "turn_left", "turn_right"),
}
OPEN, START, MAT, HOUSE, TREE, WATER, LOG, BUTTON, GATE = ".", "S", "G", "H", "T", "~", "L", "o", "X"
WALLS = frozenset(("edge", HOUSE, TREE, LOG))  # stop a walk; a jump clears a log


class Place(NamedTuple):
    x: int
    y: int
    heading: int  # an index into HEADINGS
    open: bool = False  # whether the button has been stepped on, which opens every gate for good


@dataclass(frozen=True)
class Recipe:
    """What a level's maps have in common."""

    name: str
    width: int
    height: int
    cards: Cards
    length: tuple[int, int]  # the shortest plan, fewest and most cards
    turns: tuple[int, int] = (0, 0)  # changes of direction in it
    detour: int = 0  # steps more than if nothing were in the way
    jump: bool = False  # there is a jump card, and no plan of eight cards does without it
    button: bool = False  # there is a gate, and no plan of eight cards goes round it
    facing_up: bool = False  # she starts facing away, so her left is the player's left
    routes: int = 2  # the most shortest plans there may be: fewer right answers, harder
    clutter: float = 0.3  # the share of squares with something on them


# Easiest first. Each brings in one thing, then the next uses it with what came before. A first guess: what players
# score will say which are really harder.
LADDER: tuple[Recipe, ...] = (
    Recipe("Next door", 5, 3, "point", (2, 3)),
    Recipe("Round the corner", 5, 4, "point", (3, 4), turns=(1, 1)),
    Recipe("Mind the pond", 5, 4, "point", (5, 6), turns=(2, 3), detour=2),
    Recipe("The long way", 6, 5, "point", (6, 8), turns=(2, 5), detour=2, routes=1, clutter=0.4),
    Recipe("On the spot", 4, 4, "turn", (3, 4), turns=(1, 1), facing_up=True),
    Recipe("Any which way", 5, 4, "turn", (5, 6), turns=(1, 2)),
    Recipe("Two turns", 5, 5, "turn", (6, 7), turns=(2, 2), routes=1, clutter=0.35),
    Recipe("Over the log", 5, 4, "turn", (3, 5), turns=(0, 1), jump=True),
    Recipe("Jump and turn", 5, 5, "turn", (6, 7), turns=(2, 3), jump=True, routes=1),
    Recipe("The gate", 5, 4, "turn", (5, 7), turns=(0, 2), button=True),
    Recipe("There and back", 6, 5, "turn", (7, 8), turns=(2, 4), button=True, routes=1, clutter=0.35),
    Recipe("Everything at once", 6, 6, "turn", (8, 8), turns=(2, 4), button=True, jump=True, routes=1, clutter=0.4),
)


class MapOut(ApiModel):
    """One map, in the shape of the game's own `levels.json`."""

    id: str
    name: str
    cards: Cards
    jump: bool
    facing: Heading
    map: list[str]
    given: list[Card]
    kind: Literal["deliver"]


class RunOut(ApiModel):
    """A run of fresh maps at one level."""

    level: int
    levels: int
    name: str
    seed: int
    maps: list[MapOut]


def tile(grid: Grid, x: int, y: int) -> str:
    return grid[y][x] if 0 <= y < len(grid) and 0 <= x < len(grid[0]) else "edge"


def find(grid: Grid, mark: str) -> tuple[int, int]:
    return next((x, y) for y, row in enumerate(grid) for x, c in enumerate(row) if c == mark)


def _blocks(what: str, is_open: bool) -> bool:
    return what in WALLS or (what == GATE and not is_open)


def step(grid: Grid, at: Place, card: Card) -> tuple[Place, Literal["ok", "bump", "splash"]]:
    """What one card does. A jump goes two squares, over anything low: water, a log or open ground."""
    if card in ("turn_left", "turn_right"):
        return Place(at.x, at.y, (at.heading + (3 if card == "turn_left" else 1)) % 4, at.open), "ok"
    heading = at.heading if card in ("forward", "jump") else HEADINGS.index(card)
    dx, dy = STEPS[heading]
    stay = Place(at.x, at.y, heading, at.open)
    x, y = at.x + dx, at.y + dy
    if card == "jump":
        over = tile(grid, x, y)
        if over != LOG and _blocks(over, at.open):
            return stay, "bump"
        x, y = x + dx, y + dy
    there = tile(grid, x, y)
    if _blocks(there, at.open):
        return stay, "bump"
    return Place(x, y, heading, at.open or there == BUTTON), "splash" if there == WATER else "ok"


def run(grid: Grid, start: Place, plan: Sequence[Card]) -> tuple[Place, End]:
    """A bump or a splash ends the run. Delivered means stopped on the mat after the last card."""
    at = start
    for card in plan:
        at, what = step(grid, at, card)
        if what != "ok":
            return at, what
    return at, "delivered" if tile(grid, at.x, at.y) == MAT else "stopped short"


def solve(grid: Grid, start: Place, deck: Sequence[Card], limit: int = MAX_CARDS) -> tuple[int, int, list[Card]] | None:
    """The fewest cards that deliver, how many plans of that length there are, and one of them."""
    ways: dict[Place, int] = {start: 1}
    came: dict[Place, tuple[Place, Card]] = {}
    seen = {start}
    for length in range(limit + 1):
        ends = [at for at in ways if tile(grid, at.x, at.y) == MAT]
        if ends:
            plan: list[Card] = []
            at = ends[0]
            while at != start:
                at, card = came[at]
                plan.append(card)
            return length, sum(ways[e] for e in ends), plan[::-1]
        after: dict[Place, int] = {}
        for at, count in ways.items():
            for card in deck:
                to, what = step(grid, at, card)
                if what == "ok" and to not in seen:
                    after[to] = after.get(to, 0) + count
                    came.setdefault(to, (at, card))
        seen |= after.keys()
        ways = after
    return None


def turns_in(plan: Sequence[Card]) -> int:
    """Changes of direction: turning cards, or a pointing card that is not the one before it."""
    if any(c in ("forward", "turn_left", "turn_right", "jump") for c in plan):
        return sum(c in ("turn_left", "turn_right") for c in plan)
    return sum(a != b for a, b in itertools.pairwise(plan))


def deck_of(recipe: Recipe) -> tuple[Card, ...]:
    return (*DECKS[recipe.cards], "jump") if recipe.jump else DECKS[recipe.cards]


@dataclass(frozen=True)
class Draft:
    grid: Grid
    heading: int

    @property
    def start(self) -> Place:
        return Place(*find(self.grid, START), self.heading)


def _outside(value: int, span: tuple[int, int]) -> int:
    return max(span[0] - value, value - span[1], 0)


def fault(recipe: Recipe, draft: Draft) -> float:
    """How far a map is from its recipe: 0 when it fits exactly. The parts add up, so the search can feel its way."""
    grid, start = draft.grid, draft.start
    found = solve(grid, start, deck_of(recipe))
    cells = "".join(grid)
    clutter = 1 - cells.count(OPEN) / len(cells)
    untidy = 4 * max(0.0, abs(clutter - recipe.clutter) - 0.12) + max(0, cells.count(GATE) - 2)
    missing = (recipe.jump and LOG not in cells and WATER not in cells) + (recipe.button and GATE not in cells)
    if found is None:
        return 12 + missing + untidy
    length, routes, plan = found
    bad = untidy + missing + _outside(length, recipe.length) + 0.8 * _outside(turns_in(plan), recipe.turns)
    bad += 0.5 * min(4, max(0, routes - recipe.routes))
    if recipe.detour:
        goal = find(grid, MAT)
        moves = sum(c not in ("turn_left", "turn_right") for c in plan)
        bad += 0.8 * max(0, recipe.detour - (moves - abs(goal[0] - start.x) - abs(goal[1] - start.y)))
    # A new thing that can be done without teaches nothing. These cost a second search, so they wait for a near miss.
    if bad < 2:
        if recipe.jump:
            bad += 2 * (solve(grid, start, DECKS[recipe.cards]) is not None)
        if recipe.button:
            shut = tuple(row.replace(GATE, TREE) for row in grid)
            bad += 2 * (solve(shut, start, deck_of(recipe)) is not None)
    else:
        bad += 2 * (recipe.jump + recipe.button)
    return bad


def _write(grid: Grid, cells: dict[tuple[int, int], str]) -> Grid:
    return tuple("".join(cells.get((x, y), c) for x, c in enumerate(row)) for y, row in enumerate(grid))


def _scatter(recipe: Recipe, rng: random.Random) -> Draft:
    """A first draft: a house and its mat, the start, and things dropped anywhere."""
    squares = [(x, y) for y in range(recipe.height) for x in range(recipe.width)]
    mat = rng.choice(squares)
    house = rng.choice([s for s in squares if abs(s[0] - mat[0]) + abs(s[1] - mat[1]) == 1])
    cells = {mat: MAT, house: HOUSE}
    rest = [s for s in squares if s not in cells]
    rng.shuffle(rest)
    cells[rest.pop()] = START
    if recipe.button:
        cells[rest.pop()] = BUTTON
        cells[rest.pop()] = GATE
    for _ in range(max(0, round(recipe.clutter * len(squares)) - len(cells))):
        cells[rest.pop()] = rng.choice(_things(recipe))
    blank = tuple(OPEN * recipe.width for _ in range(recipe.height))
    return Draft(_write(blank, cells), 0 if recipe.facing_up else rng.randrange(4))


def _things(recipe: Recipe) -> str:
    return TREE + WATER + (LOG if recipe.jump else "") + (GATE if recipe.button else "")


def _changed(recipe: Recipe, draft: Draft, rng: random.Random) -> Draft | None:
    """One small change: turn her round, put something down or pick it up, or swap two squares."""
    grid = draft.grid
    kind = rng.random()
    if kind < 0.1 and not recipe.facing_up:
        return Draft(grid, rng.randrange(4))
    x, y = rng.randrange(recipe.width), rng.randrange(recipe.height)
    here = grid[y][x]
    if kind < 0.6:
        if here in (START, MAT, HOUSE, BUTTON):
            return None
        return Draft(_write(grid, {(x, y): rng.choice(OPEN * 2 + _things(recipe))}), draft.heading)
    if here in (MAT, HOUSE):
        # The house goes with its mat, to any two neighbouring squares; what was there goes where they were.
        (mx, my), (hx, hy) = find(grid, MAT), find(grid, HOUSE)
        dx, dy = rng.choice(STEPS)
        nx, ny = rng.randrange(recipe.width), rng.randrange(recipe.height)
        if tile(grid, nx + dx, ny + dy) == "edge" or {(nx, ny), (nx + dx, ny + dy)} & {(mx, my), (hx, hy)}:
            return None
        cells = {(mx, my): grid[ny][nx], (hx, hy): grid[ny + dy][nx + dx], (nx, ny): MAT, (nx + dx, ny + dy): HOUSE}
        return Draft(_write(grid, cells), draft.heading)
    ox, oy = rng.randrange(recipe.width), rng.randrange(recipe.height)
    if grid[oy][ox] in (MAT, HOUSE, here):
        return None
    return Draft(_write(grid, {(x, y): grid[oy][ox], (ox, oy): here}), draft.heading)


def drafts(recipe: Recipe, rng: random.Random, iters: int = 1500) -> Iterator[Draft]:
    """Maps that fit, one from each walk that finds one. A walk stops as soon as it has."""
    for _ in range(WALKS):
        fits: list[Draft] = []

        def score(draft: Draft, found: list[Draft] = fits) -> float:
            bad = fault(recipe, draft)
            if bad == 0:
                found.append(draft)
            return -bad

        def neighbour(draft: Draft, _step: int, _heat: float, found: list[Draft] = fits) -> Draft | None:
            return None if found else _changed(recipe, draft, rng)

        anneal_state(_scatter(recipe, rng), neighbour, score, iters=iters, t0=0.8, rng=rng)
        if fits:
            yield fits[0]


@lru_cache(maxsize=2000)
def make(level: int, seed: int) -> MapOut:
    """The map for a level (from 1) and a seed; the same two always give the same map."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"Post Island has levels 1 to {len(LADDER)}, not {level}.")
    recipe = LADDER[level - 1]
    draft = next(drafts(recipe, random.Random(f"{level}:{seed}")), None)  # noqa: S311  (a repeatable map, not security)
    if draft is None:
        raise RuntimeError(f"No map for {recipe.name}, seed {seed}, in {WALKS} searches.")
    return MapOut(
        id=f"made-{level}-{seed}",
        name=recipe.name,
        cards=recipe.cards,
        jump=recipe.jump,
        facing=HEADINGS[draft.heading],
        map=list(draft.grid),
        given=[],
        kind="deliver",
    )


def make_run(level: int, seed: int) -> RunOut:
    """Fresh maps at a level. The last is from the level below, so a run ends with one that should go well."""
    maps = [make(level, seed * RUN + n) for n in range(RUN - 1)]
    maps.append(make(max(1, level - 1), seed * RUN + RUN - 1))
    return RunOut(level=level, levels=len(LADDER), name=LADDER[level - 1].name, seed=seed, maps=maps)
