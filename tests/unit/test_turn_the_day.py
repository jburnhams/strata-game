from __future__ import annotations

import json
from pathlib import Path

import pytest
import turn_the_day_levels
import turn_the_day_runs

from strata_game.ladders import ladder_of
from strata_game.turn_the_day import (
    CHAPTERS,
    DAY,
    HALF,
    JOBS,
    LADDER,
    Bell,
    Day,
    digits,
    fits,
    judge,
    late,
    long,
    make,
    part,
    slip,
    spoken,
)

FIXTURES = Path(__file__).parents[2] / "web" / "src" / "mocks" / "turn-the-day-runs.json"


def test_make_is_deterministic_and_valid_across_all_levels() -> None:
    ladder = ladder_of("turn-the-day")
    assert ladder.levels == tuple(r.name for r in LADDER)
    opening = make(1, 5)
    assert opening.start == 300
    assert opening.halves is True
    assert [(b.job, b.answer) for b in opening.bells] == [("The bakery opens", 420)]
    for level in range(1, len(LADDER) + 1):
        d1 = make(level, 1)
        d2 = make(level, 1)
        assert d1 == d2
        right = tuple(b.answer for b in d1.bells)
        assert judge(d1, right) == [0] * len(right)
        assert [slip(d1, i, right) for i in range(len(right))] == [None] * len(right)
        assert ladder.make(level, 1) == d1
    with pytest.raises(ValueError, match="levels 1 to 12"):
        make(0, 1)
    with pytest.raises(ValueError, match="levels 1 to 12"):
        make(13, 1)


def test_spoken_part_digits_and_long_helpers() -> None:
    assert spoken(480) == "eight o'clock"
    assert spoken(495) == "quarter past eight"
    assert spoken(510) == "half past eight"
    assert spoken(525) == "quarter to nine"
    assert part(120) == "at night"
    assert part(480) == "in the morning"
    assert part(750) == "in the middle of the day"
    assert part(900) == "in the afternoon"
    assert part(1140) == "in the evening"
    assert part(1300) == "at night"
    assert digits(0) == "12:00 am"
    assert digits(720) == "12:00 pm"
    assert digits(1165) == "7:25 pm"
    assert long(15) == "a quarter of an hour"
    assert long(25) == "twenty-five minutes"
    assert long(75) == "an hour and a quarter"
    assert long(80) == "an hour and twenty minutes"


def test_all_seven_slip_kinds_are_detected() -> None:
    # Other half of the day.
    d_halves = Day(
        id="h",
        name="t",
        bells=[Bell(job="Breakfast", says="Breakfast is at eight o'clock in the morning.", answer=480, ask="at")],
        step=30,
        halves=True,
        start=720,
        steps=1,
    )
    assert slip(d_halves, 0, (480 + HALF,)) == "other half of the day"
    assert late(d_halves, d_halves.bells[0], 480 + HALF) == HALF

    # Chained slips: follows a wrong one, did not count on, went the wrong way.
    d_chain = Day(
        id="c",
        name="t",
        bells=[
            Bell(job="Breakfast", says="a", answer=480, ask="at"),
            Bell(job="The market opens", says="b", answer=540, ask="after", to=0, gap=60),
        ],
        step=30,
        halves=False,
        start=0,
        steps=2,
    )
    assert slip(d_chain, 1, (540, 600)) == "follows a wrong one"
    assert slip(d_chain, 1, (480, 480)) == "did not count on"
    assert slip(d_chain, 1, (480, 420)) == "went the wrong way"

    # Hands swapped, wrong hour, past and to, and unrecognised slip.
    d_face = Day(
        id="f",
        name="t",
        bells=[Bell(job="Tea", says="a", answer=9 * 60 + 15, ask="at")],
        step=5,
        halves=False,
        start=0,
        steps=1,
    )
    assert slip(d_face, 0, (3 * 60 + 45,)) == "hands swapped"
    assert slip(d_face, 0, (10 * 60 + 15,)) == "wrong hour"
    assert slip(d_face, 0, (9 * 60 + 45,)) is None
    assert slip(d_face, 0, (8 * 60 + 45,)) == "past and to"
    assert slip(d_face, 0, (11 * 60 + 5,)) is None

    # Wrong hour backwards (past > 30) and non-linked past/to backwards ("quarter to ten" -> "quarter past nine").
    d_to = Day(
        id="to",
        name="t",
        bells=[Bell(job="Tea", says="a", answer=9 * 60 + 45, ask="at")],
        step=15,
        halves=False,
        start=0,
        steps=1,
    )
    assert slip(d_to, 0, (8 * 60 + 45,)) == "wrong hour"
    assert slip(d_to, 0, (9 * 60 + 15,)) == "past and to"
    # Round-face wrap-around early.
    assert late(d_to, d_to.bells[0], (9 * 60 + 45 - 60) % DAY) == -60
    assert late(d_to, d_to.bells[0], (9 * 60 + 45 + 60) % DAY) == 60
    # Negative modulo wrap check: 00:05 vs 11:55.
    d_wrap = Day(
        id="w",
        name="t",
        bells=[Bell(job="Tea", says="a", answer=5, ask="at")],
        step=5,
        halves=False,
        start=60,
        steps=1,
    )
    assert late(d_wrap, d_wrap.bells[0], 715) == -10


