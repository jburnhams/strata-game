"""Potion Shop's orders made by hand: four in each chapter, and a bonus one.

`uv run python tests/utils/potion_shop_levels.py` writes them for the game after a change here.
"""

import json
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path

from strata_game.potion_shop import (
    BIG_POURS,
    CHAPTERS,
    FIFTHS,
    FINE,
    FIVE_ML,
    FIVES,
    GAPPED,
    HALF,
    HUNDREDS,
    MARKED,
    MOST,
    ODD_POURS,
    PLAIN,
    QUARTER,
    SCOOPS,
    SCOOPS_FIVES,
    SCOOPS_TWOS,
    TEN_GAPS,
    TEN_ML,
    TENS,
    THIRDS,
    TWENTY,
    TWOS,
    WORDS,
    Customer,
    Order,
    Part,
    Scale,
    Shape,
    Thing,
    of_a_jug,
    said,
)

LEVELS = Path(__file__).parents[2] / "web" / "src" / "games" / "potion-shop" / "levels.json"


@dataclass(frozen=True)
class Of:
    """So many equal parts of a jug."""

    count: int
    into: int


Amount = int | tuple[Fraction, int] | Fraction | Of  # so much, a share of so much, a share of a jug, or parts of one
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
    ladle: int = 0
    stove: Scale | None = None
    warmth: int | None = None
    bonus: bool = False


