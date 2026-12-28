"""Potion Shop's order maker and rules: a level and a seed in, one order out, and what is wrong with a jug that is served.

A customer asks for one or two things, each to an amount read off the jug's marks. How much a tap pours is never said, and
from the sixth level it is half a space between marks, so counting taps does not replace reading the scale.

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
Shape = Literal["tall", "wide", "small"]  # all straight-sided, so half way up is half full

THINGS: tuple[Thing, ...] = ("giggles", "moonlight", "wobble", "thunder", "rainbow", "cloud", "feathers", "echo")
CUSTOMERS: tuple[Customer, ...] = ("bear", "goat", "frog", "owl", "penguin", "hedgehog", "cow", "fox")
SHAPES: tuple[Shape, ...] = ("tall", "wide", "small")
WORDS = {Fraction(1, 4): "a quarter", Fraction(1, 2): "half", Fraction(3, 4): "three quarters", Fraction(1): "all"}

# Amounts whose half or quarter is a known fact or one step from it, so the sum never hides the measuring.
WHOLES: dict[Fraction, tuple[int, ...]] = {
    Fraction(1, 2): (20, 40, 60, 80, 100, 200, 400, 600, 800, 1000),
    Fraction(1, 4): (40, 80, 100, 200, 400, 800, 1000),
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
    guide: bool  # a coloured line shows where to stop
    parts: list[Part]
    stove: Scale | None  # a thermometer, when the order says how warm
    warmth: int | None


@dataclass(frozen=True)
class Recipe:
    name: str
    scales: tuple[Scale, ...]
    kind: str  # line, share, pour, two, of (a share of an amount)
    shares: tuple[Fraction, ...] = ()
    between: bool = False  # at least one stop is on a mark with no number
    stoves: tuple[Scale, ...] = ()
    start: bool = False  # half the time the jug already has some in, sometimes too much


def _scale(top: int, mark: int, number: int, step: int, unit: str) -> Scale:
    return Scale(top=top, mark=mark, number=number, step=step, unit=unit)


def _part(thing: Thing, amount: int, asked: str) -> Part:
    return Part(thing=thing, amount=amount, asked=asked)


PLAIN = _scale(8, 8, 0, 1, "")  # no marks: poured in eighths of a jug
SCOOPS = _scale(10, 1, 1, 1, "scoops")
HUNDREDS = _scale(1000, 100, 100, 50, "ml")
GAPPED = (_scale(1000, 100, 200, 50, "ml"), _scale(500, 50, 100, 25, "ml"))
FINE = (_scale(200, 10, 50, 5, "ml"), _scale(400, 20, 100, 10, "ml"), _scale(100, 5, 20, 5, "ml"))
TENS = _scale(100, 10, 10, 5, "°C")
TWOS = _scale(50, 2, 10, 1, "°C")
FIVES = _scale(100, 5, 10, 5, "°C")
HALF, QUARTER, MOST = Fraction(1, 2), Fraction(1, 4), Fraction(3, 4)

CHAPTERS: dict[str, tuple[Recipe, ...]] = {
    "line": (
        Recipe("Up to the line", (PLAIN,), "line"),
        Recipe("Half full", (PLAIN,), "share", (HALF, Fraction(1)), start=True),
        Recipe("Quarters", (PLAIN,), "share", (QUARTER, HALF, MOST), start=True),
    ),
    "scoops": (
        Recipe("Scoops", (SCOOPS,), "pour", start=True),
        Recipe("Two in a jug", (SCOOPS,), "two"),
    ),
    "millilitres": (
        Recipe("Millilitres", (HUNDREDS,), "pour", start=True),
        Recipe("The missing numbers", GAPPED, "pour", between=True, start=True),
    ),
    "warm": (Recipe("Warm it up", (HUNDREDS,), "pour", stoves=(TENS,)),),
    "fiddly": (
        Recipe("Two in a bigger jug", (HUNDREDS, *GAPPED), "two"),
        Recipe("Tiny marks", FINE, "pour", between=True, stoves=(FIVES,), start=True),
    ),
    "special": (
        Recipe("Half of that", (HUNDREDS, *GAPPED, *FINE), "of", (HALF, QUARTER), start=True),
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


def _share_of(share: Fraction, scale: Scale, rng: random.Random, most: int) -> tuple[int, str] | None:
    """An amount asked for as a share of a round one: half of 400 ml."""
    wholes = [w for w in WHOLES[share] if (w * share) % scale.mark == 0 and w * share <= most]
    if not wholes:
        return None
    whole = rng.choice(wholes)
    return int(whole * share), f"{WORDS[share]} of {said(whole, scale.unit)}"


def _draft(recipe: Recipe, rng: random.Random) -> tuple[Scale, list[Part]] | None:
    scale = rng.choice(recipe.scales)
    first, second = rng.sample(THINGS, 2)
    if recipe.kind == "line":
        return scale, [_part(first, rng.randint(2, 8), "up to the line")]
    if recipe.kind == "share":
        share = rng.choice(recipe.shares)
        asked = {Fraction(1, 2): "half a jug", Fraction(1): "a full jug"}.get(share, f"{WORDS[share]} of a jug")
        return scale, [_part(first, int(share * 8), asked)]
    if recipe.kind == "pour":
        amount = rng.choice(_marks(scale, 2))
        return scale, [_part(first, amount, said(amount, scale.unit))]
    if recipe.kind == "of":
        found = _share_of(rng.choice(recipe.shares), scale, rng, scale.top)
        return (scale, [_part(first, *found)]) if found else None
    a = rng.choice(_marks(scale)[:-1])
    b = rng.choice(_marks(scale))
    asked = said(a, scale.unit)
    if recipe.shares:
        found = _share_of(rng.choice(recipe.shares), scale, rng, scale.top - scale.mark)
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
            shape=rng.choice(SHAPES),
            jug=scale,
            start=start,
            guide=recipe.kind == "line",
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
