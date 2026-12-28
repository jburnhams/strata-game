"""Potion Shop's order maker and rules: a level and a seed in, one order out, and what is wrong with a jug that is served.

A customer asks for one or two things, each to an amount read off the jug's marks. How much a tap pours is never said, and
from the chapter of big numbers it is half a space between marks, so counting taps does not replace reading the scale.

`web/src/games/potion-shop/rules.ts` judges by the same rules. `web/src/mocks/potion-shop-runs.json`, written by
`tests/utils/potion_shop_runs.py`, holds the two to the same answers.
"""

import itertools
import random
import re
from collections.abc import Mapping
from dataclasses import dataclass
from fractions import Fraction
from typing import Literal

from strata_python.contracts import ApiModel

Thing = Literal["giggles", "moonlight", "wobble", "thunder", "rainbow", "cloud", "feathers", "echo"]
Customer = Literal["bear", "goat", "frog", "owl", "penguin", "hedgehog", "cow", "fox"]
Shape = Literal["flat", "tall", "wide", "small"]  # all straight-sided, so half way up is half full

THINGS: tuple[Thing, ...] = ("giggles", "moonlight", "wobble", "thunder", "rainbow", "cloud", "feathers", "echo")
CUSTOMERS: tuple[Customer, ...] = ("bear", "goat", "frog", "owl", "penguin", "hedgehog", "cow", "fox")
SHAPES: tuple[Shape, ...] = ("tall", "wide", "small")
FLAT: tuple[Shape, ...] = ("flat",)  # shallow front to back, so its top is nearly a line: the easiest to read
WORDS = {Fraction(1, 4): "a quarter", Fraction(1, 2): "half", Fraction(3, 4): "three quarters", Fraction(1): "all"}

# Amounts whose half or quarter is a known fact or one step from it, so the sum never hides the measuring.
WHOLES: dict[Fraction, tuple[int, ...]] = {
    Fraction(1, 2): (2, 4, 6, 8, 10, 20, 40, 60, 80, 100, 200, 400, 600, 800, 1000),
    Fraction(1, 4): (4, 8, 40, 80, 100, 200, 400, 800, 1000),
}


class Scale(ApiModel):
    top: int  # the highest mark
    mark: int  # the worth of the space between two marks
    number: int  # numbers are printed at every multiple of this; 0 for none at all
    step: int  # what one tap adds. Never said, so counting taps does not replace reading the scale
    unit: str  # "", "scoops", "ml" or "°C"


class Part(ApiModel):
    thing: Thing
    amount: int  # in the scale's unit; for a jug with no numbers, eighths of a jug
    asked: str  # how the order puts it


class Order(ApiModel):
    id: str
    name: str
    customer: Customer
    shape: Shape
    jug: Scale
    start: int  # already in the jug, of the first thing
    guide: bool  # a helper line follows the top of the potion, out to the marks
    ladle: int  # what the ladle takes off. Not always what a tap pours, and then it takes both to get there
    parts: list[Part]
    stove: Scale | None  # a thermometer, when the order says how warm
    warmth: int | None


@dataclass(frozen=True)
class Recipe:
    name: str
    scales: tuple[Scale, ...]
    kind: str  # share, count (so many quarters, thirds or fifths), pour, two, three, of (a share of an amount)
    shares: tuple[Fraction, ...] = ()
    between: bool = False  # at least one stop is on a mark with no number
    stoves: tuple[Scale, ...] = ()
    start: bool = False  # half the time the jug already has some in, sometimes too much
    shapes: tuple[Shape, ...] = SHAPES
    guide: bool = False
    ladle: int = 0  # what the ladle takes, when that is not what a tap pours
    into: int = 0  # for count: how many equal parts the jug is in
    counts: tuple[int, ...] = ()  # for count: how many of them may be asked for
    wholes: tuple[int, int] = (80, 1000)  # the smallest and biggest amount a share is asked of


def _scale(top: int, mark: int, number: int, step: int, unit: str) -> Scale:
    return Scale(top=top, mark=mark, number=number, step=step, unit=unit)


def _part(thing: Thing, amount: int, asked: str) -> Part:
    return Part(thing=thing, amount=amount, asked=asked)


