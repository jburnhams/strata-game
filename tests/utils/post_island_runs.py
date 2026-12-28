"""The maps and answers that hold the game's rules in Python and in TypeScript to each other.

`uv run python tests/utils/post_island_runs.py` writes them again after a change to the rules or the map maker.
"""

import json
import random
from pathlib import Path

from strata_game import post_island, runs
from strata_game.ladders import LADDERS
from strata_game.post_island import HEADINGS, LADDER, Goal, MapOut, Place
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "post-island-runs.json"
SEED = 1


def goal_of(made: MapOut) -> Goal:
    return Goal(made.stops, made.in_order, made.answer or "G")


def made(level: int) -> RunOut:
    """A run at this level as the server first answers it, numbered by its level."""
    ladder = LADDERS["post-island"]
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
        ladder_version=1,
        game_slug=ladder.slug,
        profile_id=None,
        level=level,
        levels=len(ladder.levels),
        name=ladder.name(level),
        score=None,
        next_level=level,
        chapter=ladder.chapter(level),
        chapters=[ChapterOut(id=chapter, first=first) for chapter, first in ladder.chapters],
        puzzles=puzzles,
    )


def played(run: RunOut) -> list[dict[str, object]]:
    """For each map its shortest plan, and that plan with one card changed at random, with where each ends."""
    rng = random.Random(run.level)  # noqa: S311
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        grid, deck = tuple(one.puzzle.map), post_island.deck_of(LADDER[one.level - 1])
        start = Place(*post_island.find(grid, "S"), HEADINGS.index(one.puzzle.facing))
        goal = goal_of(one.puzzle)
        found = post_island.solve(grid, start, deck, goal, body=one.puzzle.body)
        assert found, one.puzzle.id
        best = found[2]
        if LADDER[one.level - 1].hand:  # a stock was counted out for this very plan
            best = min(
                post_island.plays(grid, start, one.puzzle.hand, goal, one.puzzle.use_all, one.puzzle.body), key=len
            )
        slip = list(best)
        slip[rng.randrange(len(slip))] = rng.choice(deck)
        for plan in (best, slip):
            at, end = post_island.run(grid, start, plan, goal, one.puzzle.body)
            place = {
                "x": at.x,
                "y": at.y,
                "heading": HEADINGS[at.heading],
                "open": at.open,
                "got": at.got,
                "kit": at.kit,
            }
            rows.append(
                {
                    "level": run.level,
                    "map": one.position,
                    "shortest": len(best),
                    "plan": plan,
                    "end": end,
                    "place": place,
                }
            )
    return rows


def lines(level: int) -> tuple[str, list[str]]:
    """What the file says of one level: its run, and the plans played on its maps."""
    run = made(level)
    return run.model_dump_json(), [json.dumps(row, separators=(",", ":")) for row in played(run)]


def text(levels: list[tuple[str, list[str]]]) -> str:
    """The whole file, from the lines of every level in order."""
    bags, rows = [bag for bag, _ in levels], [row for _, rows in levels for row in rows]
    return '{\n"runs": [\n' + ",\n".join(bags) + '\n],\n"played": [\n' + ",\n".join(rows) + "\n]\n}\n"


def written() -> list[tuple[str, list[str]]]:
    """The lines the file holds now, level by level."""
    bags, _, rest = FILE.read_text(encoding="utf-8").removeprefix('{\n"runs": [\n').partition('\n],\n"played": [\n')
    rows = rest.removesuffix("\n]\n}\n").split(",\n")
    by_level: dict[int, list[str]] = {}
    for row in rows:
        by_level.setdefault(json.loads(row)["level"], []).append(row)
    return [(bag, by_level[json.loads(bag)["level"]]) for bag in bags.split(",\n")]


if __name__ == "__main__":
    FILE.write_text(text([lines(level) for level in range(1, len(LADDER) + 1)]), encoding="utf-8")
