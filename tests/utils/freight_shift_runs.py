"""The runs and packed vans that hold the server's rules and the game's own to the same answers.

`uv run python tests/utils/freight_shift_runs.py` writes them again after a change to `freight_shift.py`.
"""

import itertools
import json
from pathlib import Path

from strata_game import freight_shift, runs
from strata_game.ladders import LADDERS
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "freight-shift-runs.json"
SEED = 1
EACH = 4  # packings written for a job


def made(level: int) -> RunOut:
    """What the server answers for a new run at a level, from a fixed seed."""
    ladder = LADDERS["freight-shift"]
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


def packed(run: RunOut) -> list[dict[str, object]]:
    """A few ways of getting each job's load in, and where its round sticks."""
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        job = one.puzzle
        assert isinstance(job, freight_shift.Job)
        for layout in itertools.islice(freight_shift.layouts(job), 0, EACH * 7, 7):
            rows.append(
                {
                    "job": job.model_dump(mode="json"),
                    "poses": {ident: pose.model_dump() for ident, pose in layout.items()},
                    "squares": {p.id: freight_shift.squares(p, layout[p.id]) for p in job.pieces},
                    "blocked": freight_shift.blocked(job, layout),
                }
            )
    return rows


def fixtures() -> dict[str, object]:
    all_runs = [made(level) for level in range(1, len(freight_shift.LADDER) + 1)]
    return {
        "runs": [run.model_dump(mode="json") for run in all_runs],
        "packed": [row for run in all_runs for row in packed(run)],
    }


if __name__ == "__main__":
    FILE.write_text(json.dumps(fixtures(), separators=(",", ":")) + "\n")