PLAIN = _scale(8, 8, 0, 1, "")  # no marks: poured in eighths of a jug
MARKED = _scale(8, 2, 0, 1, "")  # the same, with a line at each quarter and no numbers
THIRDS = _scale(6, 2, 0, 1, "")  # a line at each third, poured in sixths
FIFTHS = _scale(10, 2, 0, 1, "")  # a line at each fifth, poured in tenths
SCOOPS = _scale(10, 1, 1, 1, "scoops")
SCOOPS_TWOS = _scale(10, 1, 2, 1, "scoops")  # every other number
SCOOPS_FIVES = _scale(10, 1, 5, 1, "scoops")  # only 5 and 10
TWENTY = _scale(20, 1, 5, 1, "scoops")
# Two figures, long before anybody is asked for hundreds.
TEN_ML = _scale(100, 10, 10, 5, "ml")
TEN_GAPS = _scale(100, 10, 20, 5, "ml")
FIVE_ML = _scale(100, 5, 20, 5, "ml")
BIG_POURS = _scale(10, 1, 1, 3, "scoops")  # with a ladle of 1
ODD_POURS = _scale(10, 1, 1, 5, "scoops")  # with a ladle of 3
HUNDREDS = _scale(1000, 100, 100, 50, "ml")
GAPPED = (_scale(1000, 100, 200, 50, "ml"), _scale(500, 50, 100, 25, "ml"))
FINE = (_scale(200, 10, 50, 5, "ml"), _scale(400, 20, 100, 10, "ml"))
TENS = _scale(100, 10, 10, 5, "°C")
TWOS = _scale(50, 2, 10, 1, "°C")
FIVES = _scale(100, 5, 10, 5, "°C")
HALF, QUARTER, MOST = Fraction(1, 2), Fraction(1, 4), Fraction(3, 4)

CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "halves": (Recipe("Half or full", (MARKED,), "share", (HALF, Fraction(1)), shapes=FLAT, guide=True),),
    "quarters": (Recipe("Quarters", (MARKED,), "count", into=4, counts=(1, 2, 3, 4), shapes=FLAT, guide=True),),
    "thirds": (Recipe("Thirds", (THIRDS,), "count", into=3, counts=(1, 2, 3), shapes=FLAT, guide=True),),
    "fifths": (Recipe("Fifths", (FIFTHS,), "count", into=5, counts=(1, 2, 3, 4, 5), shapes=FLAT, guide=True),),
    "already": (
        Recipe("Some in already", (MARKED,), "share", (QUARTER, HALF, MOST), start=True, shapes=FLAT, guide=True),
    ),
    "unaided": (Recipe("No helper line", (MARKED,), "share", (QUARTER, HALF, MOST), start=True, shapes=FLAT),),
    "wider": (Recipe("Round jugs", (MARKED,), "share", (QUARTER, HALF, MOST), start=True),),
    "eye": (Recipe("No marks", (PLAIN,), "share", (QUARTER, HALF, MOST), start=True),),
    # One figure: everything there is to do with a jug, before the numbers get any bigger.
    "scoops": (Recipe("Scoops", (SCOOPS,), "pour"),),
    "topping_up": (Recipe("Topping up", (SCOOPS,), "pour", start=True),),
    "every_other": (Recipe("Every other number", (SCOOPS_TWOS,), "pour", between=True, start=True),),
    "five_and_ten": (Recipe("Five and ten", (SCOOPS_FIVES,), "pour", between=True, start=True),),
    "two": (Recipe("Two in a jug", (SCOOPS,), "two"),),
    "two_gaps": (Recipe("Two, with gaps", (SCOOPS_TWOS,), "two"),),
    "three": (Recipe("Three in a jug", (SCOOPS,), "three"),),
    "splashes": (Recipe("Big splashes", (BIG_POURS,), "pour", ladle=1),),
    "odd_ladle": (Recipe("The odd ladle", (ODD_POURS,), "pour", ladle=3),),
    "half_few": (Recipe("Half of a few", (SCOOPS,), "of", (HALF,), wholes=(2, 10)),),
    "quarter_few": (Recipe("A quarter of a few", (SCOOPS,), "of", (QUARTER,), wholes=(4, 8)),),
    # Two figures.
    "twenty": (Recipe("Up to twenty", (TWENTY,), "pour", start=True),),
    "tens": (Recipe("Count in tens", (TEN_ML,), "pour", start=True),),
    "tens_gaps": (Recipe("Missing tens", (TEN_GAPS,), "pour", between=True, start=True),),
    "fives": (Recipe("Count in fives", (FIVE_ML,), "pour", between=True, start=True),),
    "two_tens": (Recipe("Two big amounts", (TEN_ML,), "two"),),
    "warm": (Recipe("Warm it up", (TEN_ML,), "pour", stoves=(TENS,)),),
    "degrees": (Recipe("Just warm enough", (TEN_GAPS,), "pour", between=True, stoves=(FIVES, TWOS), start=True),),
    "half_tens": (Recipe("Half of that", (TEN_ML, TEN_GAPS, FIVE_ML), "of", (HALF,), wholes=(20, 100)),),
    "quarter_tens": (Recipe("A quarter of that", (TEN_ML, FIVE_ML), "of", (QUARTER,), wholes=(40, 100)),),
    # Hundreds, last of all.
    "millilitres": (Recipe("Millilitres", (HUNDREDS,), "pour", start=True),),
    "missing": (Recipe("The missing numbers", GAPPED, "pour", between=True, start=True),),
    "tiny": (Recipe("Tiny marks", FINE, "pour", between=True, start=True),),
    "half_of": (Recipe("Half of hundreds", (HUNDREDS, *GAPPED, *FINE), "of", (HALF,), start=True),),
    "quarter_of": (Recipe("A quarter of hundreds", (HUNDREDS, *GAPPED, *FINE), "of", (QUARTER,), start=True),),
    "special": (
        Recipe("House special", (*GAPPED, FINE[1]), "two", (HALF, QUARTER), between=True, stoves=(TWOS, FIVES)),
    ),
}
"""The levels by chapter. The words of each are in `web/src/games/potion-shop/chapters.json`."""

