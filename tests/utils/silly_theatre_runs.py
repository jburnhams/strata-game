"""The audience requests and sample answers that hold Silly Theatre's Python ladder and TypeScript matcher together.

`uv run python tests/utils/silly_theatre_runs.py` writes them again after a change to `silly_theatre.py`.
"""

import json
from pathlib import Path

from strata_game import runs, silly_theatre
from strata_game.ladders import LADDERS
from strata_game.runs import RunOut, RunPuzzleOut
from strata_game.silly_theatre import LADDER, TheatreRequestOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "silly-theatre-runs.json"
SEED = 1


def _wrong_answer(request: TheatreRequestOut) -> list[str]:
    g = request.goal
    if g.kind == "ending":
        return [*request.given, "!"]
    if g.kind == "mood":
        wrong = "happy" if g.mood != "happy" else "sad"
        return [*request.given, wrong, "."]
    if g.kind == "adverb":
        assert g.verb is not None
        return [*request.given, g.verb, request.deck[5], "."]
    if g.kind == "colour-wear":
        assert g.actor is not None
        assert g.prop is not None
        wrong = "red" if g.colour == "blue" else "blue"
        return ["the", g.actor, "wear", wrong, g.prop, "."]
    if g.kind == "silly-hat":
        return [*request.given, "hat", "."]
    if g.kind == "chair-weight":
        return ["the", request.deck[1], "."]
    if g.kind == "connector" and g.connector == "and":
        return ["the", request.deck[1], request.deck[3], "."]
    if g.kind == "connector":
        return ["the", request.deck[1], "sleep", "."]
    if g.kind == "because-mood":
        return ["the", request.deck[1], "is", "sad", "."]
    return ["the", request.deck[1], "wear", "hat", "when", "it-rains", "."]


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
        for n, slot in enumerate(runs.compose(level))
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
        chapter=None,
        chapters=[],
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
