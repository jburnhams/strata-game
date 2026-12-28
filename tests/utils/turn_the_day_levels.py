"""Turn the Day's days made by hand: four in each chapter, and a bonus one.

`uv run python tests/utils/turn_the_day_levels.py` writes them for the game after a change here.
"""

import json
from dataclasses import dataclass
from pathlib import Path

from strata_game.turn_the_day import CHAPTERS, Day, Planned, Recipe, tell

LEVELS = Path(__file__).parents[2] / "web" / "src" / "games" / "turn-the-day" / "levels.json"

AM, PM = 0, 12 * 60


def at(job: str, half: int, hour: int, minute: int = 0) -> Planned:
    return Planned(job, half + hour % 12 * 60 + minute)


@dataclass(frozen=True)
class Level:
    chapter: str
    key: str
    name: str
    kind: int  # which of its chapter's recipes it is made to
    bells: tuple[Planned | tuple[str, int, int], ...]  # at a time, or so long after (or before) one planned before it
    order: tuple[int, ...] = ()  # the order the clues are given in, if not the order the bells are planned in
    bonus: bool = False

    @property
    def recipe(self) -> Recipe:
        return CHAPTERS[self.chapter][self.kind]


BY_HAND: tuple[Level, ...] = (
    Level("time", "bread", "Bread and books", 0, (at("The bakery opens", AM, 6), at("The library opens", AM, 10))),
    Level("time", "school", "A school day", 1, (at("School starts", AM, 8, 30), at("Lunch", PM, 12, 30))),
    Level(
        "time",
        "market",
        "Market day",
        2,
        (at("The market opens", AM, 8, 15), at("The band practises", AM, 10, 45), at("The ferry sails", PM, 2, 30)),
    ),
    Level(
        "time",
        "out",
        "A day out",
        2,
        (at("The train goes", AM, 9, 15), at("The ducks are fed", PM, 3, 45), at("The show starts", PM, 6, 30)),
    ),
    Level(
        "time",
        "bonus",
        "Up with the owl",
        2,
        (at("The milk comes", AM, 5, 45), at("The owl goes to bed", AM, 6, 15), at("The owl gets up", PM, 8, 30)),
        bonus=True,
    ),
    Level(
        "halves",
        "twice",
        "Half past seven, twice",
        0,
        (at("Breakfast", AM, 7, 30), at("Football", PM, 4), at("Bedtime", PM, 7, 30)),
    ),
    Level(
        "halves",
        "owl",
        "The sleepy owl",
        0,
        (at("The owl goes to bed", AM, 6, 30), at("Lunch", PM, 1), at("The owl gets up", PM, 9)),
    ),
    Level(
        "halves",
        "boats",
        "Books and boats",
        0,
        (at("The library opens", AM, 9, 30), at("The ferry sails", PM, 5), at("The show starts", PM, 7)),
    ),
    Level(
        "halves",
        "splash",
        "Splish splash",
        0,
        (at("The ducks are fed", AM, 8), at("Tea", PM, 4, 30), at("Bath time", PM, 6, 30)),
    ),
    Level(
        "halves",
        "bonus",
        "Lights on",
        0,
        (
            at("The post goes out", AM, 10, 30),
            at("The band practises", PM, 2, 30),
            at("The street lamps come on", PM, 8, 30),
        ),
        bonus=True,
    ),
    Level("later", "school", "Eat up, then off", 0, (at("Breakfast", AM, 8), ("School starts", 0, 60))),
    Level(
        "later", "books", "Apples, then books", 0, (at("The market opens", AM, 8, 30), ("The library opens", 0, 120))
    ),
    Level(
        "later",
        "milk",
        "Milk first",
        1,
        (at("The milk comes", AM, 6), ("Breakfast", 0, 60), ("The post goes out", 1, 90)),
    ),
    Level("later", "goal", "Goal!", 1, (at("Lunch", PM, 12, 30), ("School ends", 0, 120), ("Football", 1, 60))),
    Level(
        "later",
        "bonus",
        "All the way to bed",
        1,
        (at("Tea", PM, 4), ("Bath time", 0, 120), ("Bedtime", 1, 90)),
        bonus=True,
    ),
    Level(
        "fives",
        "past",
        "Just past",
        0,
        (at("The bakery opens", AM, 7, 5), at("Lunch", PM, 12, 20), at("The ferry sails", PM, 4, 10)),
    ),
    Level(
        "fives",
        "nearly",
        "Very nearly",
        0,
        (at("Breakfast", AM, 7, 55), at("School ends", PM, 2, 50), at("Bath time", PM, 5, 40)),
    ),
    Level(
        "fives",
        "ducks",
        "Ducks on a train",
        0,
        (at("The train goes", AM, 6, 25), at("The ducks are fed", AM, 11, 35), at("The show starts", PM, 7, 20)),
    ),
    Level(
        "fives",
        "letter",
        "A letter for the owl",
        0,
        (at("The post goes out", AM, 9, 50), at("Tea", PM, 3, 35), at("The owl gets up", PM, 8, 40)),
    ),
    Level(
        "fives",
        "bonus",
        "The night train",
        0,
        (
            at("The owl goes to bed", AM, 5, 55),
            at("The street lamps come on", PM, 9, 5),
            at("The train goes", PM, 9, 55),
        ),
        bonus=True,
    ),
    Level(
        "ready",
        "school",
        "Ready for school",
        0,
        (at("School starts", AM, 9), ("Breakfast", 0, -45), ("The milk comes", 1, -90)),
    ),
    Level(
        "ready",
        "show",
        "Ready for the show",
        0,
        (at("The show starts", PM, 7, 30), ("Tea", 0, -90), ("Football", 1, -60)),
    ),
    Level(
        "ready",
        "train",
        "Catch the train",
        1,
        (at("The train goes", AM, 9, 40), at("Lunch", PM, 1, 15), ("The post goes out", 0, -10)),
    ),
    Level(
        "ready",
        "ferry",
        "Catch the ferry",
        1,
        (at("The ferry sails", PM, 3, 25), at("The market opens", AM, 8, 50), ("Tea", 0, 20)),
    ),
    Level(
        "ready",
        "bonus",
        "Curtain up",
        1,
        (at("The show starts", PM, 7, 35), at("The library opens", AM, 10, 5), ("The street lamps come on", 0, -30)),
        bonus=True,
    ),
    Level(
        "busy",
        "toast",
        "Toast and letters",
        0,
        (at("The bakery opens", AM, 6, 45), ("Breakfast", 0, 40), ("The post goes out", 1, 40)),
    ),
    Level(
        "busy",
        "morning",
        "A muddled morning",
        1,
        (at("School starts", AM, 9), ("Breakfast", 0, -75), ("The milk comes", 1, -45), ("The library opens", 0, 60)),
        (2, 0, 1, 3),
    ),
    Level(
        "busy",
        "evening",
        "A muddled evening",
        1,
        (at("The show starts", PM, 7), ("Tea", 0, -90), ("Football", 1, -30), ("Bedtime", 0, 90)),
        (3, 2, 0, 1),
    ),
    Level(
        "busy",
        "everyone",
        "Everyone is busy",
        2,
        (
            at("The train goes", AM, 8, 25),
            at("Tea", PM, 4, 10),
            ("School starts", 0, 35),
            ("The post goes out", 2, 50),
            ("Football", 1, -40),
        ),
        (3, 1, 0, 4, 2),
    ),
    Level(
        "busy",
        "bonus",
        "The busiest day of all",
        2,
        (
            at("The ferry sails", AM, 7, 45),
            at("Lunch", PM, 1, 20),
            ("The market opens", 0, 40),
            ("The library opens", 2, 90),
            ("School ends", 1, 80),
        ),
        (4, 3, 0, 2, 1),
        bonus=True,
    ),
)


def day(level: Level) -> Day:
    made: list[Planned] = []
    for bell in level.bells:
        if not isinstance(bell, Planned):
            job, to, gap = bell
            bell = Planned(job, made[to].time + gap, to, gap)
        made.append(bell)
    order = level.order or tuple(range(len(made)))
    return tell(f"{level.chapter}-{level.key}", level.name, level.recipe, made, order)


def text() -> str:
    made = [
        {**day(level).model_dump(), "chapter": level.chapter, **({"bonus": True} if level.bonus else {})}
        for level in BY_HAND
    ]
    return "[\n" + ",\n".join(json.dumps(one) for one in made) + "\n]\n"


if __name__ == "__main__":
    LEVELS.write_text(text(), encoding="utf-8")