LADDER: tuple[Recipe, ...] = tuple(itertools.chain.from_iterable(CHAPTERS.values()))


def stops(order: Order) -> list[int]:
    """Where the potion's top is after each part, poured in the order asked."""
    out: list[int] = []
    total = 0
    for part in order.parts:
        total += part.amount
        out.append(total)
    return out


def _marks(scale: Scale, low: int = 1) -> list[int]:
    return list(range(low * scale.mark, scale.top + 1, scale.mark))


def _numbered(scale: Scale, value: int) -> bool:
    return bool(scale.number) and value % scale.number == 0


def said(amount: int, unit: str) -> str:
    if unit == "scoops":
        return "1 scoop" if amount == 1 else f"{amount} scoops"
    return f"{amount} {unit}"


def _share_of(
    share: Fraction, scale: Scale, rng: random.Random, most: int, between: tuple[int, int]
) -> tuple[int, str] | None:
    """An amount asked for as a share of a round one: half of 400 ml."""
    wholes = [
        w
        for w in WHOLES[share]
        if between[0] <= w <= between[1] and (w * share) % scale.mark == 0 and w * share <= most
    ]
    if not wholes:
        return None
    whole = rng.choice(wholes)
    return int(whole * share), f"{WORDS[share]} of {said(whole, scale.unit)}"


_PARTS = {3: "third", 4: "quarter", 5: "fifth"}
_COUNTS = ("a", "two", "three", "four", "five")


def of_a_jug(count: int, into: int) -> str:
    """So many equal parts of a jug, as an order says it: two quarters is not put as a half."""
    return f"{_COUNTS[count - 1]} {_PARTS[into]}{'s' if count > 1 else ''} of a jug"


