"""Post Island's map maker: a level and a seed in, a fresh map out, proved and measured before it is served.

A level is a recipe: the size of the island, which cards there are, how long the shortest plan is and what stands in the
way. Simulated annealing (`strata_python.search.anneal_state`) starts from a scattering of trees and water and changes one
thing at a time until the map fits the recipe. Every step is scored by a solver that finds all the shortest plans, so a map
that cannot be done, or that can be done some easier way, never gets out.

The rules are those of `web/src/games/post-island/rules.ts`. `web/src/mocks/post-island-runs.json`, written by
`tests/utils/post_island_runs.py`, holds the two to the same answers.
"""

import itertools
import random
from collections.abc import Collection, Iterator, Sequence
from dataclasses import dataclass, replace
from functools import lru_cache
from typing import Literal, NamedTuple, cast

from strata_python.contracts import ApiModel
from strata_python.search import anneal_state

Heading = Literal["up", "right", "down", "left"]
Basic = Literal["up", "right", "down", "left", "forward", "turn_left", "turn_right", "jump"]
Card = Literal[
    Basic, "up_two", "right_two", "down_two", "left_two", "loop_2", "loop_3", "loop_4"
]  # a big step is two squares, and a loop does the card or cards after it so many times
Cards = Literal["point", "both", "turn"]
Hand = Literal["", "order", "spare", "all"]
End = Literal["delivered", "stopped short", "bump", "splash", "too soon", "caught"]
Grid = tuple[str, ...]

HEADINGS: tuple[Heading, ...] = ("up", "right", "down", "left")
STEPS = ((0, -1), (1, 0), (0, 1), (-1, 0))
MAX_CARDS = 8  # what the strip holds for one door
MANY_CARDS = 12  # and for several, or with something to fetch
WALKS = 200  # searches before giving up on a map; a handful is usual
DECKS: dict[Cards, tuple[Card, ...]] = {
    "point": ("up", "right", "down", "left"),
    "both": ("up", "right", "down", "left"),  # the turning cards too, but no plan is shorter for them
    "turn": ("forward", "turn_left", "turn_right"),
}
BIG: dict[Card, Basic] = {"up_two": "up", "right_two": "right", "down_two": "down", "left_two": "left"}
LOOPS: dict[Card, int] = {"loop_2": 2, "loop_3": 3, "loop_4": 4}
THERE_AND_BACK: tuple[tuple[Card, ...], ...] = (("up", "down"), ("right", "left"))
OPEN, START, MAT, HOUSE, TREE, WATER, LOG, BUTTON, GATE = ".", "S", "G", "H", "T", "~", "L", "o", "X"
COLOURS = "ABCD"  # the doormats when there are several doors: red, blue, yellow and purple
MATS = frozenset((MAT, *COLOURS))
# What ends a go for whoever arrives without the thing that deals with it, which waits on a square of its own. Whoever has
# the thing keeps it, and deals with every hazard of that kind.
DRAGON, FIRE, HOLE, SLIME = "R", "F", "P", "M"
ITEMS = {DRAGON: "r", FIRE: "f", HOLE: "p", SLIME: "m"}  # a feather, a bucket of water, a plank and a mop
WALLS = frozenset(("edge", HOUSE, TREE, LOG))  # stop a walk; a jump clears a log


class Place(NamedTuple):
    x: int
    y: int
    heading: int  # an index into HEADINGS
    open: bool = False  # whether the button has been stepped on, which opens every gate for good
    got: str = ""  # the doors of several that have their parcel, in the order of the alphabet
    kit: str = ""  # the things fetched, in the order of the alphabet


class Goal(NamedTuple):
    """Where the parcels go: the one mat (`to`), or a mat of each of these colours (`stops`)."""

    stops: str = ""
    in_order: bool = False  # the first of them first; any other way round ends the run
    to: str = MAT  # the colour of the one mat, when there are others about


ONE_DOOR = Goal()


