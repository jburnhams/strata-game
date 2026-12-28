import json

import potion_shop_levels
import potion_shop_runs
import pytest

from strata_game import potion_shop
from strata_game.potion_shop import LADDER, SHOP_WARMTH, WHOLES, Order, Part, Scale, Thing, judge, make, slip, stops

SEEDS = range(200)


def order(jug: Scale, *parts: tuple[Thing, int, str], warmth: int | None = None) -> Order:
    return Order(
        id="a",
        name="A",
        customer="bear",
        shape="tall",
        jug=jug,
        start=0,
        guide=False,
        ladle=jug.step,
        parts=[Part(thing=thing, amount=amount, asked=asked) for thing, amount, asked in parts],
        stove=potion_shop.TENS if warmth else None,
        warmth=warmth,
    )


@pytest.mark.parametrize("level", range(1, len(LADDER) + 1))
def test_every_order_can_be_poured_and_fits_its_recipe(level: int):
    recipe = LADDER[level - 1]
    started = 0
    for seed in SEEDS:
        made = make(level, seed)
        jug, ends = made.jug, stops(made)
        started += made.start > 0
        assert jug in recipe.scales
        assert made.shape in recipe.shapes
        assert made.guide == recipe.guide
        assert ends[-1] <= jug.top
        assert all(part.amount > 0 for part in made.parts)
        assert made.ladle == (recipe.ladle or jug.step)
        if recipe.ladle:  # it takes the ladle as well as the jar
            assert all(part.amount % jug.step and part.amount < jug.top for part in made.parts)
        else:
            assert all(part.amount % jug.step == 0 for part in made.parts)
        assert made.start != ends[-1]  # there is always something to do
        assert made.start % jug.step == 0
        assert len({part.thing for part in made.parts}) == len(made.parts) == {"two": 2, "three": 3}.get(recipe.kind, 1)
        if jug.number:
            assert all(end % jug.mark == 0 for end in ends)  # every stop is on a mark
        if recipe.between:
            assert any(end % jug.number for end in ends)
        if recipe.kind == "two":
            assert made.parts[0].amount < made.parts[1].amount  # so stopping at the second number is a mistake to see
        assert (made.warmth is None) == (made.stove is None) == (not recipe.stoves)
        if made.stove and made.warmth:
            assert SHOP_WARMTH < made.warmth <= made.stove.top
            assert made.warmth % made.stove.mark == 0
            if recipe.between:
                assert made.warmth % made.stove.number
    assert (started > 0) == recipe.start


def level_of(chapter: str) -> int:
    return LADDER.index(potion_shop.CHAPTERS[chapter][0]) + 1


def test_shares_are_of_an_amount_somebody_can_halve():
    for seed in SEEDS:
        [part] = make(level_of("half_of"), seed).parts
        share, whole = part.asked.split(" of ")
        number = int(whole.split()[0])
        times = {"half": 2, "a quarter": 4}[share]
        assert part.amount * times == number
        assert number in {n for wholes in WHOLES.values() for n in wholes}


