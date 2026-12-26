"""The maps and answers that hold the game's rules in Python and in TypeScript to each other.

`uv run python tests/utils/post_island_runs.py` writes them again after a change to the rules or the map maker.
"""

import json
import random
from pathlib import Path

from strata_game import post_island
from strata_game.post_island import HEADINGS, LADDER, Place, RunOut

FILE = Path(__file__).parents[2] / "web" / "src" / "mocks" / "post-island-runs.json"
SEED = 1


def played(run: RunOut) -> list[dict[str, object]]:
    """For each map its shortest plan, and that plan with one card changed at random, with where each ends."""
    rng = random.Random(run.level)  # noqa: S311
    rows = []
    for n, made in enumerate(run.maps):
        recipe = LADDER[max(0, run.level - 1 - (n == post_island.RUN - 1))]
        grid, deck = tuple(made.map), post_island.deck_of(recipe)
        start = Place(*post_island.find(grid, "S"), HEADINGS.index(made.facing))
        found = post_island.solve(grid, start, deck)
        assert found, made.id
        slip = list(found[2])
        slip[rng.randrange(len(slip))] = rng.choice(deck)
        for plan in (found[2], slip):
            at, end = post_island.run(grid, start, plan)
            place = {"x": at.x, "y": at.y, "heading": HEADINGS[at.heading], "open": at.open}
            rows.append({"level": run.level, "map": n, "shortest": found[0], "plan": plan, "end": end, "place": place})
    return rows


def text() -> str:
    runs = [post_island.make_run(level, SEED) for level in range(1, len(LADDER) + 1)]
    lines = [run.model_dump_json() for run in runs]
    rows = [json.dumps(row, separators=(",", ":")) for run in runs for row in played(run)]
    return '{\n"runs": [\n' + ",\n".join(lines) + '\n],\n"played": [\n' + ",\n".join(rows) + "\n]\n}\n"


if __name__ == "__main__":
    FILE.write_text(text(), encoding="utf-8")