def strip(grid: Grid, goal: Goal, deck: Collection[Card] = ()) -> int:
    """How many cards there is room for."""
    errand = goal.stops or any(thing in row for row in grid for thing in ITEMS.values())
    one_way = ("turn_left" in deck) != ("turn_right" in deck)  # three cards for a turn the other way
    return MANY_CARDS if errand or one_way else MAX_CARDS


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
    jump: bool = (
        False  # there is a jump card, and no plan of eight cards does without it (or with `squares`, none that fits)
    )
    button: bool = False  # there is a gate, and no plan of eight cards goes round it
    compass: bool = False  # shows which way is forward for her, on the ground and on the cards
    lacks: Literal["", "turn_left", "turn_right"] = ""  # no such card, and the way there needs three of the other
    facing_up: bool = False  # she starts facing away, so her left is the player's left
    routes: int = 2  # the most shortest plans there may be: fewer right answers, harder
    clutter: float = 0.3  # the share of squares with something on them
    doors: int = 1  # that get a parcel
    others: int = 0  # doors that get none, so the colour that is asked for matters
    predict: bool = False  # the plan is there and works: say which of the four doors it goes to
    mend: bool = False  # there is a plan already, with a mistake in it, which goes to one of any other doors
    in_order: bool = False  # the doors have an order, and it is not the one the shortest way round would take
    hazards: str = ""  # kinds that are only to be kept away from, and make the way longer
    fetch: str = ""  # kinds with their thing to fetch, and no plan that fits the strip does without it
    squares: bool = False  # only as many cards as the shortest plan has, and there is a longer way that does not fit
    # Cards are dealt, and each can be laid once: those of the shortest plan to put in order, two more than are needed, or
    # two more that have to be played as well.
    hand: Hand = ""
    plays: int = 0  # with a hand to play to the last card, the most ways there may be to do that
    big: int = 0  # there are big steps, and the shortest plan has at least this many
    loops: tuple[Card, ...] = ()  # there are these loops, and the shortest plan has one of them
    body: int = 1  # how many cards go in a loop


