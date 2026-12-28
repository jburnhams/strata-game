"""The audience requests and sample answers that hold Silly Theatre's Python ladder and TypeScript matcher together.

`uv run python tests/utils/silly_theatre_runs.py` writes them again after a change to `silly_theatre.py`.
"""

import json
from pathlib import Path

from strata_game import runs, silly_theatre
from strata_game.ladders import LADDERS
from strata_game.runs import ChapterOut, RunOut, RunPuzzleOut
from strata_game.silly_theatre import BLANK, LADDER, TheatreRequestOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "silly-theatre-runs.json"
SEED = 1


def _wrong_answer(request: TheatreRequestOut) -> list[str]:
    g = request.goal
    if g.kind == "actor-verb":
        if request.given[1] == BLANK:
            wrong_actor = "frog" if g.actor != "frog" else "bear"
            return ["the", wrong_actor, g.verb or "jump"]
        wrong_verb = "sleep" if g.verb != "sleep" else "jump"
        return ["the", g.actor or "bear", wrong_verb]
    if g.kind == "mood":
        wrong = "happy" if g.mood != "happy" else "sad"
        return ["the", g.actor or "bear", "is", wrong]
    if g.kind == "adverb":
        wrong = "slowly" if g.adverb != "slowly" else "quickly"
        return ["the", g.actor or "frog", g.verb or "jump", wrong]
    if g.kind == "colour-wear":
        wrong = "red" if g.colour == "blue" else "blue"
        return ["the", g.actor or "duck", "wear", "a", wrong, g.prop or "hat"]
    if g.kind == "silly-hat":
        return ["the", g.actor or "cat", "wear", "the", "hat"]
    if g.kind == "chair-weight":
        return ["the", request.deck[1], "sit", "on", "the", "chair"]
    if g.kind == "connector" and g.connector == "and":
        return ["the", request.deck[1], request.deck[3]]
    if g.kind == "connector":
        return ["the", request.deck[1], "sleep"]
    if g.kind == "because-mood":
        return ["the", request.deck[2], "is", "sad"]
    return ["the", request.deck[3], "wear", "a", "hat", "when", "it-rains"]


def made(level: int) -> RunOut:
    ladder = LADDERS["silly-theatre"]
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
        ladder_version=ladder.version,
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


def answers(run: RunOut) -> list[dict[str, object]]:
    rows: list[dict[str, object]] = []
    for one in run.puzzles:
        assert isinstance(one.puzzle, TheatreRequestOut)
        rows.append(
            {
                "level": run.level,
                "position": one.position,
                "tiles": silly_theatre.example_answer(one.puzzle),
                "match": True,
            }
        )
        rows.append({"level": run.level, "position": one.position, "tiles": _wrong_answer(one.puzzle), "match": False})
    return rows


def text() -> str:
    bags = [made(level) for level in range(1, len(LADDER) + 1)]
    lines = [bag.model_dump_json() for bag in bags]
    rows = [json.dumps(row, separators=(",", ":")) for bag in bags for row in answers(bag)]
    asks = json.dumps(silly_theatre.all_asks(), indent=1)
    return (
        '{\n"asks": '
        + asks
        + ',\n"runs": [\n'
        + ",\n".join(lines)
        + '\n],\n"answers": [\n'
        + ",\n".join(rows)
        + "\n]\n}\n"
    )


if __name__ == "__main__":
    FILE.write_text(text(), encoding="utf-8")
