"""Turn the Day's rules and puzzle maker: a level and a seed in, one day to plan out, with the one plan that works.

Ported from `games/turn-the-day/days.py` with `ApiModel` shapes so FastAPI and OpenAPI share one contract.
`web/src/games/turn-the-day/rules.ts` judges by the same rules; `web/src/mocks/turn-the-day-runs.json`, written by
`tests/utils/turn_the_day_runs.py`, holds the two to the same answers.

A time is minutes since midnight, 0 to 1439.
"""

from __future__ import annotations

import itertools
import random
from collections.abc import Sequence
from dataclasses import dataclass
from typing import Literal, NamedTuple

from strata_python.contracts import ApiModel

DAY, HALF = 1440, 720
HOURS = ("twelve", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven")
PAST = {5: "five", 10: "ten", 15: "quarter", 20: "twenty", 25: "twenty-five", 30: "half"}
LONG = {
    15: "a quarter of an hour",
    30: "half an hour",
    45: "three quarters of an hour",
    60: "an hour",
    90: "an hour and a half",
    120: "two hours",
    180: "three hours",
}

# What the town can do, and when it could sensibly happen, from the first to the last minute.
JOBS: dict[str, tuple[int, int]] = {
    "The bakery opens": (300, 480),
    "The milk comes": (330, 450),
    "The owl goes to bed": (330, 420),
    "Breakfast": (390, 570),
    "The post goes out": (450, 660),
    "School starts": (510, 570),
    "The market opens": (480, 660),
    "The library opens": (540, 720),
    "The band practises": (600, 1080),
    "The ducks are fed": (420, 1080),
    "Lunch": (690, 840),
    "The train goes": (360, 1320),
    "The ferry sails": (420, 1200),
    "School ends": (870, 960),
    "Football": (900, 1080),
    "Tea": (930, 1080),
    "The show starts": (1020, 1230),
    "Bath time": (1050, 1170),
    "The street lamps come on": (1050, 1290),
    "Bedtime": (1080, 1260),
    "The owl gets up": (1200, 1380),
}

AskKind = Literal["at", "after", "before"]
SlipKind = Literal[
    "other half of the day",
    "follows a wrong one",
    "did not count on",
    "went the wrong way",
    "hands swapped",
    "wrong hour",
    "past and to",
]


class Bell(ApiModel):
    job: str
    says: str  # the clue for it, as it is said
    answer: int
    ask: AskKind  # "at", "after" or "before"
    ticket: str = ""  # a digital time, shown and not said
    to: int | None = None  # which other bell this one is worked out from, as a place in `bells`
    gap: int = 0


class Day(ApiModel):
    id: str
    name: str
    bells: list[Bell]  # in the order their clues are given, which is not always the order to work them out in
    step: int  # minutes the long hand moves at a time
    halves: bool  # whether the learner chooses morning or evening; if not, a bell goes to the right half by itself
    start: int  # where the hands are to begin with
    steps: int  # the longest run of clues that hang from each other


@dataclass(frozen=True)
class Recipe:
    name: str
    bells: int
    step: int
    minutes: tuple[int, ...]  # the minutes past the hour a bell may have
    halves: bool = False
    linked: int = 0  # how many bells are given from another one
    ways: tuple[Literal["after", "before"], ...] = ("after",)
    gaps: tuple[int, ...] = ()
    ticket: bool = False
    cross: bool = False  # every sum goes past an o'clock
    mixed: bool = False  # clues come in any order


FIVES = tuple(range(0, 60, 5))
# Each chapter brings in one new thing. `web/src/games/turn-the-day/chapters.json` has their words, by the same ids.
CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "time": (
        Recipe("O'clock", 2, 60, (0,)),
        Recipe("Half past", 2, 30, (0, 30, 30)),
        Recipe("Quarters", 3, 15, (15, 45, 30)),
    ),
    "halves": (Recipe("Morning and evening", 3, 30, (0, 30), halves=True),),
    "later": (
        Recipe("And an hour later", 2, 30, (0, 30), linked=1, gaps=(60, 120)),
        Recipe("One thing after another", 3, 30, (0, 30), linked=2, gaps=(30, 60, 90, 120)),
    ),
    "fives": (Recipe("Five minutes", 3, 5, FIVES, halves=True),),
    "ready": (
        Recipe("Get ready first", 3, 15, (0, 15, 30, 45), linked=2, ways=("before",), gaps=(15, 30, 45, 60, 90)),
        Recipe(
            "Tickets",
            3,
            5,
            FIVES,
            halves=True,
            linked=1,
            ways=("after", "before"),
            gaps=(10, 15, 20, 30),
            ticket=True,
        ),
    ),
    "busy": (
        Recipe(
            "Past the hour", 3, 5, FIVES, linked=2, ways=("after", "before"), gaps=(15, 20, 25, 30, 35, 40), cross=True
        ),
        Recipe(
            "Muddled up", 4, 5, FIVES, linked=3, ways=("after", "before"), gaps=(15, 20, 30, 45, 60, 75, 90), mixed=True
        ),
        Recipe(
            "A busy day",
            5,
            5,
            FIVES,
            halves=True,
            linked=3,
            ways=("after", "before"),
            gaps=(20, 25, 35, 40, 50, 70, 80, 90),
            ticket=True,
            mixed=True,
        ),
    ),
}
LADDER: tuple[Recipe, ...] = tuple(itertools.chain.from_iterable(CHAPTERS.values()))