# Chapters, easiest first. Each brings in one new thing with its first level, and the rest are about as hard as each other
# but ask for different things: another door, a plan to mend or to follow, cards that are counted. The ids are those of
# `web/src/games/post-island/chapters.json`, which has their titles and what each opens with. A first guess: what players
# score will say which levels are really harder.
CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "start": (
        Recipe("Next door", 5, 3, "point", (2, 3)),
        Recipe("Round the corner", 5, 4, "point", (3, 4), turns=(1, 1)),
        Recipe("The right colour", 5, 4, "point", (3, 5), turns=(1, 2), others=2, clutter=0.45),
        Recipe("Mend the plan", 5, 4, "point", (3, 5), turns=(1, 2), mend=True),
        Recipe("Where will it stop?", 6, 5, "point", (4, 5), turns=(1, 2), others=3, predict=True, clutter=0.4),
        Recipe("Mind the pond", 5, 4, "point", (5, 6), turns=(2, 3), detour=2),
    ),
    "parcels": (
        Recipe("Two parcels", 5, 4, "point", (4, 6), turns=(1, 3), routes=4, doors=2),
        Recipe(
            "Just enough squares", 5, 4, "point", (5, 6), turns=(2, 4), detour=2, routes=1, clutter=0.4, squares=True
        ),
        Recipe("This one, then that one", 5, 4, "point", (5, 8), turns=(1, 4), routes=4, doors=2, in_order=True),
        Recipe("The wrong door", 6, 5, "point", (5, 7), turns=(2, 4), others=2, mend=True, clutter=0.4),
        Recipe("Three parcels", 6, 5, "point", (7, 10), turns=(2, 6), routes=4, doors=3),
    ),
    "hand": (
        Recipe("Put them in order", 5, 4, "point", (3, 5), turns=(1, 2), hand="order", plays=3),
        Recipe("Two to spare", 5, 4, "point", (4, 5), turns=(1, 3), hand="spare"),
        Recipe("Play them all", 5, 4, "point", (3, 4), turns=(0, 2), hand="all", plays=8),
        Recipe("A hand for two doors", 5, 4, "point", (4, 6), turns=(1, 4), doors=2, hand="order", plays=4),
        Recipe("One way to play it", 6, 5, "point", (6, 8), turns=(3, 6), routes=1, clutter=0.4, hand="order", plays=1),
        Recipe("Every last card", 6, 5, "point", (4, 6), turns=(1, 4), clutter=0.45, hand="all", plays=3),
    ),
    "danger": (
        Recipe("Beware of the dragon", 5, 4, "point", (4, 6), turns=(1, 4), hazards="R"),
        Recipe("Mend it quickly", 5, 4, "point", (4, 6), turns=(1, 4), hazards="P", mend=True),
        Recipe("Two doors and a dragon", 6, 5, "point", (5, 8), turns=(1, 5), routes=4, doors=2, hazards="R"),
        Recipe("Slime, fire and holes", 6, 5, "point", (6, 8), turns=(2, 5), hazards="FPM"),
        Recipe("The long way", 6, 5, "point", (6, 8), turns=(2, 5), detour=2, routes=1, clutter=0.4),
    ),
    "big": (
        Recipe("One big step", 5, 3, "point", (2, 3), turns=(0, 1), big=1, hand="order", plays=2),
        Recipe("Big and small", 6, 4, "point", (3, 4), turns=(1, 2), big=1, hand="order", plays=3),
        Recipe("Not too far", 6, 4, "point", (3, 4), turns=(1, 3), big=1, hand="spare"),
        Recipe("Where do big steps go?", 6, 5, "point", (3, 5), turns=(1, 3), big=1, others=3, predict=True),
        Recipe("Big steps to two doors", 6, 5, "point", (4, 6), turns=(1, 4), big=2, doors=2, hand="order", plays=4),
        Recipe("Every big step", 6, 5, "point", (4, 5), turns=(2, 4), big=2, hand="all", plays=3),
    ),
    "tools": (
        Recipe("Put out the fire", 5, 4, "point", (4, 7), turns=(1, 4), fetch="F"),
        Recipe("Tickle the dragon", 6, 5, "point", (6, 9), turns=(2, 5), fetch="R"),
        Recipe("One, two, three", 6, 5, "point", (8, 12), turns=(3, 8), routes=4, doors=3, in_order=True),
        Recipe("Two jobs", 6, 5, "point", (7, 12), turns=(2, 8), fetch="FR", routes=4, clutter=0.45),
        Recipe("The quickest round", 6, 5, "point", (7, 10), turns=(3, 7), routes=4, doors=3, squares=True),
    ),
    "loop": (
        Recipe("Four times over", 6, 3, "point", (2, 2), loops=("loop_4",), hand="order", plays=1),
        Recipe("And then some", 6, 4, "point", (3, 4), turns=(1, 2), loops=("loop_3",), hand="order", plays=1),
        Recipe("Which one again?", 6, 5, "point", (4, 5), turns=(1, 3), loops=("loop_3",), hand="spare"),
        Recipe("Up the steps", 6, 5, "point", (3, 4), turns=(3, 6), loops=("loop_3",), body=2, hand="order", plays=1),
        Recipe(
            "Where will it end?", 6, 5, "point", (3, 5), turns=(1, 7), loops=("loop_2",), body=2, others=3, predict=True
        ),
        Recipe(
            "Two doors, one loop",
            6,
            5,
            "point",
            (4, 6),
            turns=(1, 7),
            loops=("loop_3",),
            doors=2,
            hand="order",
            plays=2,
        ),
    ),
    "eyes": (
        Recipe("Two kinds of card", 5, 4, "both", (3, 5), turns=(1, 2), compass=True),
        Recipe("On the spot", 4, 4, "turn", (3, 4), turns=(1, 1), facing_up=True, compass=True),
        Recipe("Any which way", 5, 4, "turn", (5, 6), turns=(1, 2), compass=True),
        Recipe("Turn to the colour", 5, 5, "turn", (4, 6), turns=(1, 2), others=2, clutter=0.4),
        Recipe("Which door now?", 6, 5, "turn", (4, 6), turns=(1, 2), others=3, predict=True, clutter=0.4),
        Recipe("Mend the turns", 5, 5, "turn", (5, 7), turns=(1, 3), others=1, mend=True),
    ),
    "round": (
        Recipe("Two turns", 5, 5, "turn", (6, 7), turns=(2, 2), routes=1, clutter=0.35),
        Recipe("Only left turns", 5, 4, "turn", (6, 9), turns=(3, 4), lacks="turn_right"),
        Recipe("Mop it up", 5, 4, "turn", (5, 8), turns=(1, 3), fetch="M"),
        Recipe("A hand of turns", 5, 5, "turn", (6, 8), turns=(2, 3), hand="order", plays=2),
        Recipe("The same again", 5, 5, "turn", (3, 5), turns=(2, 4), loops=("loop_3",), body=2, hand="order", plays=1),
        Recipe("Only right turns", 5, 5, "turn", (8, 12), turns=(4, 6), lacks="turn_left", clutter=0.4),
        Recipe("The turning round", 5, 5, "turn", (8, 11), turns=(2, 5), doors=2, in_order=True),
    ),
    "jump": (
        Recipe("Over the log", 5, 4, "turn", (3, 5), turns=(0, 1), jump=True),
        Recipe("The short cut", 5, 5, "turn", (4, 6), turns=(1, 2), jump=True, routes=1, squares=True),
        Recipe("The muddled jump", 5, 5, "turn", (4, 6), turns=(1, 2), jump=True, mend=True),
        Recipe("Jump and turn", 5, 5, "turn", (6, 7), turns=(2, 3), jump=True, routes=1),
        Recipe("Mind the hole", 5, 5, "turn", (6, 9), turns=(2, 4), fetch="P"),
    ),
    "gate": (
        Recipe("The gate", 5, 4, "turn", (5, 7), turns=(0, 2), button=True),
        Recipe("The muddled gate", 5, 5, "turn", (6, 8), turns=(1, 3), button=True, mend=True),
        Recipe("There and back", 6, 5, "turn", (7, 8), turns=(2, 4), button=True, routes=1, clutter=0.35),
        Recipe("Two behind the gate", 6, 5, "turn", (7, 11), turns=(1, 5), routes=4, doors=2, button=True),
    ),
    "tour": (
        Recipe("Everything at once", 6, 6, "turn", (8, 8), turns=(2, 4), button=True, jump=True, routes=1, clutter=0.4),
        Recipe("The clever round", 6, 5, "turn", (9, 12), turns=(2, 6), doors=3, squares=True),
        Recipe("Dragon island", 6, 6, "turn", (9, 12), turns=(2, 6), fetch="MR", routes=4, clutter=0.45),
        Recipe("The grand round", 6, 6, "turn", (10, 12), turns=(2, 6), jump=True, doors=3, in_order=True),
    ),
}
LADDER: tuple[Recipe, ...] = tuple(itertools.chain.from_iterable(CHAPTERS.values()))


