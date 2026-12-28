"""Potion Shop's orders made by hand: four in each chapter, and a bonus one.

`uv run python tests/utils/potion_shop_levels.py` writes them for the game after a change here.
"""

import json
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

from strata_game.potion_shop import (
    FINE,
    FIVES,
    GAPPED,
    HALF,
    HUNDREDS,
    MOST,
    PLAIN,
    QUARTER,
    SCOOPS,
    TENS,
    TWOS,
    WORDS,
    Customer,
    Order,
    Part,
    Scale,
    Shape,
    Thing,
    said,
)

LEVELS = Path(__file__).parents[2] / "web" / "src" / "games" / "potion-shop" / "levels.json"

Amount = int | tuple[Fraction, int] | Fraction  # so much, a share of so much, or a share of a jug
FULL = Fraction(1)


@dataclass(frozen=True)
class Level:
    chapter: str
    key: str
    name: str
    customer: Customer
    shape: Shape
    jug: Scale
    wants: tuple[tuple[Thing, Amount], ...]
    start: int = 0
    guide: bool = False
    stove: Scale | None = None
    warmth: int | None = None
    bonus: bool = False


BY_HAND: tuple[Level, ...] = (
    Level("line", "cloud", "A cloud for a goat", "goat", "tall", PLAIN, (("cloud", 5),), guide=True),
    Level("line", "half", "Half a jug of giggles", "bear", "wide", PLAIN, (("giggles", HALF),)),
    Level("line", "full", "All the colours", "penguin", "small", PLAIN, (("rainbow", FULL),), start=3),
    Level("line", "quarter", "Just a little wobble", "cow", "tall", PLAIN, (("wobble", QUARTER),)),
    Level("line", "bonus", "Nearly a full moon", "owl", "wide", PLAIN, (("moonlight", MOST),), start=8, bonus=True),
    Level("scoops", "echo", "Who said that?", "fox", "tall", SCOOPS, (("echo", 4),)),
    Level("scoops", "feathers", "A new coat", "hedgehog", "wide", SCOOPS, (("feathers", 6),), start=2),
    Level("scoops", "ticklish", "A ticklish cloud", "frog", "tall", SCOOPS, (("cloud", 2), ("giggles", 5))),
    Level("scoops", "stripes", "Stripes that answer", "cow", "small", SCOOPS, (("rainbow", 3), ("echo", 4))),
    Level("scoops", "bonus", "Night storm", "owl", "tall", SCOOPS, (("moonlight", 4), ("thunder", 6)), bonus=True),
    Level("millilitres", "storm", "Storm in a jug", "bear", "tall", HUNDREDS, (("thunder", 300),)),
    Level("millilitres", "high", "Not so high", "goat", "wide", HUNDREDS, (("cloud", 700),), start=900),
    Level("millilitres", "jelly", "Like a jelly", "penguin", "tall", GAPPED[0], (("wobble", 500),)),
    Level("millilitres", "paint", "Fresh paint", "fox", "small", GAPPED[1], (("rainbow", 350),)),
    Level("millilitres", "bonus", "Too wit too wit", "owl", "wide", GAPPED[1], (("echo", 450),), start=200, bonus=True),
    Level("warm", "breeze", "A warm breeze", "goat", "tall", HUNDREDS, (("cloud", 200),), stove=TENS, warmth=40),
    Level("warm", "nest", "A warm nest", "hedgehog", "wide", HUNDREDS, (("feathers", 400),), stove=TENS, warmth=60),
    Level("warm", "joke", "A warm joke", "frog", "tall", HUNDREDS, (("giggles", 500),), stove=TENS, warmth=30),
    Level("warm", "custard", "Like custard", "cow", "small", HUNDREDS, (("wobble", 800),), stove=TENS, warmth=20),
    Level(
        "warm",
        "bonus",
        "Sun and moon",
        "penguin",
        "wide",
        HUNDREDS,
        (("moonlight", 600),),
        stove=TENS,
        warmth=80,
        bonus=True,
    ),
    Level("fiddly", "party", "Party in the sky", "bear", "tall", HUNDREDS, (("giggles", 200), ("cloud", 500))),
    Level("fiddly", "stripes", "Seeing double", "fox", "wide", GAPPED[1], (("echo", 100), ("rainbow", 250))),
    Level("fiddly", "lamp", "A small lamp", "owl", "small", FINE[0], (("moonlight", 70),), stove=FIVES, warmth=35),
    Level("fiddly", "rumble", "A small rumble", "goat", "tall", FINE[1], (("thunder", 140),), stove=FIVES, warmth=45),
    Level(
        "fiddly",
        "bonus",
        "Hardly a feather",
        "penguin",
        "small",
        FINE[2],
        (("feathers", 35),),
        start=60,
        stove=FIVES,
        warmth=65,
        bonus=True,
    ),
    Level("special", "half", "Half a cloud", "cow", "tall", HUNDREDS, (("cloud", (HALF, 400)),)),
    Level("special", "wobble", "A quarter wobble", "frog", "wide", GAPPED[1], (("wobble", (QUARTER, 400)),), start=300),
    Level("special", "fluff", "Half the fluff", "hedgehog", "small", FINE[0], (("feathers", (HALF, 80)),)),
    Level(
        "special",
        "loud",
        "Loud stripes",
        "penguin",
        "tall",
        GAPPED[0],
        (("rainbow", (HALF, 600)), ("echo", 500)),
        stove=FIVES,
        warmth=45,
    ),
    Level(
        "special",
        "bonus",
        "The midnight special",
        "owl",
        "wide",
        FINE[1],
        (("moonlight", (QUARTER, 400)), ("thunder", 180)),
        stove=TWOS,
        warmth=34,
        bonus=True,
    ),
)


def _part(level: Level, thing: Thing, amount: Amount) -> Part:
    if level.guide:
        assert isinstance(amount, int)
        return Part(thing=thing, amount=amount, asked="up to the line")
    if isinstance(amount, Fraction):
        asked = {HALF: "half a jug", FULL: "a full jug"}.get(amount, f"{WORDS[amount]} of a jug")
        return Part(thing=thing, amount=int(amount * level.jug.top), asked=asked)
    if isinstance(amount, tuple):
        share, whole = amount
        return Part(thing=thing, amount=int(share * whole), asked=f"{WORDS[share]} of {said(whole, level.jug.unit)}")
    return Part(thing=thing, amount=amount, asked=said(amount, level.jug.unit))


def order(level: Level) -> Order:
    return Order(
        id=f"{level.chapter}-{level.key}",
        name=level.name,
        customer=level.customer,
        shape=level.shape,
        jug=level.jug,
        start=level.start,
        guide=level.guide,
        parts=[_part(level, thing, amount) for thing, amount in level.wants],
        stove=level.stove,
        warmth=level.warmth,
    )


def text() -> str:
    made = [
        {**order(level).model_dump(), "chapter": level.chapter, **({"bonus": True} if level.bonus else {})}
        for level in BY_HAND
    ]
    return "[\n" + ",\n".join(json.dumps(one) for one in made) + "\n]\n"


if __name__ == "__main__":
    LEVELS.write_text(text(), encoding="utf-8")