def test_a_jug_that_no_easy_share_fits_is_drawn_again(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setitem(WHOLES, potion_shop.QUARTER, ())
    assert {make(level_of("special"), seed).parts[0].asked.split(" of ")[0] for seed in range(20)} == {"half"}


def test_orders_are_fresh_and_can_be_made_again():
    assert make(5, 7) == make(5, 7)
    assert len({make(5, seed).model_dump_json(exclude={"id"}) for seed in range(30)}) > 25


@pytest.mark.parametrize("level", [0, len(LADDER) + 1])
def test_levels_that_are_not_there(level: int):
    with pytest.raises(ValueError, match="levels 1 to 34"):
        make(level, 1)


def test_what_is_wrong_with_a_jug():
    asked = order(potion_shop.SCOOPS, ("echo", 2, "2 scoops"), ("cloud", 5, "5 scoops"), warmth=40)
    assert judge(asked, {"echo": 2, "cloud": 5}, 40) == {}
    assert judge(asked, {"echo": 1, "cloud": 6}, 30) == {
        "echo": "too little",
        "cloud": "too much",
        "warmth": "too cold",
    }
    assert judge(asked, {"cloud": 5, "wobble": 1, "thunder": 0}, 50) == {
        "echo": "too little",
        "wobble": "not asked for",
        "warmth": "too hot",
    }
    cold = order(potion_shop.SCOOPS, ("echo", 2, "2 scoops"))
    assert judge(cold, {"echo": 2}, 90) == {}  # nobody said how warm


def test_mix_ups_the_amounts_give_away():
    two = order(potion_shop.SCOOPS, ("echo", 2, "2 scoops"), ("cloud", 5, "5 scoops"))
    assert slip(two, {"echo": 2, "cloud": 3}) == "poured up to it"
    assert slip(two, {"echo": 1, "cloud": 4}) is None
    half = order(potion_shop.HUNDREDS, ("echo", 200, "half of 400 ml"))
    assert slip(half, {"echo": 400}) == "poured the whole"
    fine = order(potion_shop.FINE[0], ("echo", 80, "80 ml"))  # marks every 10, numbers every 50
    assert slip(fine, {"echo": 50 + 30 * 10}) == "miscounted the marks"  # took each mark for 1
    assert slip(fine, {"echo": 60}) is None
    assert slip(fine, {"echo": 80}) is None
    assert slip(order(potion_shop.FINE[0], ("echo", 100, "100 ml")), {"echo": 90}) is None  # on a number: none to count


def test_the_game_in_the_browser_is_held_to_the_same_orders_and_answers():
    assert potion_shop_runs.FILE.read_text(encoding="utf-8") == potion_shop_runs.text(), (
        "Run `uv run python tests/utils/potion_shop_runs.py`."
    )


def test_the_orders_made_by_hand_are_up_to_date():
    assert potion_shop_levels.LEVELS.read_text(encoding="utf-8") == potion_shop_levels.text(), (
        "Run `uv run python tests/utils/potion_shop_levels.py`."
    )


def test_each_chapter_has_its_words_four_orders_and_a_bonus():
    chapters = json.loads((potion_shop_levels.LEVELS.parent / "chapters.json").read_text(encoding="utf-8"))
    assert [chapter["id"] for chapter in chapters] == list(potion_shop.CHAPTERS)
    for chapter in chapters:
        own = [level for level in potion_shop_levels.BY_HAND if level.chapter == chapter["id"]]
        assert [level.bonus for level in own] == [False] * 4 + [True]
        assert chapter["show"] in {f"{level.chapter}-{level.key}" for level in own}


@pytest.mark.parametrize("level", potion_shop_levels.BY_HAND, ids=lambda level: f"{level.chapter}-{level.key}")
def test_every_order_made_by_hand_can_be_poured_as_fairly_as_the_random_ones(level: potion_shop_levels.Level):
    made = potion_shop_levels.order(level)
    kinds = potion_shop.CHAPTERS[level.chapter]
    assert made.jug in [scale for kind in kinds for scale in kind.scales]
    mark = made.jug.mark if made.jug.number else 1
    assert all(0 < stop <= made.jug.top and stop % mark == 0 for stop in stops(made))
    assert made.start != stops(made)[-1]
    assert made.start <= made.jug.top
    assert len({part.thing for part in made.parts}) == len(made.parts)
    amounts = [part.amount for part in made.parts]
    assert amounts == sorted(set(amounts))  # so that stopping at the second number is a different potion
    if made.stove:
        assert made.stove in [stove for kind in kinds for stove in kind.stoves]
        assert made.warmth is not None
        assert made.warmth % made.stove.mark == 0
        assert 20 <= made.warmth <= 90
    warmth = made.warmth or SHOP_WARMTH
    assert judge(made, {part.thing: part.amount for part in made.parts}, warmth) == {}


@pytest.mark.parametrize(
    ("chapter", "cut", "noun"), [("quarters", 4, "quarter"), ("thirds", 3, "third"), ("fifths", 5, "fifth")]
)
def test_a_jug_is_asked_for_in_every_count_of_its_parts(chapter: str, cut: int, noun: str):
    made = [make(level_of(chapter), seed) for seed in SEEDS]
    asked = {one.parts[0].asked: one.parts[0].amount * cut / one.jug.top for one in made}
    counts = ("a", "two", "three", "four", "five")[:cut]
    assert asked == {f"{count} {noun}{'s' if n else ''} of a jug": n + 1 for n, count in enumerate(counts)}