def spoken(time: int) -> str:
    """A time as a person says it."""
    hour, minute = divmod(time % HALF, 60)
    if minute == 0:
        return f"{HOURS[hour]} o'clock"
    if minute <= 30:
        return f"{PAST[minute]} past {HOURS[hour]}"
    return f"{PAST[60 - minute]} to {HOURS[(hour + 1) % 12]}"


def part(time: int) -> str:
    if 720 <= time < 780:
        return "in the middle of the day"
    return (
        "at night"
        if time < 300 or time >= 1260
        else "in the morning"
        if time < 720
        else "in the afternoon"
        if time < 1050
        else "in the evening"
    )


def digits(time: int) -> str:
    return f"{(time // 60) % 12 or 12}:{time % 60:02} {'am' if time < HALF else 'pm'}"


def long(minutes: int) -> str:
    if minutes in LONG:
        return LONG[minutes]
    hours, rest = divmod(minutes, 60)
    count = {10: "ten", 20: "twenty", 25: "twenty-five", 35: "thirty-five", 40: "forty", 50: "fifty"}
    if rest == 15:
        return "an hour and a quarter"
    return f"an hour and {count[rest]} minutes" if hours else f"{count[rest]} minutes"


def late(day: Day, bell: Bell, rung: int) -> int:
    """How many minutes late a bell is: 0 is exactly right, below 0 is early. When the learner does not choose morning or
    evening it is measured round the clock face, the shorter way."""
    if day.halves:
        return rung - bell.answer
    round_face = (rung - bell.answer) % HALF
    return round_face - HALF if round_face > HALF // 2 else round_face


def judge(day: Day, plan: tuple[int, ...]) -> list[int]:
    """How late each bell is. The day works when they are all 0."""
    return [late(day, bell, rung) for bell, rung in zip(day.bells, plan, strict=True)]


