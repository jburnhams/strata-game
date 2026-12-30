"""Synced JSON snapshot of the read-only *Turn the Day* Market World slice for offline and static-site play.

`uv run python tests/utils/turn_the_day_slice.py` writes `web/src/town/turn-the-day-slice.json` again after a change
to `strata_game.world.build_turn_the_day_slice`.
"""

from pathlib import Path

from strata_game import world

FILE = Path(__file__).parents[2] / "web" / "src" / "town" / "turn-the-day-slice.json"


def text() -> str:
    return world.get_turn_the_day_slice().model_dump_json() + "\n"


if __name__ == "__main__":
    FILE.write_text(text(), encoding="utf-8")