class MapOut(ApiModel):
    """One map, in the shape of the game's own `levels.json`."""

    id: str
    name: str
    cards: Cards
    jump: bool
    facing: Heading
    map: list[str]
    given: list[Card]
    kind: Literal["deliver", "fix", "predict"]
    answer: str = ""  # the colour of the door for the parcel, when it is one of several
    stops: str = ""  # the doors to visit when there are several, in their order if they have one
    in_order: bool = False
    compass: bool = False
    lacks: Literal["", "turn_left", "turn_right"] = ""
    squares: int = 0  # the most cards the plan may have, or 0 for as many as the strip holds
    hand: list[Card]  # the cards dealt, each to be laid once, or none for as many of any as are wanted
    use_all: bool = False  # she does not set off until every card of the hand is laid
    body: int = 1  # how many of the cards after a loop are in it


def tile(grid: Grid, x: int, y: int) -> str:
    return grid[y][x] if 0 <= y < len(grid) and 0 <= x < len(grid[0]) else "edge"


def find(grid: Grid, mark: str) -> tuple[int, int]:
    return next((x, y) for y, row in enumerate(grid) for x, c in enumerate(row) if c == mark)


def _blocks(what: str, is_open: bool) -> bool:
    return what in WALLS or (what == GATE and not is_open)


def expand(plan: Sequence[Card], body: int = 1) -> list[Basic]:
    """What a plan comes to, one square or turn at a time. A loop at the end, with too few cards after it, repeats what it has."""
    found, _ = _read(plan, 0, len(plan), body)
    return found


def _read(plan: Sequence[Card], at: int, count: int, body: int) -> tuple[list[Basic], int]:
    """What the next so many cards come to, a loop counting as one with all that is in it, and where the rest begin."""
    found: list[Basic] = []
    while count > 0 and at < len(plan):
        card, at, count = plan[at], at + 1, count - 1
        if card in LOOPS:
            inside, at = _read(plan, at, body, body)
            for _ in range(LOOPS[card]):
                found.extend(inside)
        elif card in BIG:
            found.extend((BIG[card], BIG[card]))
        else:
            found.append(cast("Basic", card))
    return found, at


def step(
    grid: Grid, at: Place, card: Basic, goal: Goal = ONE_DOOR
) -> tuple[Place, Literal["ok", "bump", "splash", "too soon", "caught"]]:
    """What one card does. A jump goes two squares, over anything low: not over a wall, or a dragon that is not tickled."""
    if card in ("turn_left", "turn_right"):
        return Place(at.x, at.y, (at.heading + (3 if card == "turn_left" else 1)) % 4, *at[3:]), "ok"
    heading = at.heading if card in ("forward", "jump") else HEADINGS.index(card)
    dx, dy = STEPS[heading]
    stay = Place(at.x, at.y, heading, *at[3:])
    x, y = at.x + dx, at.y + dy
    if card == "jump":
        over = tile(grid, x, y)
        if over != LOG and _blocks(over, at.open):
            return stay, "bump"
        if over == DRAGON and ITEMS[over] not in at.kit:
            return Place(x, y, heading, *at[3:]), "caught"
        x, y = x + dx, y + dy
    there = tile(grid, x, y)
    if _blocks(there, at.open):
        return stay, "bump"
    if there in ITEMS and ITEMS[there] not in at.kit:
        return Place(x, y, heading, *at[3:]), "caught"
    got = at.got
    if there in goal.stops and there not in got:
        if goal.in_order and there != goal.stops[len(got)]:
            return Place(x, y, heading, *at[3:]), "too soon"
        got = "".join(sorted(got + there))
    kit = "".join(sorted({*at.kit, there})) if there in ITEMS.values() else at.kit
    return Place(x, y, heading, at.open or there == BUTTON, got, kit), "splash" if there == WATER else "ok"