BY_HAND: tuple[Level, ...] = (
    Level("halves", "half", "Half a jug of giggles", "bear", "flat", MARKED, (("giggles", HALF),), guide=True),
    Level("halves", "cloud", "A cloud for a goat", "goat", "flat", MARKED, (("cloud", HALF),), guide=True),
    Level("halves", "full", "All the colours", "penguin", "flat", MARKED, (("rainbow", FULL),), guide=True),
    Level("halves", "wobble", "Half a wobble", "cow", "flat", MARKED, (("wobble", HALF),), guide=True),
    Level("halves", "bonus", "A full moon", "owl", "flat", MARKED, (("moonlight", FULL),), bonus=True, guide=True),
    Level("quarters", "wobble", "Just a little wobble", "cow", "flat", MARKED, (("wobble", Of(1, 4)),), guide=True),
    Level("quarters", "echo", "Two quarters of an echo", "fox", "flat", MARKED, (("echo", Of(2, 4)),), guide=True),
    Level(
        "quarters", "moon", "Three quarters of a moon", "owl", "flat", MARKED, (("moonlight", Of(3, 4)),), guide=True
    ),
    Level(
        "quarters",
        "feathers",
        "Four quarters of feathers",
        "hedgehog",
        "flat",
        MARKED,
        (("feathers", Of(4, 4)),),
        guide=True,
    ),
    Level("quarters", "bonus", "Big rumble", "goat", "flat", MARKED, (("thunder", Of(3, 4)),), guide=True, bonus=True),
    Level("thirds", "one", "A third of thunder", "frog", "flat", THIRDS, (("thunder", Of(1, 3)),), guide=True),
    Level("thirds", "two", "Two thirds", "penguin", "flat", THIRDS, (("rainbow", Of(2, 3)),), guide=True),
    Level("thirds", "three", "Three thirds", "hedgehog", "flat", THIRDS, (("feathers", Of(3, 3)),), guide=True),
    Level("thirds", "again", "Just a third", "cow", "flat", THIRDS, (("wobble", Of(1, 3)),), guide=True),
    Level(
        "thirds", "bonus", "Two thirds of an echo", "owl", "flat", THIRDS, (("echo", Of(2, 3)),), guide=True, bonus=True
    ),
    Level("fifths", "one", "A fifth of a cloud", "goat", "flat", FIFTHS, (("cloud", Of(1, 5)),), guide=True),
    Level("fifths", "two", "Two fifths", "fox", "flat", FIFTHS, (("giggles", Of(2, 5)),), guide=True),
    Level("fifths", "four", "Four fifths", "bear", "flat", FIFTHS, (("moonlight", Of(4, 5)),), guide=True),
    Level("fifths", "three", "Three fifths", "penguin", "flat", FIFTHS, (("thunder", Of(3, 5)),), guide=True),
    Level("fifths", "bonus", "Five fifths", "owl", "flat", FIFTHS, (("rainbow", Of(5, 5)),), guide=True, bonus=True),
    Level(
        "already", "giggles", "Top up the giggles", "frog", "flat", MARKED, (("giggles", HALF),), start=2, guide=True
    ),
    Level(
        "already", "colours", "Fill it right up", "penguin", "flat", MARKED, (("rainbow", FULL),), start=3, guide=True
    ),
    Level("already", "cloud", "Too much cloud", "goat", "flat", MARKED, (("cloud", HALF),), start=6, guide=True),
    Level("already", "echo", "Not so loud", "fox", "flat", MARKED, (("echo", QUARTER),), start=5, guide=True),
    Level(
        "already",
        "bonus",
        "Moon, nearly all gone",
        "owl",
        "flat",
        MARKED,
        (("moonlight", MOST),),
        start=8,
        bonus=True,
        guide=True,
    ),
    Level("unaided", "half", "Half, all by yourself", "bear", "flat", MARKED, (("giggles", HALF),), start=0),
    Level("unaided", "quarter", "A tiny wobble", "cow", "flat", MARKED, (("wobble", QUARTER),), start=0),
    Level("unaided", "most", "Mostly cloud", "goat", "flat", MARKED, (("cloud", MOST),), start=2),
    Level("unaided", "down", "Back down to half", "frog", "flat", MARKED, (("echo", HALF),), start=7),
    Level(
        "unaided", "bonus", "A moon on your own", "owl", "flat", MARKED, (("moonlight", QUARTER),), start=6, bonus=True
    ),
    Level("wider", "half", "Half a big jug", "bear", "wide", MARKED, (("thunder", HALF),), start=0),
    Level("wider", "quarter", "A quarter in a wide one", "penguin", "wide", MARKED, (("feathers", QUARTER),), start=0),
    Level("wider", "most", "A tall order", "fox", "tall", MARKED, (("rainbow", MOST),), start=0),
    Level("wider", "small", "A dumpy jug", "hedgehog", "small", MARKED, (("echo", HALF),), start=8),
    Level("wider", "bonus", "Wide awake", "owl", "wide", MARKED, (("moonlight", MOST),), start=3, bonus=True),
    Level("eye", "half", "Half, by eye", "bear", "wide", PLAIN, (("giggles", HALF),)),
    Level("eye", "quarter", "A sip of wobble", "cow", "tall", PLAIN, (("wobble", QUARTER),)),
    Level("eye", "most", "Mostly thunder", "goat", "small", PLAIN, (("thunder", MOST),)),
    Level("eye", "down", "Back to half", "frog", "wide", PLAIN, (("cloud", HALF),), start=7),
    Level("eye", "bonus", "Quarter moon", "owl", "tall", PLAIN, (("moonlight", QUARTER),), start=5, bonus=True),
    Level("scoops", "echo", "Who said that?", "fox", "tall", SCOOPS, (("echo", 4),)),
    Level("scoops", "feathers", "A new coat", "hedgehog", "wide", SCOOPS, (("feathers", 6),), start=2),
    Level("scoops", "cloud", "A ticklish cloud", "frog", "tall", SCOOPS, (("cloud", 2),)),
    Level("scoops", "stripes", "Some stripes", "cow", "small", SCOOPS, (("rainbow", 7),)),
    Level("scoops", "bonus", "Night storm", "owl", "tall", SCOOPS, (("thunder", 9),), bonus=True),
    Level("topping_up", "some", "Some already", "bear", "tall", SCOOPS, (("giggles", 5),), start=2),
    Level("topping_up", "more", "A bit more", "goat", "wide", SCOOPS, (("moonlight", 8),), start=3),
    Level("topping_up", "over", "Too much in", "frog", "small", SCOOPS, (("wobble", 3),), start=7),
    Level("topping_up", "near", "Nearly there", "owl", "tall", SCOOPS, (("thunder", 9),), start=8),
    Level("topping_up", "bonus", "All but gone", "penguin", "wide", SCOOPS, (("rainbow", 1),), start=6, bonus=True),
    Level("every_other", "three", "Between two and four", "hedgehog", "small", SCOOPS_TWOS, (("cloud", 3),)),
    Level("every_other", "seven", "Just before eight", "cow", "tall", SCOOPS_TWOS, (("feathers", 7),)),
    Level("every_other", "five", "Half way along", "fox", "wide", SCOOPS_TWOS, (("echo", 5),), start=2),
    Level("every_other", "nine", "Almost ten", "bear", "small", SCOOPS_TWOS, (("giggles", 9),)),
    Level(
        "every_other",
        "bonus",
        "One lonely scoop",
        "goat",
        "tall",
        SCOOPS_TWOS,
        (("moonlight", 1),),
        start=4,
        bonus=True,
    ),
    Level("five_and_ten", "four", "One below five", "frog", "wide", SCOOPS_FIVES, (("wobble", 4),)),
    Level("five_and_ten", "seven", "Two past five", "owl", "small", SCOOPS_FIVES, (("thunder", 7),)),
    Level("five_and_ten", "six", "Just past five", "penguin", "tall", SCOOPS_FIVES, (("rainbow", 6),), start=9),
    Level("five_and_ten", "nine", "One below ten", "hedgehog", "wide", SCOOPS_FIVES, (("cloud", 9),)),
    Level(
        "five_and_ten", "bonus", "A small three", "cow", "small", SCOOPS_FIVES, (("feathers", 3),), start=5, bonus=True
    ),
    Level(
        "two",
        "ticklish",
        "Cloud and giggles",
        "frog",
        "tall",
        SCOOPS,
        (
            ("cloud", 2),
            ("giggles", 5),
        ),
    ),
    Level(
        "two",
        "stripes",
        "Stripes that answer",
        "cow",
        "small",
        SCOOPS,
        (
            ("rainbow", 3),
            ("echo", 4),
        ),
    ),
    Level(
        "two",
        "coat",
        "A coat that wobbles",
        "hedgehog",
        "wide",
        SCOOPS,
        (
            ("wobble", 1),
            ("feathers", 6),
        ),
    ),
    Level(
        "two",
        "moon",
        "Moon and thunder",
        "bear",
        "tall",
        SCOOPS,
        (
            ("moonlight", 4),
            ("thunder", 5),
        ),
    ),
    Level(
        "two",
        "bonus",
        "Night storm for two",
        "owl",
        "tall",
        SCOOPS,
        (
            ("moonlight", 4),
            ("thunder", 6),
        ),
        bonus=True,
    ),
    Level("half_few", "a", "Half of four", "goat", "wide", SCOOPS, (("moonlight", (HALF, 4)),)),
    Level("half_few", "b", "Half of six", "frog", "small", SCOOPS, (("wobble", (HALF, 6)),)),
    Level("half_few", "c", "Half of ten", "owl", "tall", SCOOPS, (("thunder", (HALF, 10)),)),
    Level("half_few", "d", "Half of eight", "penguin", "wide", SCOOPS, (("rainbow", (HALF, 8)),), start=7),
    Level("half_few", "bonus", "Half of two", "hedgehog", "small", SCOOPS, (("cloud", (HALF, 2)),), bonus=True),
    Level("quarter_few", "a", "A quarter of four", "cow", "tall", SCOOPS, (("feathers", (QUARTER, 4)),)),
    Level("quarter_few", "b", "A quarter of eight", "fox", "wide", SCOOPS, (("echo", (QUARTER, 8)),)),
    Level("quarter_few", "c", "Shared by four", "bear", "small", SCOOPS, (("giggles", (QUARTER, 4)),), start=3),
    Level("quarter_few", "d", "One of four cups", "goat", "tall", SCOOPS, (("moonlight", (QUARTER, 8)),), start=5),
    Level("quarter_few", "bonus", "Quarters again", "frog", "wide", SCOOPS, (("wobble", (QUARTER, 8)),), bonus=True),
    Level("twenty", "a", "Past ten", "owl", "small", TWENTY, (("thunder", 12),)),
    Level("twenty", "b", "Fifteen exactly", "penguin", "tall", TWENTY, (("rainbow", 15),)),
    Level("twenty", "c", "Eighteen", "hedgehog", "wide", TWENTY, (("cloud", 18),), start=9),
    Level("twenty", "d", "Just past ten", "cow", "small", TWENTY, (("feathers", 11),), start=16),
    Level("twenty", "bonus", "Nearly twenty", "fox", "tall", TWENTY, (("echo", 19),), bonus=True),
    Level("tens", "a", "Thirty drops", "bear", "wide", TEN_ML, (("giggles", 30),)),
    Level("tens", "b", "Seventy", "goat", "small", TEN_ML, (("moonlight", 70),)),
    Level("tens", "c", "Fifty more", "frog", "tall", TEN_ML, (("wobble", 50),), start=20),
    Level("tens", "d", "Too full", "owl", "wide", TEN_ML, (("thunder", 40),), start=90),
    Level("tens", "bonus", "Ninety", "penguin", "small", TEN_ML, (("rainbow", 90),), bonus=True),
    Level("tens_gaps", "a", "Thirty between", "hedgehog", "tall", TEN_GAPS, (("cloud", 30),)),
    Level("tens_gaps", "b", "Seventy between", "cow", "wide", TEN_GAPS, (("feathers", 70),)),
    Level("tens_gaps", "c", "Fifty between", "fox", "small", TEN_GAPS, (("echo", 50),), start=20),
    Level("tens_gaps", "d", "Ninety between", "bear", "tall", TEN_GAPS, (("giggles", 90),)),
    Level("tens_gaps", "bonus", "Ten on its own", "goat", "wide", TEN_GAPS, (("moonlight", 10),), start=40, bonus=True),
    Level("fives", "a", "Thirty five", "frog", "small", FIVE_ML, (("wobble", 35),)),
    Level("fives", "b", "Fifty five", "owl", "tall", FIVE_ML, (("thunder", 55),)),
    Level("fives", "c", "Fifteen", "penguin", "wide", FIVE_ML, (("rainbow", 15),), start=60),
    Level("fives", "d", "Eighty five", "hedgehog", "small", FIVE_ML, (("cloud", 85),)),
    Level("fives", "bonus", "Forty five", "cow", "tall", FIVE_ML, (("feathers", 45),), start=30, bonus=True),
    Level(
        "two_tens",
        "a",
        "Twenty and fifty",
        "fox",
        "wide",
        TEN_ML,
        (
            ("echo", 20),
            ("wobble", 50),
        ),
    ),
    Level(
        "two_tens",
        "b",
        "Thirty and forty",
        "bear",
        "small",
        TEN_ML,
        (
            ("giggles", 30),
            ("thunder", 40),
        ),
    ),
    Level(
        "two_tens",
        "c",
        "Ten and sixty",
        "goat",
        "tall",
        TEN_ML,
        (
            ("moonlight", 10),
            ("rainbow", 60),
        ),
    ),
    Level(
        "two_tens",
        "d",
        "Forty and fifty",
        "frog",
        "wide",
        TEN_ML,
        (
            ("wobble", 40),
            ("cloud", 50),
        ),
    ),
    Level(
        "two_tens",
        "bonus",
        "Thirty and seventy",
        "owl",
        "small",
        TEN_ML,
        (
            ("thunder", 30),
            ("feathers", 70),
        ),
        bonus=True,
    ),
    Level("warm", "a", "A warm breeze", "penguin", "tall", TEN_ML, (("rainbow", 20),), stove=TENS, warmth=40),
    Level("warm", "b", "A warm nest", "hedgehog", "wide", TEN_ML, (("cloud", 40),), stove=TENS, warmth=60),
    Level("warm", "c", "A warm joke", "cow", "small", TEN_ML, (("feathers", 50),), stove=TENS, warmth=30),
    Level("warm", "d", "Like custard", "fox", "tall", TEN_ML, (("echo", 80),), stove=TENS, warmth=20),
    Level(
        "warm", "bonus", "Sun and moon", "bear", "wide", TEN_ML, (("giggles", 60),), stove=TENS, warmth=80, bonus=True
    ),
    Level("degrees", "a", "Not quite hot", "goat", "small", TEN_GAPS, (("moonlight", 30),), stove=FIVES, warmth=35),
    Level("degrees", "b", "Bath warm", "frog", "tall", TEN_GAPS, (("wobble", 50),), stove=FIVES, warmth=45),
    Level("degrees", "c", "Soup for a fox", "owl", "wide", TEN_GAPS, (("thunder", 70),), stove=FIVES, warmth=65),
    Level("degrees", "d", "Warm as an egg", "penguin", "small", TEN_GAPS, (("rainbow", 90),), stove=TWOS, warmth=38),
    Level(
        "degrees", "bonus", "Just so", "hedgehog", "tall", TEN_GAPS, (("cloud", 50),), stove=TWOS, warmth=24, bonus=True
    ),
    Level("half_tens", "a", "Half of forty", "cow", "wide", TEN_ML, (("feathers", (HALF, 40)),)),
    Level("half_tens", "b", "Half of sixty", "fox", "small", TEN_ML, (("echo", (HALF, 60)),)),
    Level("half_tens", "c", "Half of eighty", "bear", "tall", TEN_ML, (("giggles", (HALF, 80)),), start=70),
    Level("half_tens", "d", "Half of a hundred", "goat", "wide", TEN_ML, (("moonlight", (HALF, 100)),)),
    Level("half_tens", "bonus", "Half of twenty", "frog", "small", TEN_ML, (("wobble", (HALF, 20)),), bonus=True),
    Level("quarter_tens", "a", "A quarter of forty", "owl", "tall", TEN_ML, (("thunder", (QUARTER, 40)),)),
    Level("quarter_tens", "b", "A quarter of eighty", "penguin", "wide", TEN_ML, (("rainbow", (QUARTER, 80)),)),
    Level("quarter_tens", "c", "A quarter of a hundred", "hedgehog", "small", FIVE_ML, (("cloud", (QUARTER, 100)),)),
    Level("quarter_tens", "d", "Less than that", "cow", "tall", TEN_ML, (("feathers", (QUARTER, 40)),), start=30),
    Level(
        "quarter_tens",
        "bonus",
        "Quarters to finish",
        "fox",
        "wide",
        TEN_ML,
        (("echo", (QUARTER, 80)),),
        start=60,
        bonus=True,
    ),
    Level("millilitres", "storm", "Storm in a jug", "bear", "tall", HUNDREDS, (("thunder", 300),)),
    Level("millilitres", "high", "Not so high", "goat", "wide", HUNDREDS, (("cloud", 700),), start=900),
    Level("millilitres", "jelly", "Like a jelly", "penguin", "tall", HUNDREDS, (("wobble", 500),)),
    Level("millilitres", "paint", "Fresh paint", "fox", "small", HUNDREDS, (("rainbow", 800),)),
    Level("millilitres", "bonus", "Too wit too wit", "owl", "wide", HUNDREDS, (("echo", 600),), start=200, bonus=True),
    Level("missing", "jelly", "Half a jelly more", "penguin", "tall", GAPPED[0], (("wobble", 300),)),
    Level("missing", "echo", "Echo in between", "fox", "wide", GAPPED[0], (("echo", 700),)),
    Level("missing", "paint", "Paint in between", "cow", "small", GAPPED[1], (("rainbow", 350),)),
    Level("missing", "cloud", "A cloud between", "goat", "tall", GAPPED[1], (("cloud", 250),), start=400),
    Level("missing", "bonus", "Hidden moon", "owl", "wide", GAPPED[1], (("moonlight", 450),), start=200, bonus=True),
    Level("tiny", "a", "A small lamp", "bear", "small", FINE[0], (("giggles", 70),)),
    Level("tiny", "b", "A small rumble", "goat", "tall", FINE[1], (("moonlight", 140),)),
    Level("tiny", "c", "Fiddly echo", "frog", "wide", FINE[0], (("wobble", 120),)),
    Level("tiny", "d", "Fiddly stripes", "owl", "small", FINE[1], (("thunder", 260),)),
    Level("tiny", "bonus", "Hardly anything", "penguin", "tall", FINE[0], (("rainbow", 30),), start=160, bonus=True),
    Level("half_of", "cloud", "Half a cloud", "cow", "tall", HUNDREDS, (("cloud", (HALF, 400)),)),
    Level("half_of", "fluff", "Half the fluff", "hedgehog", "small", FINE[0], (("feathers", (HALF, 200)),)),
    Level("half_of", "stripes", "Half the stripes", "penguin", "tall", GAPPED[0], (("rainbow", (HALF, 600)),)),
    Level("half_of", "echo", "Half an echo", "fox", "wide", GAPPED[1], (("echo", (HALF, 200)),), start=300),
    Level("half_of", "bonus", "Half a moon", "owl", "wide", FINE[1], (("moonlight", (HALF, 200)),), bonus=True),
    Level(
        "quarter_of", "wobble", "A quarter wobble", "frog", "wide", GAPPED[1], (("wobble", (QUARTER, 400)),), start=300
    ),
    Level("quarter_of", "giggle", "A quarter giggle", "bear", "tall", HUNDREDS, (("giggles", (QUARTER, 400)),)),
    Level("quarter_of", "fluff", "A quarter of fluff", "hedgehog", "small", FINE[0], (("feathers", (QUARTER, 200)),)),
    Level("quarter_of", "rumble", "A quarter rumble", "goat", "tall", FINE[1], (("thunder", (QUARTER, 800)),)),
    Level(
        "quarter_of", "bonus", "A quarter moon", "owl", "wide", GAPPED[0], (("moonlight", (QUARTER, 800)),), bonus=True
    ),
    Level(
        "two_gaps",
        "a",
        "Odd pair",
        "fox",
        "tall",
        SCOOPS_TWOS,
        (
            ("echo", 1),
            ("wobble", 3),
        ),
    ),
    Level(
        "two_gaps",
        "b",
        "Three and five",
        "bear",
        "wide",
        SCOOPS_TWOS,
        (
            ("giggles", 3),
            ("thunder", 5),
        ),
    ),
    Level(
        "two_gaps",
        "c",
        "Two and seven",
        "goat",
        "small",
        SCOOPS_TWOS,
        (
            ("moonlight", 2),
            ("rainbow", 7),
        ),
    ),
    Level(
        "two_gaps",
        "d",
        "Four and five",
        "frog",
        "tall",
        SCOOPS_TWOS,
        (
            ("wobble", 4),
            ("cloud", 5),
        ),
    ),
    Level(
        "two_gaps",
        "bonus",
        "One and seven",
        "owl",
        "wide",
        SCOOPS_TWOS,
        (
            ("thunder", 1),
            ("feathers", 7),
        ),
        bonus=True,
    ),
    Level(
        "three",
        "a",
        "One two three",
        "penguin",
        "small",
        SCOOPS,
        (
            ("rainbow", 1),
            ("echo", 2),
            ("wobble", 3),
        ),
    ),
    Level(
        "three",
        "b",
        "Three of a kind",
        "hedgehog",
        "tall",
        SCOOPS,
        (
            ("cloud", 2),
            ("giggles", 3),
            ("thunder", 4),
        ),
    ),
    Level(
        "three",
        "c",
        "A full house",
        "cow",
        "wide",
        SCOOPS,
        (
            ("feathers", 1),
            ("moonlight", 3),
            ("rainbow", 5),
        ),
    ),
    Level(
        "three",
        "d",
        "Nearly to the top",
        "fox",
        "small",
        SCOOPS,
        (
            ("echo", 2),
            ("wobble", 3),
            ("cloud", 5),
        ),
    ),
    Level(
        "three",
        "bonus",
        "Right to the brim",
        "bear",
        "tall",
        SCOOPS,
        (
            ("giggles", 1),
            ("thunder", 4),
            ("feathers", 5),
        ),
        bonus=True,
    ),
    Level("splashes", "cloud", "A splash too much", "goat", "tall", BIG_POURS, (("cloud", 2),), ladle=1),
    Level("splashes", "echo", "Five echoes", "fox", "wide", BIG_POURS, (("echo", 5),), ladle=1),
    Level("splashes", "giggles", "Four giggles", "frog", "small", BIG_POURS, (("giggles", 4),), ladle=1),
    Level("splashes", "wobble", "Seven wobbles", "cow", "tall", BIG_POURS, (("wobble", 7),), ladle=1),
    Level("splashes", "bonus", "Eight moons", "owl", "wide", BIG_POURS, (("moonlight", 8),), ladle=1, bonus=True),
    Level("odd_ladle", "two", "Just two", "hedgehog", "small", ODD_POURS, (("feathers", 2),), ladle=3),
    Level("odd_ladle", "seven", "Seven thunders", "bear", "tall", ODD_POURS, (("thunder", 7),), ladle=3),
    Level("odd_ladle", "four", "Four stripes", "penguin", "wide", ODD_POURS, (("rainbow", 4),), ladle=3),
    Level("odd_ladle", "eight", "Eight clouds", "goat", "tall", ODD_POURS, (("cloud", 8),), ladle=3),
    Level("odd_ladle", "bonus", "One tiny echo", "owl", "wide", ODD_POURS, (("echo", 1),), ladle=3, bonus=True),
    Level(
        "special",
        "loud",
        "Loud stripes",
        "penguin",
        "tall",
        GAPPED[0],
        (
            ("rainbow", (HALF, 600)),
            ("echo", 500),
        ),
        stove=FIVES,
        warmth=45,
    ),
    Level(
        "special",
        "party",
        "Party in the sky",
        "bear",
        "tall",
        GAPPED[0],
        (
            ("giggles", (QUARTER, 800)),
            ("cloud", 500),
        ),
        stove=FIVES,
        warmth=35,
    ),
    Level(
        "special",
        "double",
        "Seeing double",
        "fox",
        "wide",
        GAPPED[1],
        (
            ("echo", (QUARTER, 400)),
            ("rainbow", 250),
        ),
        stove=TWOS,
        warmth=24,
    ),
    Level(
        "special",
        "nest",
        "A very exact nest",
        "hedgehog",
        "small",
        FINE[1],
        (
            ("feathers", (HALF, 200)),
            ("cloud", 180),
        ),
        stove=FIVES,
        warmth=65,
    ),
    Level(
        "special",
        "bonus",
        "The midnight special",
        "owl",
        "wide",
        FINE[1],
        (
            ("moonlight", (QUARTER, 400)),
            ("thunder", 180),
        ),
        stove=TWOS,
        warmth=34,
        bonus=True,
    ),
)


def _part(level: Level, thing: Thing, amount: Amount) -> Part:
    if isinstance(amount, Of):
        whole = amount.count * level.jug.top // amount.into
        return Part(thing=thing, amount=whole, asked=of_a_jug(amount.count, amount.into))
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
        ladle=level.ladle or level.jug.step,
        parts=[_part(level, thing, amount) for thing, amount in level.wants],
        stove=level.stove,
        warmth=level.warmth,
    )


def text() -> str:
    order_of = list(CHAPTERS)
    made = [
        {**order(level).model_dump(), "chapter": level.chapter, **({"bonus": True} if level.bonus else {})}
        for level in sorted(BY_HAND, key=lambda level: order_of.index(level.chapter))
    ]
    return "[\n" + ",\n".join(json.dumps(one) for one in made) + "\n]\n"


if __name__ == "__main__":
    LEVELS.write_text(text(), encoding="utf-8")
