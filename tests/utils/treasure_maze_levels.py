"""Writes the Treasure Maze's hand-kept levels and the run its page is tested with.

`uv run python tests/utils/treasure_maze_levels.py` writes both again. It overwrites changes made by hand, so keep those
in mind before running it.
"""

import json
from pathlib import Path

from strata_game import treasure_maze

WEB = Path(__file__).parents[2] / "web" / "src"
LEVELS = WEB / "games" / "treasure-maze" / "levels.json"


def made_by_hand() -> list[dict[str, object]]:
    """One maze for each recipe, chapter by chapter, and after each chapter a bonus maze of its hardest kind."""
    out: list[dict[str, object]] = []
    for level in range(1, len(treasure_maze.LADDER) + 1):
        made = treasure_maze.make(level, 0).model_dump()
        chapter = made["chapter"]
        out.append({**made, "id": f"{chapter}-{level}"})
        if level == len(treasure_maze.LADDER) or treasure_maze.chapter_of(level + 1) != chapter:
            extra = treasure_maze.make(level, 1).model_dump()
            out.append({**extra, "id": f"{chapter}-bonus", "name": "One more", "bonus": True})
    return out


if __name__ == "__main__":
    LEVELS.write_text(json.dumps(made_by_hand(), indent=2) + "\n")
