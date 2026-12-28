"""The runs and served jugs that hold the server's rules and the game's own to the same answers.

`uv run python tests/utils/potion_shop_runs.py` writes them again after a change to `potion_shop.py`.
"""

import json
import re
from pathlib import Path

from strata_game import potion_shop, runs
from strata_game.ladders import LADDERS
from strata_game.potion_shop import LADDER, SHOP_WARMTH, Order, Thing
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "potion-shop-runs.json"
SEED = 1


def made(level: int) -> RunOut:
    """What the server answers for a new run at a level, from a fixed seed."""
    ladder = LADDERS["potion-shop"]
    puzzles = [
        RunPuzzleOut(
            position=n,
            level=slot.level,
            name=ladder.name(slot.level),
            back=slot.back,
            tries=0,
            helped=False,
            done=False,
            score=None,
            puzzle=ladder.make(slot.level, SEED * runs.LENGTH + n),
        )
        for n, slot in enumerate(runs.compose(level, mate=next(iter(ladder.mates(level)), None)))
    ]
    return RunOut(
        id=level,
        game_slug=ladder.slug,
        profile_id=None,
        ladder_version=1,
        level=level,
        levels=len(ladder.levels),
        name=ladder.name(level),
        score=None,
        next_level=level,
        chapter=ladder.chapter(level),
        chapters=[ChapterOut(id=chapter, first=first) for chapter, first in ladder.chapters],
        puzzles=puzzles,
    )


def right(order: Order) -> dict[Thing, int]:
    return {part.thing: part.amount for part in order.parts}


def mix_ups(order: Order) -> list[dict[Thing, int]]:
    """Jugs that people who go wrong in a known way would serve, whether or not this order invites it."""
    first, jug = order.parts[0], order.jug
    if len(order.parts) == 2:
        return [{first.thing: first.amount, order.parts[1].thing: order.parts[1].amount - first.amount}]
    found = [{first.thing: int(first.asked.split(" of ")[1].split()[0])}] if re.search(r" of \d", first.asked) else []
    if jug.number > jug.mark:
        below = first.amount // jug.number * jug.number
        found += [{first.thing: below + (first.amount - below) // worth * jug.mark} for worth in (1, 10, 100)]
    return found


def served(run: RunOut) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        order = one.puzzle
        assert isinstance(order, Order)
        good, warmth = right(order), order.warmth or SHOP_WARMTH
        first = order.parts[0].thing
        other = next(thing for thing in potion_shop.THINGS if thing not in good)
        tries: list[tuple[dict[Thing, int], int]] = [
            (good, warmth),
            ({**good, first: good[first] - order.jug.step}, warmth - 1),
            ({**good, first: good[first] + order.jug.step}, warmth + 1),
            ({**good, other: order.jug.step}, warmth),
            *((jug, warmth) for jug in mix_ups(order)),
        ]
        rows += [
            {
                "level": run.level,
                "order": one.position,
                "poured": {thing: amount for thing, amount in jug.items() if amount},
                "warmth": at,
                "wrong": potion_shop.judge(order, jug, at),
                "slip": potion_shop.slip(order, jug),
            }
            for jug, at in tries
        ]
    return rows


def text() -> str:
    bags = [made(level) for level in range(1, len(LADDER) + 1)]
    lines = [bag.model_dump_json() for bag in bags]
    rows = [json.dumps(row, separators=(",", ":")) for bag in bags for row in served(bag)]
    return '{\n"runs": [\n' + ",\n".join(lines) + '\n],\n"served": [\n' + ",\n".join(rows) + "\n]\n}\n"


if __name__ == "__main__":
    FILE.write_text(text(), encoding="utf-8")