def _home(grid: Grid, at: Place, goal: Goal) -> bool:
    """On the mat, or with several doors on one of them with every parcel given."""
    there = tile(grid, at.x, at.y)
    return there in goal.stops and len(at.got) == len(goal.stops) if goal.stops else there == goal.to


def run(grid: Grid, start: Place, plan: Sequence[Card], goal: Goal = ONE_DOOR, body: int = 1) -> tuple[Place, End]:
    """A bump, a splash, a hazard or a door too soon ends the run. Delivered means stopped on the (last) mat after the last card."""
    at = start
    for card in expand(plan, body):
        at, what = step(grid, at, card, goal)
        if what != "ok":
            return at, what
    return at, "delivered" if _home(grid, at, goal) else "stopped short"


def _after(grid: Grid, at: Place, part: Sequence[Card], goal: Goal, body: int) -> Place | None:
    """Where part of a plan takes her, or None if it ends the run."""
    to, end = run(grid, at, part, goal, body)
    return to if end in ("delivered", "stopped short") else None


def solve(
    grid: Grid,
    start: Place,
    deck: Sequence[Card],
    goal: Goal = ONE_DOOR,
    limit: int | None = None,
    body: int = 1,
) -> tuple[int, int, list[Card]] | None:
    """The fewest cards that deliver, how many plans of that length there are, and one of them."""
    plain: list[Card] = [card for card in deck if card not in LOOPS]
    parts: list[Sequence[Card]] = [[card] for card in plain]
    parts.extend((loop, *inside) for loop in deck if loop in LOOPS for inside in itertools.permutations(plain, body))
    most = limit or strip(grid, goal, deck)
    reached: list[dict[Place, int]] = [{start: 1}, *({} for _ in range(most))]  # by how many cards that takes
    came: dict[Place, tuple[Place, Sequence[Card]]] = {}
    seen = set[Place]()
    for length in range(most + 1):
        ways = {at: count for at, count in reached[length].items() if at not in seen}
        ends = [at for at in ways if _home(grid, at, goal)]
        if ends:
            plan: list[Card] = []
            at = ends[0]
            while at != start:
                at, part = came[at]
                plan[:0] = part
            return length, sum(ways[e] for e in ends), plan
        seen |= ways.keys()
        for at, count in ways.items():
            for part in parts:
                then = length + len(part)
                if then > most or (to := _after(grid, at, part, goal, body)) is None or to in seen:
                    continue
                if any(to in sooner for sooner in reached[length + 1 : then]):
                    continue
                if to not in reached[then]:  # the first way there, or quicker than what was found first
                    came[to] = (at, part)
                reached[then][to] = reached[then].get(to, 0) + count
    return None


def plays(
    grid: Grid, at: Place, hand: Sequence[Card], goal: Goal, use_all: bool, body: int = 1
) -> Iterator[list[Card]]:
    """Every plan that delivers with these cards, each laid once, or with all of them."""
    if _home(grid, at, goal) and not (use_all and hand):
        yield []
    for card in dict.fromkeys(hand):
        rest = list(hand)
        rest.remove(card)
        for inside in sorted(set(itertools.permutations(rest, body))) if card in LOOPS else [()]:
            to = _after(grid, at, (card, *inside), goal, body)
            if to is None:
                continue
            left = list(rest)
            for one in inside:
                left.remove(one)
            for more in plays(grid, to, left, goal, use_all, body):
                yield [card, *inside, *more]


def turns_in(plan: Sequence[Basic]) -> int:
    """Changes of direction: turning cards, or a pointing card that is not the one before it."""
    if any(c in ("forward", "turn_left", "turn_right", "jump") for c in plan):
        return sum(c in ("turn_left", "turn_right") for c in plan)
    return sum(a != b for a, b in itertools.pairwise(plan))


def deck_of(recipe: Recipe) -> tuple[Card, ...]:
    deck: tuple[Card, ...] = tuple(card for card in DECKS[recipe.cards] if card != recipe.lacks)
    if recipe.jump:
        deck = (*deck, "jump")
    return (*deck, *(BIG if recipe.big else ()), *recipe.loops)


