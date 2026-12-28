"""The runs and judged plans that hold `turn_the_day.py` and `web/src/games/turn-the-day/rules.ts` to the same answers.

`uv run python tests/utils/turn_the_day_runs.py` writes them again after a change to `turn_the_day.py`.
"""

import json
from pathlib import Path

from strata_game import runs
from strata_game.ladders import LADDERS
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut
from strata_game.turn_the_day import DAY, HALF, LADDER, Day, judge, slip

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "turn-the-day-runs.json"
SEED = 1


def made(level: int) -> RunOut:
    """What the server answers for a new run at a level, from a fixed seed."""
    ladder = LADDERS["turn-the-day"]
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


def _judged_for_run(run: RunOut) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        day = one.puzzle
        assert isinstance(day, Day)
        right = tuple(bell.answer for bell in day.bells)
        plans: list[tuple[int, ...]] = [right]
        # Shift first bell by +60 min (and carry dependents when any exist) plus targeted slip candidates.
        plans.append(tuple((t + 60) % DAY for t in right))
        for i, bell in enumerate(day.bells):
            plans.append((*right[:i], (bell.answer + HALF) % DAY, *right[i + 1 :]))
            if bell.to is not None:
                plans.append((*right[:i], day.bells[bell.to].answer, *right[i + 1 :]))
                wrong_dir = day.bells[bell.to].answer + (-bell.gap if bell.ask == "after" else bell.gap)
                plans.append((*right[:i], wrong_dir % DAY, *right[i + 1 :]))
                base = (day.bells[bell.to].answer + 60) % DAY
                followed = (base + (bell.gap if bell.ask == "after" else -bell.gap)) % DAY
                mut = list(right)
                mut[bell.to] = base
                mut[i] = followed
                plans.append(tuple(mut))
            hour, minute = divmod(bell.answer % HALF, 60)
            swapped = ((minute // 5 % 12) * 60 + hour * 5) % DAY
            plans.append((*right[:i], swapped, *right[i + 1 :]))
            past = bell.answer % 60
            if past:
                plans.append((*right[:i], (bell.answer + (60 if past <= 30 else -60)) % DAY, *right[i + 1 :]))
            if past not in (0, 30):
                plans.append(
                    (*right[:i], (bell.answer + (60 - 2 * past if past > 30 else -2 * past)) % DAY, *right[i + 1 :])
                )
        seen: set[tuple[int, ...]] = set()
        for plan in plans:
            if plan in seen:
                continue
            seen.add(plan)
            rows.append(
                {
                    "level": run.level,
                    "day": one.position,
                    "plan": list(plan),
                    "late": judge(day, plan),
                    "slips": [slip(day, idx, plan) for idx in range(len(day.bells))],
                }
            )
    return rows


def text() -> str:
    bags = [made(level) for level in range(1, len(LADDER) + 1)]
    lines = [bag.model_dump_json() for bag in bags]
    rows = [json.dumps(row, separators=(",", ":")) for bag in bags for row in _judged_for_run(bag)]
    return '{\n"runs": [\n' + ",\n".join(lines) + '\n],\n"judged": [\n' + ",\n".join(rows) + "\n]\n}\n"


if __name__ == "__main__":
    FILE.write_text(text(), encoding="utf-8")
