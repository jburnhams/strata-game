"""Cube Cakes' levels made by hand.

`uv run python tests/utils/cube_cakes_levels.py` writes them for the game after a change here.
"""

import json
from pathlib import Path

from strata_game.cube_cakes import CakeOrder

LEVELS = Path(__file__).parents[2] / "web" / "src" / "games" / "cube-cakes" / "levels.json"


def bake(name: str, mice: int, most_wide: int, most_deep: int) -> CakeOrder:
    return CakeOrder(
        id="", name=name, kind="bake", mice=mice, most_wide=most_wide, most_deep=most_deep, wide=0, begun=0
    )


def finish(name: str, mice: int, wide: int, begun: int) -> CakeOrder:
    return CakeOrder(id="", name=name, kind="finish", mice=mice, most_wide=1, most_deep=5, wide=wide, begun=begun)


def box(name: str, wide: int, deep: int) -> CakeOrder:
    return bake(name, wide * deep, 5, 5).model_copy(update={"kind": "box", "box_wide": wide, "box_deep": deep})


def side(name: str, mice: int, wide: int) -> CakeOrder:
    return bake(name, mice, wide, 5).model_copy(update={"kind": "side", "box_wide": wide})


# Each chapter: its levels in order, the last one a bonus. The first order of all is the one Pip's words are about.
CHAPTERS: dict[str, tuple[CakeOrder, ...]] = {
    "long": (
        bake("Three mice", 3, 5, 1),
        bake("Five mice", 5, 5, 1),
        bake("Just a pair", 2, 5, 1),
        bake("Four in a line", 4, 5, 1),
        bake("Only one", 1, 5, 1),
    ),
    "two_rows": (
        bake("Four and two rows", 4, 5, 2),
        bake("Eight in two rows", 8, 5, 2),
        bake("Six friends", 6, 5, 2),
        bake("Ten is a squeeze", 10, 5, 2),
        bake("A little pair", 2, 5, 2),
    ),
    "rows": (
        bake("Nine mice", 9, 5, 5),
        bake("Six again", 6, 5, 5),
        bake("Eight hungry mice", 8, 5, 5),
        bake("Four in a corner", 4, 5, 5),
        bake("Twelve at the party", 12, 5, 5),
    ),
    "one_more_row": (
        finish("One row short", 9, 3, 2),
        finish("Two more rows", 8, 2, 2),
        finish("Another three", 6, 3, 1),
        finish("A long way to go", 8, 2, 1),
        finish("Batch forgot some", 12, 3, 2),
    ),
    "turn_round": (
        box("A tall thin box", 1, 4),
        box("Two by three", 2, 3),
        box("Now turn it", 2, 4),
        box("The long thin one", 1, 5),
        box("A big deep box", 2, 5),
    ),
    "in_this_box": (
        side("Six in a box of threes", 6, 3),
        side("Eight in twos", 8, 2),
        side("Nine in threes", 9, 3),
        side("Eight in fours", 8, 4),
        side("A dozen in threes", 12, 3),
    ),
}


def levels() -> list[dict[str, object]]:
    out: list[dict[str, object]] = []
    for chapter, orders in CHAPTERS.items():
        for at, order in enumerate(orders):
            bonus = at == len(orders) - 1
            key = f"{chapter}-{'bonus' if bonus else at + 1}"
            out.append({**order.model_dump(), "id": key, "chapter": chapter, **({"bonus": True} if bonus else {})})
    return out


if __name__ == "__main__":
    LEVELS.write_text("[\n" + ",\n".join(json.dumps(level) for level in levels()) + "\n]\n")