@dataclass(frozen=True)
class Draft:
    grid: Grid
    heading: int
    goal: Goal = ONE_DOOR

    @property
    def start(self) -> Place:
        return Place(*find(self.grid, START), self.heading)


def _outside(value: int, span: tuple[int, int]) -> int:
    return max(span[0] - value, value - span[1], 0)


def mistakes(
    draft: Draft, deck: Sequence[Card], plan: Sequence[Card], body: int = 1
) -> tuple[list[list[Card]], list[list[Card]]]:
    """The plan with one thing wrong, a card changed or two neighbours swapped: those that go to a wrong door, and the rest."""
    swaps: list[list[Card]] = [[*plan[:i], plan[i + 1], plan[i], *plan[i + 2 :]] for i in range(len(plan) - 1)]
    slips: list[list[Card]] = [[*plan[:i], card, *plan[i + 1 :]] for i in range(len(plan)) for card in deck]
    astray: list[list[Card]] = []
    others: list[list[Card]] = []
    for tried in swaps + slips:
        at, end = run(draft.grid, draft.start, tried, draft.goal, body)
        if end == "stopped short" and tile(draft.grid, at.x, at.y) in MATS:
            astray.append(tried)
        elif end != "delivered":
            others.append(tried)
    return astray, others


def longer_way(recipe: Recipe, draft: Draft, plan: Sequence[Card]) -> bool:
    """Whether there is a way that takes more cards than this shortest plan, to be tempted by when they are counted.

    With a jump that is the way without it. With several doors it is any other order. Otherwise it is another way round.
    """
    grid, start, goal = draft.grid, draft.start, draft.goal
    if recipe.jump:
        dry = solve(grid, start, DECKS[recipe.cards], goal)
        return dry is not None and dry[0] > len(plan)
    if goal.stops:
        orders = (Goal("".join(order), in_order=True) for order in itertools.permutations(goal.stops))
        return sum(solve(grid, start, deck_of(recipe), order, len(plan)) is not None for order in orders) == 1
    at, passed = start, set[tuple[int, int]]()
    for card in expand(plan, recipe.body)[:-1]:
        at, _ = step(grid, at, card, goal)
        passed.add((at.x, at.y))
    around = (solve(_write(grid, {square: TREE}), start, deck_of(recipe), goal) for square in passed - {start[:2]})
    return any(way is not None and way[0] > len(plan) for way in around)


def hands(recipe: Recipe, draft: Draft, plan: Sequence[Card]) -> list[list[Card]]:
    """The hands that could be dealt for this shortest plan, in the order of the deck."""
    deck = deck_of(recipe)
    plain: list[Card] = [card for card in deck if card not in LOOPS]
    if recipe.hand == "order":
        more: Sequence[tuple[Card, ...]] = [()]
    elif recipe.hand == "spare":
        more = list(itertools.combinations(plain, 2))
    else:  # there and back, which has to be fitted in somewhere
        more = list(THERE_AND_BACK)
    dealt: list[list[Card]] = [
        [card for card in deck for _ in range(plan.count(card) + extra.count(card))] for extra in more
    ]
    if recipe.hand == "spare":
        return dealt
    ways = [sum(1 for _ in plays(draft.grid, draft.start, hand, draft.goal, True, recipe.body)) for hand in dealt]
    return [hand for hand, count in zip(dealt, ways, strict=True) if 1 <= count <= recipe.plays]