def _draft(recipe: Recipe, rng: random.Random) -> tuple[Scale, list[Part]] | None:
    scale = rng.choice(recipe.scales)
    first, second = rng.sample(THINGS, 2)
    if recipe.kind == "share":
        share = rng.choice(recipe.shares)
        asked = {Fraction(1, 2): "half a jug", Fraction(1): "a full jug"}.get(share, f"{WORDS[share]} of a jug")
        return scale, [_part(first, int(share * 8), asked)]
    if recipe.kind == "count":
        count = rng.choice(recipe.counts)
        return scale, [_part(first, count * scale.top // recipe.into, of_a_jug(count, recipe.into))]
    if recipe.kind == "pour":
        amounts = [a for a in _marks(scale, 2) if a < scale.top]
        if recipe.ladle:  # not one a jar pours by itself, or all the way up
            amounts = [a for a in _marks(scale) if a % scale.step and a < scale.top]
        amount = rng.choice(amounts)
        return scale, [_part(first, amount, said(amount, scale.unit))]
    if recipe.kind == "of":
        found = _share_of(rng.choice(recipe.shares), scale, rng, scale.top, recipe.wholes)
        return (scale, [_part(first, *found)]) if found else None
    if recipe.kind == "three":
        amounts = sorted(rng.sample(_marks(scale)[:-1], 3))
        if sum(amounts) > scale.top:
            return None
        things = rng.sample(THINGS, 3)
        return scale, [_part(t, n, said(n, scale.unit)) for t, n in zip(things, amounts, strict=True)]
    a = rng.choice(_marks(scale)[:-1])
    b = rng.choice(_marks(scale))
    asked = said(a, scale.unit)
    if recipe.shares:
        found = _share_of(rng.choice(recipe.shares), scale, rng, scale.top - scale.mark, recipe.wholes)
        if not found:
            return None
        a, asked = found
    # b more than a, so stopping at b's own number is a real slip and leaves a different potion
    if not a < b or a + b > scale.top:
        return None
    return scale, [_part(first, a, asked), _part(second, b, said(b, scale.unit))]


def make(level: int, seed: int) -> Order:
    """The order for a level (from 1) and a seed; the same two always give the same order."""
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"Potion Shop has levels 1 to {len(LADDER)}, not {level}.")
    recipe, rng = LADDER[level - 1], random.Random(f"potion:{level}:{seed}")  # noqa: S311
    while True:
        draft = _draft(recipe, rng)
        if draft is None:
            continue
        scale, parts = draft
        ends = [sum(p.amount for p in parts[: i + 1]) for i in range(len(parts))]
        if recipe.between and all(_numbered(scale, end) for end in ends):
            continue
        stove = rng.choice(recipe.stoves) if recipe.stoves else None
        warmth = None
        if stove:
            choices = [w for w in _marks(stove, 2) if 20 <= w <= 90]  # the shop is at 10 degrees, and nothing boils
            if recipe.between:
                choices = [w for w in choices if not _numbered(stove, w)]
            warmth = rng.choice(choices)
        start = 0
        if recipe.start and rng.random() < 0.5:
            unit = scale.mark if scale.number else 1
            start = rng.choice([v for v in range(unit, scale.top + 1, unit) if v != ends[-1]])
        return Order(
            id=f"made-{level}-{seed}",
            name=recipe.name,
            customer=rng.choice(CUSTOMERS),
            shape=rng.choice(recipe.shapes),
            jug=scale,
            start=start,
            guide=recipe.guide,
            ladle=recipe.ladle or scale.step,
            parts=parts,
            stove=stove,
            warmth=warmth,
        )


SHOP_WARMTH = 10  # what the thermometer says before the stove is lit


def judge(order: Order, poured: Mapping[Thing, int], warmth: int = SHOP_WARMTH) -> dict[str, str]:
    """What is wrong with what was served: nothing at all when it is right. `poured` is how much of each thing is in."""
    wrong: dict[str, str] = {}
    for part in order.parts:
        have = poured.get(part.thing, 0)
        if have != part.amount:
            wrong[part.thing] = "too little" if have < part.amount else "too much"
    for thing, have in poured.items():
        if have and thing not in {p.thing for p in order.parts}:
            wrong[thing] = "not asked for"
    if order.warmth is not None and warmth != order.warmth:
        wrong["warmth"] = "too cold" if warmth < order.warmth else "too hot"
    return wrong


def slip(order: Order, poured: Mapping[Thing, int]) -> str | None:
    """A mix-up the amounts give away, so help can speak to it. None when it could be anything."""
    have = [poured.get(part.thing, 0) for part in order.parts]
    if len(have) == 2 and have[0] == order.parts[0].amount and sum(have) == order.parts[1].amount:
        return "poured up to it"  # stopped at the second number, forgetting what was in already
    part, jug = order.parts[0], order.jug
    if len(have) == 1:
        whole = re.search(r" of (\d+)", part.asked)  # and not "a quarter of a jug"
        if whole and have[0] == int(whole[1]):
            return "poured the whole"
        if jug.number > jug.mark and not _numbered(jug, part.amount):
            below = part.amount // jug.number * jug.number
            for worth in (1, 10, 100):  # took each little mark for 1, 10 or 100
                spaces = (part.amount - below) / worth
                if worth != jug.mark and spaces == int(spaces) and have[0] == below + spaces * jug.mark:
                    return "miscounted the marks"
    return None
