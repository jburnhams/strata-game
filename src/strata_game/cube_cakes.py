"""Cube Cakes' order maker and rules: a level and a seed in, one order out, and how a tin that was set comes out.

A party of mice wants one cube of cake each. The player sets how wide and how deep to bake it, and the cake is never shown
before the handle is pulled. The spec is learning-research `games/cube-cakes/`; its chapters 1 to 6 are here.

`web/src/games/cube-cakes/rules.ts` judges by the same rules. `web/src/mocks/cube-cakes-runs.json`, written by
`tests/utils/cube_cakes_runs.py`, holds the two to the same answers.
"""

import random
from dataclasses import dataclass
from typing import Literal

from strata_python.contracts import ApiModel

Kind = Literal["bake", "finish", "box", "side"]
"""`box`: the cake has to fit a box. `side`: the box settles how wide it is, and the rows are to be found."""
Fault = Literal["short", "far short", "over", "far over", "wont fit"]


class CakeOrder(ApiModel):
    id: str
    name: str
    kind: Kind
    mice: int
    most_wide: int  # how far the width lever goes; 1 for a cake begun, the box's width for `side`
    most_deep: int  # and the rows lever; 1 while there is only one row to bake
    wide: int  # the width of the rows already baked, or 0 when the cake is not yet begun
    begun: int  # how many of those rows there are
    box_wide: int = 0  # the box it has to go in, or 0 when there is none
    box_deep: int = 0  # and how deep that is; 0 when only its width is settled


@dataclass(frozen=True)
class Recipe:
    name: str
    mice: tuple[int, ...]  # the parties it can ask for
    most_wide: int
    most_deep: int
    widths: tuple[int, ...] = ()  # for a cake that is begun: how wide its rows are
    boxes: tuple[tuple[int, int], ...] = ()  # the boxes it can ask for, each as many cubes as there are mice
    sides: tuple[int, ...] = ()  # or how wide a box is, when that is all that is settled


CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "long": (Recipe("A short row", (2, 3), 5, 1), Recipe("A long row", (4, 5), 5, 1)),
    "two_rows": (Recipe("Two rows", (4, 6), 5, 2), Recipe("Two bigger rows", (6, 8), 5, 2)),
    "rows": (Recipe("Rows and rows", (4, 6, 8), 5, 5), Recipe("Nine mice", (6, 8, 9), 5, 5)),
    "one_more_row": (
        Recipe("One more row", (4, 6, 8, 9), 1, 5, widths=(2, 3)),
        Recipe("More rows", (6, 8, 9), 1, 5, widths=(2, 3)),
    ),
    "turn_round": (
        Recipe("Turn it round", (), 5, 5, boxes=((1, 4), (2, 3), (2, 4), (1, 5))),
        Recipe("A deep box", (), 5, 5, boxes=((2, 4), (2, 5), (3, 4), (2, 3))),
    ),
    "in_this_box": (
        Recipe("In this box", (4, 6, 8, 9), 1, 5, sides=(2, 3)),
        Recipe("A narrow box", (6, 8, 9, 12), 1, 5, sides=(2, 3, 4)),
    ),
}
"""The levels by chapter. The words of each are in `web/src/games/cube-cakes/chapters.json`."""

LADDER: tuple[Recipe, ...] = tuple(recipe for recipes in CHAPTERS.values() for recipe in recipes)


def make(level: int, seed: int) -> CakeOrder:
    """The order for a level (from 1) and a seed; the same two always give the same order."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"Cube Cakes has levels 1 to {len(LADDER)}, not {level}.")
    recipe, rng = LADDER[level - 1], random.Random(f"cake:{level}:{seed}")  # noqa: S311  (a repeatable order, not security)
    kind: Kind = "bake"
    most_wide, mice, wide, begun, box = recipe.most_wide, 0, 0, 0, (0, 0)
    if recipe.boxes:
        kind, box = "box", rng.choice(recipe.boxes)
        mice = box[0] * box[1]
    else:
        mice = rng.choice(recipe.mice)
    if recipe.sides:
        kind, box = "side", (rng.choice([w for w in recipe.sides if mice % w == 0 and mice <= w * recipe.most_deep]), 0)
        most_wide = box[0]
    if recipe.widths:
        kind, wide = "finish", rng.choice([w for w in recipe.widths if mice % w == 0])
        # "One more row" leaves one row to add; "More rows" leaves two or more where there is room for that.
        rows = mice // wide
        begun = rows - 1 if recipe.name == "One more row" else rng.randint(1, max(1, rows - 2))
    return CakeOrder(
        id=f"made-{level}-{seed}",
        name=recipe.name,
        kind=kind,
        mice=mice,
        most_wide=most_wide,
        most_deep=recipe.most_deep,
        wide=wide,
        begun=begun,
        box_wide=box[0],
        box_deep=box[1],
    )


def cubes(order: CakeOrder, wide: int, deep: int) -> int:
    """How many cubes come out: `deep` is the rows set, or for a cake that is begun, the rows added."""
    return order.wide * (order.begun + deep) if order.kind == "finish" else wide * deep


def judge(order: CakeOrder, wide: int, deep: int) -> Fault | None:
    """How far out the cake is, which is what the joke says. None when every mouse has one and there are none over."""
    out = cubes(order, wide, deep) - order.mice
    if out == 0:
        return "wont fit" if order.kind == "box" and (wide > order.box_wide or deep > order.box_deep) else None
    if out < 0:
        return "far short" if cubes(order, wide, deep) * 2 <= order.mice else "short"
    return "far over" if cubes(order, wide, deep) >= order.mice * 2 else "over"


def widths(order: CakeOrder) -> list[int]:
    """Where the width lever can stand."""
    if order.kind == "finish":
        return [order.wide]
    return [order.box_wide] if order.kind == "side" else list(range(1, order.most_wide + 1))


def ways(order: CakeOrder) -> list[tuple[int, int]]:
    """Every setting that is right."""
    low = 0 if order.kind == "finish" else 1
    high = order.most_deep - order.begun if order.kind == "finish" else order.most_deep
    return [(w, d) for w in widths(order) for d in range(low, high + 1) if judge(order, w, d) is None]