def _swapped(time: int) -> int | None:
    """What the clock shows if the long hand is put on the hour and the short hand on the minutes."""
    hour, minute = divmod(time % HALF, 60)
    return (minute // 5 % 12) * 60 + hour * 5 if minute != hour * 5 else None


def slip(day: Day, which: int, plan: tuple[int, ...]) -> SlipKind | None:
    """A mix-up one bell's time gives away, so help can speak to it. The likeliest is looked for first."""
    bell, rung = day.bells[which], plan[which]
    if late(day, bell, rung) == 0:
        return None

    def same(time: int | None) -> bool:
        return time is not None and time % HALF == rung % HALF

    if day.halves and same(bell.answer):
        return "other half of the day"
    if bell.to is not None:
        base = plan[bell.to]
        if late(day, day.bells[bell.to], base) != 0 and same(base + (bell.gap if bell.ask == "after" else -bell.gap)):
            return "follows a wrong one"
        if same(day.bells[bell.to].answer):
            return "did not count on"
        if same(day.bells[bell.to].answer + (-bell.gap if bell.ask == "after" else bell.gap)):
            return "went the wrong way"
    if same(_swapped(bell.answer)):
        return "hands swapped"
    past = bell.answer % 60
    if past and same(bell.answer + (60 if past <= 30 else -60)):
        return "wrong hour"
    if past not in (0, 30) and same(bell.answer + (60 - 2 * past if past > 30 else -2 * past)):
        return "past and to"
    return None


NOUNS = ("Breakfast", "Lunch", "Football", "Tea", "Bath time", "Bedtime")


def _says(job: str) -> str:
    return f"{job} is" if job in NOUNS else job


def _clue(day_halves: bool, ticket: bool, job: str, answer: int) -> tuple[str, str]:
    if ticket:
        return f"{_says(job)} at the time on the ticket.", digits(answer)
    return f"{_says(job)} at {spoken(answer)}" + (f" {part(answer)}." if day_halves else "."), ""


class Planned(NamedTuple):
    job: str
    time: int
    to: int | None = None  # which one planned before it this is worked out from
    gap: int = 0  # how long after that, or below 0 before it


def tell(id: str, name: str, recipe: Recipe, made: Sequence[Planned], order: Sequence[int]) -> Day:
    """The day as it is said to the learner: a clue for each bell, given in this order."""
    place = {old: new for new, old in enumerate(order)}
    bells: list[Bell] = []
    for old in order:
        job, time, to, gap = made[old]
        if to is None:
            says, ticket = _clue(recipe.halves, recipe.ticket and old == 0, job, time)
            bells.append(Bell(job=job, says=says, answer=time, ask="at", ticket=ticket))
        else:
            other = made[to].job
            other = other[0].lower() + other[1:]
            ask: AskKind = "after" if gap > 0 else "before"
            says = f"{_says(job)} {long(abs(gap))} {ask} {other}."
            bells.append(Bell(job=job, says=says, answer=time, ask=ask, to=place[to], gap=abs(gap)))

    def depth(bell: Bell) -> int:
        return 1 if bell.to is None else 1 + depth(bells[bell.to])

    return Day(
        id=id,
        name=name,
        bells=bells,
        step=recipe.step,
        halves=recipe.halves,
        start=HALF if recipe.halves else 0,
        steps=max(depth(b) for b in bells),
    )


def _draft(level: int, seed: int, recipe: Recipe, rng: random.Random) -> Day | None:
    made: list[Planned] = []
    for number in range(recipe.bells):
        free = recipe.bells - number > recipe.linked
        left = [job for job in JOBS if job not in {m.job for m in made}]
        if free:
            job = rng.choice(left)
            first, last = JOBS[job]
            times = [t for hour in range(24) for m in recipe.minutes if first <= (t := hour * 60 + m) <= last]
            if not times:
                return None
            made.append(Planned(job, rng.choice(times)))
        else:
            to = rng.randrange(max(0, len(made) - 2), len(made))
            gap = rng.choice(recipe.gaps) * (1 if rng.choice(recipe.ways) == "after" else -1)
            time = made[to].time + gap
            fair = [job for job in left if JOBS[job][0] <= time <= JOBS[job][1]]
            if not fair:
                return None
            made.append(Planned(rng.choice(fair), time, to, gap))
    order = list(range(len(made)))
    if recipe.mixed:
        rng.shuffle(order)
    return tell(f"made-{level}-{seed}", recipe.name, recipe, made, order)


def fits(recipe: Recipe, day: Day) -> bool:
    times = [bell.answer for bell in day.bells]
    if len(set(times)) != len(times) or min(abs(a - b) for a, b in itertools.combinations(times, 2)) < max(
        10, recipe.step
    ):
        return False
    if any(bell.answer % HALF == day.start % HALF for bell in day.bells):
        return False
    if recipe.linked > 1 and day.steps < min(3, recipe.linked + 1):
        return False
    if recipe.halves and recipe.linked == 0 and len({time < HALF for time in times}) == 1:
        return False
    if recipe.mixed and all(bell.to is None or bell.to < i for i, bell in enumerate(day.bells)):
        return False
    for bell in day.bells:
        if bell.to is not None:
            base = day.bells[bell.to].answer
            if (base < HALF) != (bell.answer < HALF) and recipe.halves:
                return False
            if recipe.cross and base // 60 == bell.answer // 60:
                return False
    return True


def opening(id: str, name: str) -> Day:
    """The very first day: one 7am Bakery bell, starting in the dark pre-dawn sky at 5am."""
    says = "The bakery opens at seven o'clock in the morning."
    bell = Bell(job="The bakery opens", says=says, answer=420, ask="at")
    return Day(id=id, name=name, bells=[bell], step=60, halves=True, start=300, steps=1)


def make(level: int, seed: int) -> Day:
    """The day for a level (from 1) and a seed; the same two always give the same one."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"Turn the Day has levels 1 to {len(LADDER)}, not {level}.")
    recipe, rng = LADDER[level - 1], random.Random(f"day:{level}:{seed}")  # noqa: S311 - deterministic puzzle RNG
    if level == 1 and seed % 5 == 0:  # the first of a run
        return opening(f"made-{level}-{seed}", recipe.name)
    while True:
        day = _draft(level, seed, recipe, rng)
        if day and fits(recipe, day):
            return day