def fault(recipe: Recipe, draft: Draft) -> float:
    """How far a map is from its recipe: 0 when it fits exactly. The parts add up, so the search can feel its way."""
    grid, start, goal = draft.grid, draft.start, draft.goal
    found = solve(grid, start, deck_of(recipe), goal, body=recipe.body)
    cells = "".join(grid)
    clutter = 1 - cells.count(OPEN) / len(cells)
    untidy = 4 * max(0.0, abs(clutter - recipe.clutter) - 0.12) + max(0, cells.count(GATE) - 2)
    missing = (recipe.jump and LOG not in cells and WATER not in cells) + (recipe.button and GATE not in cells)
    missing += sum(kind not in cells for kind in recipe.hazards + recipe.fetch)
    untidy += max(0, cells.count(DRAGON) - 2)
    # A tree or a house in front of something low hides it from the player.
    low = (*ITEMS.values(), FIRE, HOLE, SLIME)
    untidy += sum(
        here in low and front in (TREE, HOUSE)
        for row, near in itertools.pairwise(grid)
        for here, front in zip(row, near, strict=True)
    )
    if found is None:
        return 12 + missing + untidy
    length, routes, plan = found
    acts = expand(plan, recipe.body)
    bad = untidy + missing + _outside(length, recipe.length) + 0.8 * _outside(turns_in(acts), recipe.turns)
    bad += 0.5 * min(4, max(0, routes - recipe.routes))
    bad += max(0, recipe.big - sum(card in BIG for card in plan))
    if recipe.loops:
        bad += 2 * abs(1 - sum(card in LOOPS for card in plan))
    if recipe.detour:
        mat = find(grid, goal.to)
        moves = sum(c not in ("turn_left", "turn_right") for c in acts)
        bad += 0.8 * max(0, recipe.detour - (moves - abs(mat[0] - start.x) - abs(mat[1] - start.y)))
    # A new thing that can be done without teaches nothing. These cost a second search, so they wait for a near miss.
    if bad < 2:
        if recipe.squares:
            bad += 2 * (not longer_way(recipe, draft, plan))
        elif recipe.jump:
            bad += 2 * (solve(grid, start, DECKS[recipe.cards], goal) is not None)
        if recipe.button:
            shut = tuple(row.replace(GATE, TREE) for row in grid)
            bad += 2 * (solve(shut, start, deck_of(recipe), goal) is not None)
        if recipe.mend and recipe.others:
            bad += 2 * (not mistakes(draft, deck_of(recipe), plan, recipe.body)[0])
        if recipe.hazards:  # they stand in the way, or they might as well not be there
            tame = tuple("".join(OPEN if c in recipe.hazards else c for c in row) for row in grid)
            straight = solve(tame, start, deck_of(recipe), goal)
            bad += 2 * (straight is not None and straight[0] == length)
        if recipe.lacks:
            turn: Card = "turn_left" if recipe.lacks == "turn_right" else "turn_right"
            bad += 2 * (not any(plan[i : i + 3] == [turn] * 3 for i in range(length)))
        for kind in recipe.fetch:
            without = tuple(row.replace(ITEMS[kind], OPEN) for row in grid)
            bad += 2 * (solve(without, start, deck_of(recipe), goal, strip(grid, goal)) is not None)
        if recipe.in_order:
            anyhow = solve(grid, start, deck_of(recipe), Goal(goal.stops))
            bad += 2 * (anyhow is not None and anyhow[0] == length)
        if recipe.hand:
            bad += 2 * (not hands(recipe, draft, plan))
    else:
        bad += 2 * (len(recipe.fetch) + (recipe.hazards != "") + (recipe.lacks != ""))
        bad += 2 * (
            (recipe.squares or recipe.jump) + recipe.button + recipe.in_order + (recipe.mend and recipe.others > 0)
        )
        bad += 2 * (recipe.hand != "")
    return bad


def _write(grid: Grid, cells: dict[tuple[int, int], str]) -> Grid:
    return tuple("".join(cells.get((x, y), c) for x, c in enumerate(row)) for y, row in enumerate(grid))


def _beside(grid: Grid, x: int, y: int, marks: Collection[str]) -> list[tuple[int, int]]:
    return [(x + dx, y + dy) for dx, dy in STEPS if tile(grid, x + dx, y + dy) in marks]


def _tidy(grid: Grid) -> bool:
    """Whether each door has a house of its own, so there is no doubt whose mat is whose."""
    return all(
        len(_beside(grid, x, y, HOUSE if mark in MATS else MATS)) == 1
        for y, row in enumerate(grid)
        for x, mark in enumerate(row)
        if mark in MATS or mark == HOUSE
    )


def _scatter(recipe: Recipe, rng: random.Random) -> Draft:
    """A first draft: each house and its mat, the start, and things dropped anywhere."""
    squares = [(x, y) for y in range(recipe.height) for x in range(recipe.width)]
    blank = tuple(OPEN * recipe.width for _ in range(recipe.height))
    count = recipe.doors + recipe.others
    marks = "".join(rng.sample(COLOURS, count)) if count > 1 else MAT
    goal = Goal(marks, recipe.in_order) if recipe.doors > 1 else Goal(to=marks[0])
    while True:
        cells: dict[tuple[int, int], str] = {}
        for mark in marks:
            mat = rng.choice(squares)
            house = rng.choice([s for s in squares if abs(s[0] - mat[0]) + abs(s[1] - mat[1]) == 1])
            cells |= {mat: mark, house: HOUSE}
        if len(cells) == 2 * count and _tidy(_write(blank, cells)):
            break
    rest = [s for s in squares if s not in cells]
    rng.shuffle(rest)
    cells[rest.pop()] = START
    if recipe.button:
        cells[rest.pop()] = BUTTON
        cells[rest.pop()] = GATE
    # The last kind guards the way to the mat, and each kind before it the thing that deals with the next.
    guarded = next(iter(cells))
    for kind in reversed(recipe.fetch):
        for dx, dy in STEPS:
            beside = (guarded[0] + dx, guarded[1] + dy)
            if beside in rest:
                rest.remove(beside)
                cells[beside] = rng.choice((kind, kind, TREE))
        guarded = rest.pop()
        cells[guarded] = ITEMS[kind]
    for _ in range(max(0, round(recipe.clutter * len(squares)) - len(cells))):
        cells[rest.pop()] = rng.choice(_things(recipe))
    return Draft(_write(blank, cells), 0 if recipe.facing_up else rng.randrange(4), goal)


