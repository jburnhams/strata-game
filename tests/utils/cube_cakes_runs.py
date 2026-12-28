"""The runs and baked cakes that hold the server's rules and the game's own to the same answers.

`uv run python tests/utils/cube_cakes_runs.py` writes them again after a change to `cube_cakes.py`.
"""

import json
from pathlib import Path

from strata_game import cube_cakes, runs
from strata_game.ladders import LADDERS
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "cube-cakes-runs.json"
SEED = 1


def made(level: int) -> RunOut:
    """What the server answers for a new run at a level, from a fixed seed."""
    ladder = LADDERS["cube-cakes"]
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
        ladder_version=ladder.version,
        level=level,
        levels=len(ladder.levels),
        name=ladder.name(level),
        score=None,
        next_level=level,
        chapter=ladder.chapter(level),
        chapters=[ChapterOut(id=chapter, first=first) for chapter, first in ladder.chapters],
        puzzles=puzzles,
    )


def baked(run: RunOut) -> list[dict[str, object]]:
    """Every setting of the levers for each order of a run, and how it comes out."""
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        order = one.puzzle
        assert isinstance(order, cube_cakes.CakeOrder)
        rows += [
            {
                "order": order.model_dump(),
                "wide": wide,
                "deep": deep,
                "fault": cube_cakes.judge(order, wide, deep),
            }
            for wide in ([order.wide] if order.kind == "finish" else range(1, order.most_wide + 1))
            for deep in range(0 if order.kind == "finish" else 1, order.most_deep + 1 - order.begun)
        ]
    return rows


def fixtures() -> dict[str, object]:
    all_runs = [made(level) for level in range(1, len(cube_cakes.LADDER) + 1)]
    return {
        "runs": [run.model_dump(mode="json") for run in all_runs],
        "baked": [row for run in all_runs for row in baked(run)],
    }


if __name__ == "__main__":
    FILE.write_text(json.dumps(fixtures(), separators=(",", ":")) + "\n")
