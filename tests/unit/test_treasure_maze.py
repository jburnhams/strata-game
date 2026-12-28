from __future__ import annotations

import json
import random
from pathlib import Path

import pytest
import treasure_maze_levels
from strata_python.games import maze

from strata_game import treasure_maze
from strata_game.ladders import ladder_of

WEB = Path(__file__).parents[2] / "web" / "src" / "games" / "treasure-maze"


def test_every_level_makes_a_maze_with_a_safe_way_to_the_treasure() -> None:
    ladder = ladder_of("treasure-maze")
    assert len(ladder.levels) == len(treasure_maze.LADDER)
    for level, recipe in enumerate(treasure_maze.LADDER, start=1):
        made = treasure_maze.make(level, 7)
        assert made == treasure_maze.make(level, 7)
        assert made.chapter == treasure_maze.chapter_of(level)
        assert len(made.grid) == 2 * recipe.size + 1
        assert len(made.traps) == recipe.traps
        traps = {(spot.x, spot.y) for spot in made.traps}
        seen = {(made.start.x, made.start.y)}
        queue = list(seen)
        for x, y in queue:
            for near in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if made.grid[near[1]][near[0]] != "#" and near not in seen and near not in traps:
                    seen.add(near)
                    queue.append(near)
        assert (made.treasure.x, made.treasure.y) in seen
        assert_locks(made, recipe.gate)


def assert_locks(made: treasure_maze.MazeOut, gated: bool) -> None:
    """A gate shuts the way to the treasure, and its key can be fetched with it shut."""
    assert (made.gate is not None) == (made.key is not None) == gated
    if made.gate is None or made.key is None:
        return
    start, goal = (made.start.x, made.start.y), (made.treasure.x, made.treasure.y)
    traps = {(spot.x, spot.y) for spot in made.traps}
    shut = {(made.gate.x, made.gate.y), *traps}
    assert maze.shortest_path(made.grid, start, goal, shut) is None
    assert maze.shortest_path(made.grid, start, (made.key.x, made.key.y), shut)


def test_there_is_no_gate_where_there_is_a_way_round_or_nowhere_for_its_key() -> None:
    ring = ["#####", "#...#", "#.#.#", "#...#", "#####"]
    assert treasure_maze.lay_gate(ring, (1, 1), (3, 3), [], random.Random(1)) is None  # noqa: S311
    passage = ["#######", "#.....#", "#######"]
    assert treasure_maze.lay_gate(passage, (1, 1), (5, 1), [], random.Random(1)) is None  # noqa: S311


@pytest.mark.parametrize("level", [0, len(treasure_maze.LADDER) + 1])
def test_there_is_no_maze_off_the_ladder(level: int) -> None:
    with pytest.raises(ValueError, match="levels 1 to"):
        treasure_maze.make(level, 1)


def test_a_maze_that_cannot_hold_its_mud_is_tried_again_then_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    tries: list[int] = []

    def none(*_args: object) -> list[tuple[int, int]]:
        tries.append(1)
        return []

    monkeypatch.setattr(treasure_maze, "lay_traps", none)
    muddy = next(level for level, recipe in enumerate(treasure_maze.LADDER, start=1) if recipe.traps)
    with pytest.raises(RuntimeError, match="No maze"):
        treasure_maze.make(muddy, 1)
    assert tries


def test_the_hand_kept_levels_are_sound_mazes_however_they_were_edited() -> None:
    levels = json.loads((WEB / "levels.json").read_text())
    assert len({level["id"] for level in levels}) == len(levels)
    for level in levels:
        made = treasure_maze.MazeOut.model_validate({key: value for key, value in level.items() if key != "bonus"})
        assert made.chapter in treasure_maze.CHAPTERS
        traps = {(spot.x, spot.y) for spot in made.traps}
        start = (made.start.x, made.start.y)
        beside = maze.neighbours(made.grid, start)  # and the rooms one press walks to
        assert not traps & {*beside, *((2 * x - start[0], 2 * y - start[1]) for x, y in beside)}
        assert maze.shortest_path(made.grid, start, (made.treasure.x, made.treasure.y), traps)
        assert_locks(made, made.gate is not None)


def test_the_maker_writes_one_maze_for_each_recipe_and_a_bonus_for_each_chapter() -> None:
    made = treasure_maze_levels.made_by_hand()
    assert [level["chapter"] for level in made if not level.get("bonus")] == [
        treasure_maze.chapter_of(level) for level in range(1, len(treasure_maze.LADDER) + 1)
    ]
    assert [level["chapter"] for level in made if level.get("bonus")] == list(treasure_maze.CHAPTERS)


def test_each_chapter_has_its_words_and_its_little_show() -> None:
    chapters = json.loads((WEB / "chapters.json").read_text())
    levels = json.loads((WEB / "levels.json").read_text())
    assert [chapter["id"] for chapter in chapters] == list(treasure_maze.CHAPTERS)
    for chapter in chapters:
        assert chapter["title"]
        assert chapter["hint"]
        assert chapter["plan"]
        assert chapter["show"] == next(level["id"] for level in levels if level["chapter"] == chapter["id"])