def test_parity_fixture_matches_turn_the_day_runs_generator() -> None:
    expected = turn_the_day_runs.text()
    assert FIXTURES.read_text(encoding="utf-8") == expected
    data = json.loads(expected)
    assert len(data["runs"]) == len(LADDER)
    slips_seen = {s for row in data["judged"] for s in row["slips"] if s is not None}
    assert slips_seen == {
        "other half of the day",
        "follows a wrong one",
        "did not count on",
        "went the wrong way",
        "hands swapped",
        "wrong hour",
        "past and to",
    }


def test_the_days_made_by_hand_are_up_to_date() -> None:
    assert turn_the_day_levels.LEVELS.read_text(encoding="utf-8") == turn_the_day_levels.text(), (
        "Run `uv run python tests/utils/turn_the_day_levels.py`."
    )


def test_each_chapter_has_its_words_four_days_and_a_bonus() -> None:
    chapters = json.loads((turn_the_day_levels.LEVELS.parent / "chapters.json").read_text(encoding="utf-8"))
    assert [chapter["id"] for chapter in chapters] == list(CHAPTERS)
    for chapter in chapters:
        own = [level for level in turn_the_day_levels.BY_HAND if level.chapter == chapter["id"]]
        assert [level.bonus for level in own] == [False] * 4 + [True]
        assert chapter["show"] in {f"{level.chapter}-{level.key}" for level in own}


MADE = [level for level in turn_the_day_levels.BY_HAND if level.bells]


@pytest.mark.parametrize("level", MADE, ids=lambda level: f"{level.chapter}-{level.key}")
def test_every_day_made_by_hand_is_as_fair_as_the_random_ones(level: turn_the_day_levels.Level) -> None:
    day, recipe = turn_the_day_levels.day(level), level.recipe
    assert fits(recipe, day)
    linked = [bell for bell in day.bells if bell.to is not None]
    assert (len(day.bells), len(linked)) == (recipe.bells, recipe.linked)
    assert len({bell.job for bell in day.bells}) == len(day.bells)
    assert sum(bool(bell.ticket) for bell in day.bells) == recipe.ticket
    for bell in day.bells:
        first, last = JOBS[bell.job]
        assert first <= bell.answer <= last
        assert bell.answer % recipe.step == 0
        if bell.to is None:
            assert bell.answer % 60 in recipe.minutes
        else:
            assert bell.gap in recipe.gaps
            assert bell.ask in recipe.ways
