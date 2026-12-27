"""Every game that has levels, by its slug: what `runs.py` can make a run of.

A new game adds one `Ladder` here, and its puzzle's type to `Puzzle`. Runs, scores, the next level and what comes back
are then the same for it as for every other game.
"""

from collections.abc import Callable
from dataclasses import dataclass

from strata_game import post_island, potion_shop, silly_theatre

Puzzle = post_island.MapOut | silly_theatre.TheatreRequestOut | potion_shop.Order


@dataclass(frozen=True)
class Ladder:
    slug: str
    version: int  # goes up when a level comes to mean something else, so older scores can still be read
    levels: tuple[str, ...]  # their names, easiest first
    make: Callable[[int, int], Puzzle]  # a level from 1 and a seed: always the same puzzle for the same two

    def name(self, level: int) -> str:
        return self.levels[level - 1]


LADDERS = {
    ladder.slug: ladder
    for ladder in (
        Ladder("post-island", 5, tuple(recipe.name for recipe in post_island.LADDER), post_island.make),
        Ladder("silly-theatre", 2, tuple(spec.name for spec in silly_theatre.LADDER), silly_theatre.make),
        Ladder("potion-shop", 1, tuple(recipe.name for recipe in potion_shop.LADDER), potion_shop.make),
    )
}


def ladder_of(game_slug: str) -> Ladder:
    if game_slug not in LADDERS:
        raise KeyError(f"There is no game called {game_slug} with levels.")
    return LADDERS[game_slug]
