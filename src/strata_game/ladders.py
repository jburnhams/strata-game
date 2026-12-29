"""Every game that has levels, by its slug: what `runs.py` can make a run of.

A new game adds one `Ladder` here, and its puzzle's type to `Puzzle`. Runs, scores, the next level and what comes back
are then the same for it as for every other game.
"""

import itertools
from collections.abc import Callable
from dataclasses import dataclass

from strata_game import cube_cakes, freight_shift, post_island, potion_shop, silly_theatre, treasure_maze, turn_the_day

Puzzle = (
    post_island.MapOut
    | silly_theatre.TheatreRequestOut
    | potion_shop.Order
    | turn_the_day.Day
    | treasure_maze.MazeOut
    | cube_cakes.CakeOrder
    | freight_shift.Job
)


@dataclass(frozen=True)
class Ladder:
    slug: str
    version: int  # goes up when a level comes to mean something else, so older scores can still be read
    levels: tuple[str, ...]  # their names, easiest first
    make: Callable[[int, int], Puzzle]  # a level from 1 and a seed: always the same puzzle for the same two
    chapters: tuple[tuple[str, int], ...] = ()  # each one's id and first level, for a game that is told in chapters

    def name(self, level: int) -> str:
        return self.levels[level - 1]

    def chapter(self, level: int) -> int | None:
        """Which chapter a level is in, from 0."""
        return sum(first <= level for _, first in self.chapters) - 1 if self.chapters else None

    def levels_of(self, chapter: str) -> range:
        """The levels of the chapter with this id."""
        for at, (name, first) in enumerate(self.chapters):
            if name == chapter:
                after = self.chapters[at + 1][1] if at + 1 < len(self.chapters) else len(self.levels) + 1
                return range(first, after)
        raise ValueError(f"There is no chapter called {chapter} in {self.slug}.")

    def mates(self, level: int) -> range:
        """The levels before this one to mix in with it: those of its chapter, or of the last one when it opens a new
        one. The level just before is not among them, as every run ends on that already."""
        chapter = self.chapter(level)
        if chapter is None:
            return range(0)
        here = range(self.chapters[chapter][1], level - 1)
        return here or range(self.chapters[max(0, chapter - 1)][1], level - 1)


def _firsts(sizes: dict[str, int]) -> tuple[tuple[str, int], ...]:
    ends = itertools.accumulate(sizes.values(), initial=1)
    return tuple(zip(sizes, ends, strict=False))


LADDERS = {
    ladder.slug: ladder
    for ladder in (
        Ladder(
            "post-island",
            12,
            tuple(recipe.name for recipe in post_island.LADDER),
            post_island.make,
            _firsts({chapter: len(recipes) for chapter, recipes in post_island.CHAPTERS.items()}),
        ),
        Ladder(
            "silly-theatre",
            3,
            tuple(spec.name for spec in silly_theatre.LADDER),
            silly_theatre.make,
            _firsts({chapter: len(specs) for chapter, specs in silly_theatre.CHAPTERS.items()}),
        ),
        Ladder(
            "potion-shop",
            3,
            tuple(recipe.name for recipe in potion_shop.LADDER),
            potion_shop.make,
            _firsts({chapter: len(recipes) for chapter, recipes in potion_shop.CHAPTERS.items()}),
        ),
        Ladder(
            "cube-cakes",
            1,
            tuple(recipe.name for recipe in cube_cakes.LADDER),
            cube_cakes.make,
            _firsts({chapter: len(recipes) for chapter, recipes in cube_cakes.CHAPTERS.items()}),
        ),
        Ladder(
            "freight-shift",
            2,
            tuple(recipe.name for recipe in freight_shift.LADDER),
            freight_shift.make,
            _firsts({chapter: len(recipes) for chapter, recipes in freight_shift.CHAPTERS.items()}),
        ),
        Ladder(
            "turn-the-day",
            2,
            tuple(recipe.name for recipe in turn_the_day.LADDER),
            turn_the_day.make,
            _firsts({chapter: len(recipes) for chapter, recipes in turn_the_day.CHAPTERS.items()}),
        ),
        Ladder(
            "treasure-maze",
            2,
            tuple(recipe.name for recipe in treasure_maze.LADDER),
            treasure_maze.make,
            _firsts({chapter: len(recipes) for chapter, recipes in treasure_maze.CHAPTERS.items()}),
        ),
    )
}


def ladder_of(game_slug: str) -> Ladder:
    if game_slug not in LADDERS:
        raise KeyError(f"There is no game called {game_slug} with levels.")
    return LADDERS[game_slug]