def _things(recipe: Recipe) -> str:
    return TREE + WATER + (LOG if recipe.jump else "") + (GATE if recipe.button else "") + recipe.hazards + recipe.fetch


def _changed(recipe: Recipe, draft: Draft, rng: random.Random) -> Draft | None:
    """One small change: turn her round, put something down or pick it up, or swap two squares."""
    grid = draft.grid
    kind = rng.random()
    if kind < 0.1 and not recipe.facing_up:
        return replace(draft, heading=rng.randrange(4))
    x, y = rng.randrange(recipe.width), rng.randrange(recipe.height)
    here = grid[y][x]
    if kind < 0.6:
        if here in MATS or here in (START, HOUSE, BUTTON, *ITEMS.values()):
            return None
        return replace(draft, grid=_write(grid, {(x, y): rng.choice(OPEN * 2 + _things(recipe))}))
    if here in MATS or here == HOUSE:
        # The house goes with its mat, to any two neighbouring squares; what was there goes where they were.
        (ox, oy) = _beside(grid, x, y, MATS if here == HOUSE else HOUSE)[0]
        (mx, my), (hx, hy) = ((ox, oy), (x, y)) if here == HOUSE else ((x, y), (ox, oy))
        dx, dy = rng.choice(STEPS)
        nx, ny = rng.randrange(recipe.width), rng.randrange(recipe.height)
        to = {tile(grid, nx, ny), tile(grid, nx + dx, ny + dy)}
        if to & {"edge", HOUSE, *COLOURS} or {(nx, ny), (nx + dx, ny + dy)} & {(mx, my), (hx, hy)}:
            return None
        cells = {
            (mx, my): grid[ny][nx],
            (hx, hy): grid[ny + dy][nx + dx],
            (nx, ny): grid[my][mx],
            (nx + dx, ny + dy): HOUSE,
        }
        moved = _write(grid, cells)
        return replace(draft, grid=moved) if _tidy(moved) else None
    ox, oy = rng.randrange(recipe.width), rng.randrange(recipe.height)
    if grid[oy][ox] in MATS or grid[oy][ox] in (HOUSE, here):
        return None
    return replace(draft, grid=_write(grid, {(x, y): grid[oy][ox], (ox, oy): here}))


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
    rng = random.Random(f"{level}:{seed}")  # noqa: S311  (a repeatable map, not security)
    draft = next(drafts(recipe, rng), None)
    if draft is None:
        raise RuntimeError(f"No map for {recipe.name}, seed {seed}, in {WALKS} searches.")
    length, _, plan = solve(draft.grid, draft.start, deck_of(recipe), draft.goal, body=recipe.body) or (
        0,
        0,
        [],
    )  # it fits, so there is one
    given: list[Card] = []
    if recipe.predict:
        given = plan
    if recipe.mend:
        astray, others = mistakes(draft, deck_of(recipe), plan, recipe.body)
        given = rng.choice(astray or others)
    hand = rng.choice(hands(recipe, draft, plan)) if recipe.hand else []
    return MapOut(
        id=f"made-{level}-{seed}",
        name=recipe.name,
        cards=recipe.cards,
        jump=recipe.jump,
        facing=HEADINGS[draft.heading],
        map=list(draft.grid),
        given=given,
        kind="fix" if recipe.mend else "predict" if recipe.predict else "deliver",
        answer=draft.goal.to if recipe.others else "",
        stops=draft.goal.stops,
        in_order=draft.goal.in_order,
        compass=recipe.compass,
        lacks=recipe.lacks,
        squares=length if recipe.squares else 0,
        hand=hand,
        use_all=recipe.hand in ("order", "all"),
        body=recipe.body,
    )
