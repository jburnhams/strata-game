"""The Silly Theatre's request maker: a level and a seed in, a deterministic audience request out.

Designed for pre-readers (ages 3-4) scaling up to emerging readers: levels 1-4 use big-picture fill-in-the-blank tiles,
levels 5-6 mix inline pictures with words, levels 7-8 fade to words (with hover/tap voice-over), and levels 9-10 open
free-build sentences with joining words. No level requires punctuation.

Each level draws from small finite pools so every possible prompt line is known ahead of time for `Narration`.
The declarative `TheatreGoal` is evaluated by `web/src/games/silly-theatre/requests.ts`; `web/src/mocks/silly-theatre-runs.json`,
written by `tests/utils/silly_theatre_runs.py`, holds Python and TypeScript to the same answers.
"""

import itertools
import random
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from strata_python.contracts import ApiModel

BLANK = "_"
TileHints = Literal["pictures", "mixed", "words"]
GoalKind = Literal[
    "actor-verb",
    "mood",
    "adverb",
    "colour-wear",
    "silly-hat",
    "chair-weight",
    "connector",
    "because-mood",
    "rain-umbrella",
]
MoodWord = Literal["happy", "sad", "angry", "surprised"]
AdverbWord = Literal["slowly", "quickly", "loudly", "quietly"]
ColourWord = Literal["red", "blue"]
ConnectorWord = Literal["and", "but", "because", "when", "if"]

_L1_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L1_VERBS: tuple[str, ...] = ("jump", "walk", "dance")
_L2_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L2_MOODS: tuple[MoodWord, ...] = ("sad", "happy", "angry", "surprised")
_L3_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L3_VERBS: tuple[str, ...] = ("jump", "dance", "sleep", "sing")
_L4_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L4_VERBS: tuple[str, ...] = ("jump", "dance", "sleep")
_L5_ACTORS: tuple[str, ...] = ("frog", "bear", "duck", "fox")
_L5_CHOICES: tuple[tuple[str, AdverbWord], ...] = (
    ("jump", "slowly"),
    ("walk", "quickly"),
    ("sing", "loudly"),
    ("sing", "quietly"),
)
_L6_ACTORS: tuple[str, ...] = ("duck", "bear", "cat", "penguin")
_L6_COLOURS: tuple[ColourWord, ...] = ("blue", "red")
_L6_PROPS: tuple[str, ...] = ("hat", "crown")
_L8_SILLY_ACTORS: tuple[str, ...] = ("cat", "bear", "frog", "fox")
_L8_HEAVY_SETS: tuple[tuple[str, str, str], ...] = (("elephant", "frog", "duck"), ("dragon", "cat", "frog"))
_L9_AND_SETS: tuple[tuple[str, str, str, str], ...] = (
    ("bear", "duck", "dance", "sing"),
    ("frog", "cat", "jump", "walk"),
    ("fox", "penguin", "dance", "jump"),
)
_L9_BUT_PAIRS: tuple[tuple[str, str], ...] = (("frog", "fox"), ("bear", "duck"), ("cat", "dragon"))
_L10_BECAUSE_ACTORS: tuple[str, ...] = ("bear", "duck", "frog", "penguin")
_L10_RAIN_TRIPLES: tuple[tuple[str, str, str], ...] = (("duck", "penguin", "dragon"), ("bear", "fox", "frog"))


class TheatreGoal(ApiModel):
    """Declarative check for whether a performed sentence satisfies a request."""

    kind: GoalKind
    actor: str | None = None
    verb: str | None = None
    mood: MoodWord | None = None
    adverb: AdverbWord | None = None
    colour: ColourWord | None = None
    prop: str | None = None
    connector: ConnectorWord | None = None


class TheatreRequestOut(ApiModel):
    """One audience request, shared in shape by the starter set and the server ladder."""

    id: str
    title: str
    ask: str
    skill: str
    given: list[str]
    deck: list[str]
    goal: TheatreGoal
    hints: TileHints = "pictures"
    weather: Literal["sunny", "rainy"] = "sunny"
    is_check: bool = False


@dataclass(frozen=True)
class LevelSpec:
    name: str
    build: Callable[[str, random.Random], TheatreRequestOut]


def _pick_animal(req_id: str, rng: random.Random, hints: TileHints, title: str, skill: str) -> TheatreRequestOut:
    actor = rng.choice(_L1_ACTORS)
    verb = rng.choice(_L1_VERBS)
    return TheatreRequestOut(
        id=req_id,
        title=title,
        ask=f"Let the {actor} {verb}!",
        skill=skill,
        given=["the", BLANK, verb],
        deck=list(_L1_ACTORS),
        hints=hints,
        goal=TheatreGoal(kind="actor-verb", actor=actor, verb=verb),
    )


def _pick_mood(req_id: str, rng: random.Random, hints: TileHints, title: str | None, skill: str) -> TheatreRequestOut:
    actor = rng.choice(_L2_ACTORS)
    mood = rng.choice(_L2_MOODS)
    return TheatreRequestOut(
        id=req_id,
        title=title or f"Make the {actor} {mood}",
        ask=f"Make the {actor} {mood}!",
        skill=skill,
        given=["the", actor, "is", BLANK],
        deck=list(_L2_MOODS),
        hints=hints,
        goal=TheatreGoal(kind="mood", actor=actor, mood=mood),
    )


def _l1(req_id: str, rng: random.Random) -> TheatreRequestOut:
    return _pick_animal(req_id, rng, "pictures", "Pick the animal", "Pictures: who")


def _l2(req_id: str, rng: random.Random) -> TheatreRequestOut:
    return _pick_mood(req_id, rng, "pictures", None, "Pictures: feelings")


def _l3(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L3_ACTORS)
    verb = rng.choice(_L3_VERBS)
    return TheatreRequestOut(
        id=req_id,
        title="What do they do?",
        ask=f"Make the {actor} {verb}!",
        skill="Pictures: actions",
        given=["the", actor, BLANK],
        deck=list(_L3_VERBS),
        hints="pictures",
        goal=TheatreGoal(kind="actor-verb", actor=actor, verb=verb),
    )


def _l4(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L4_ACTORS)
    verb = rng.choice(_L4_VERBS)
    return TheatreRequestOut(
        id=req_id,
        title="Who and what?",
        ask=f"Make the {actor} {verb}!",
        skill="Pictures: two blanks",
        given=["the", BLANK, BLANK],
        deck=[*_L4_ACTORS, *_L4_VERBS],
        hints="pictures",
        goal=TheatreGoal(kind="actor-verb", actor=actor, verb=verb),
    )


def _l5(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L5_ACTORS)
    verb, adv = rng.choice(_L5_CHOICES)
    return TheatreRequestOut(
        id=req_id,
        title="Slow, fast, loud, quiet",
        ask=f"Make the {actor} {verb} {adv}!",
        skill="How it moves",
        given=["the", actor, verb, BLANK],
        deck=["slowly", "quickly", "loudly", "quietly"],
        hints="mixed",
        goal=TheatreGoal(kind="adverb", actor=actor, verb=verb, adverb=adv),
    )


def _l6(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L6_ACTORS)
    colour = rng.choice(_L6_COLOURS)
    prop = rng.choice(_L6_PROPS)
    return TheatreRequestOut(
        id=req_id,
        title=f"A {colour} {prop}",
        ask=f"Give the {actor} a {colour} {prop} to wear!",
        skill="Colour and prop",
        given=["the", actor, "wear", "a", BLANK, BLANK],
        deck=["red", "blue", "hat", "crown"],
        hints="mixed",
        goal=TheatreGoal(kind="colour-wear", actor=actor, colour=colour, prop=prop),
    )


def _l7(req_id: str, rng: random.Random) -> TheatreRequestOut:
    if rng.randrange(2) == 0:
        return _pick_mood(req_id, rng, "words", "Read the words!", "Reading words (hover to hear)")
    return _pick_animal(req_id, rng, "words", "Read the words!", "Reading words (hover to hear)")


def _l8(req_id: str, rng: random.Random) -> TheatreRequestOut:
    if rng.randrange(2) == 0:
        actor = rng.choice(_L8_SILLY_ACTORS)
        return TheatreRequestOut(
            id=req_id,
            title="A silly hat",
            ask=f"What happens if the {actor} wears something silly to eat?",
            skill="Reading: real-world facts",
            given=["the", actor, "wear", "the", BLANK],
            deck=["hat", "cake", "apple", "glasses"],
            hints="words",
            goal=TheatreGoal(kind="silly-hat", actor=actor),
        )
    heavy, light1, light2 = rng.choice(_L8_HEAVY_SETS)
    return TheatreRequestOut(
        id=req_id,
        title="Too heavy!",
        ask="Pick a heavy animal to squash the chair!",
        skill="Reading: size and weight",
        given=["the", BLANK, "sit", "on", "the", "chair"],
        deck=[heavy, light1, light2],
        hints="words",
        goal=TheatreGoal(kind="chair-weight"),
    )


def _l9(req_id: str, rng: random.Random) -> TheatreRequestOut:
    if rng.randrange(2) == 0:
        a1, a2, v1, v2 = rng.choice(_L9_AND_SETS)
        return TheatreRequestOut(
            id=req_id,
            title="Two things at once",
            ask='Use "and" so two actors perform together.',
            skill="Joining with and",
            given=[],
            deck=["the", a1, a2, v1, v2, "and"],
            hints="words",
            goal=TheatreGoal(kind="connector", connector="and"),
        )
    a1, a2 = rng.choice(_L9_BUT_PAIRS)
    return TheatreRequestOut(
        id=req_id,
        title="Big surprise!",
        ask='Use "but" for a surprise contrast!',
        skill="Contrast with but",
        given=[],
        deck=["the", a1, a2, "sleep", "sing", "loudly", "but"],
        hints="words",
        goal=TheatreGoal(kind="connector", connector="but"),
    )


def _l10(req_id: str, rng: random.Random) -> TheatreRequestOut:
    if rng.randrange(2) == 0:
        actor = rng.choice(_L10_BECAUSE_ACTORS)
        return TheatreRequestOut(
            id=req_id,
            title="Why did it happen?",
            ask='Use "because" to show why an actor is sad or surprised.',
            skill="Cause and effect (because)",
            given=[],
            deck=["the", "a", actor, "is", "sad", "surprised", "because", "drop", "cake", "balloon"],
            hints="words",
            goal=TheatreGoal(kind="because-mood"),
        )
    a1, a2, a3 = rng.choice(_L10_RAIN_TRIPLES)
    return TheatreRequestOut(
        id=req_id,
        title="Rainy day",
        ask="Make someone use something useful when it rains.",
        skill="Check: when it rains",
        given=[],
        deck=["the", "a", "an", a1, a2, a3, "hold", "wear", "umbrella", "hat", "when", "if", "it-rains"],
        hints="words",
        weather="rainy",
        is_check=True,
        goal=TheatreGoal(kind="rain-umbrella"),
    )


CHAPTERS: dict[str, tuple[LevelSpec, ...]] = {
    "curtain": (
        LevelSpec("Pick the animal", _l1),
        LevelSpec("How do they feel?", _l2),
        LevelSpec("What do they do?", _l3),
    ),
    "how": (
        LevelSpec("Who and what?", _l4),
        LevelSpec("Slow, fast, loud, quiet", _l5),
        LevelSpec("Colour and wear", _l6),
    ),
    "read": (LevelSpec("Read the words!", _l7), LevelSpec("Silly stage", _l8)),
    "two": (LevelSpec("Two things at once", _l9),),
    "why": (LevelSpec("Why or when it rains", _l10),),
}
"""The levels by chapter. The words and the picture of each are in `web/src/games/silly-theatre/chapters.json`."""

LADDER: tuple[LevelSpec, ...] = tuple(itertools.chain.from_iterable(CHAPTERS.values()))


def make(level: int, seed: int) -> TheatreRequestOut:
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"The Silly Theatre has levels 1 to {len(LADDER)}, not {level}.")
    rng = random.Random(seed)  # noqa: S311
    return LADDER[level - 1].build(f"st-l{level}-s{seed}", rng)


def example_answer(request: TheatreRequestOut) -> list[str]:
    """A valid tile sequence built solely from `request.deck` and preserving non-blank slots in `request.given`."""
    g = request.goal
    if g.kind == "actor-verb":
        return ["the", g.actor or "", g.verb or ""]
    if g.kind == "mood":
        return ["the", g.actor or "", "is", g.mood or ""]
    if g.kind == "adverb":
        return ["the", g.actor or "", g.verb or "", g.adverb or ""]
    if g.kind == "colour-wear":
        return ["the", g.actor or "", "wear", "a", g.colour or "", g.prop or ""]
    if g.kind == "silly-hat":
        return ["the", g.actor or "", "wear", "the", "cake"]
    if g.kind == "chair-weight":
        return ["the", request.deck[0], "sit", "on", "the", "chair"]
    if g.kind == "connector" and g.connector == "and":
        return ["the", request.deck[1], request.deck[3], "and", request.deck[2], request.deck[4]]
    if g.kind == "connector":
        return ["the", request.deck[1], "sleep", "but", request.deck[2], "sing", "loudly"]
    if g.kind == "because-mood":
        return ["the", request.deck[2], "is", "sad", "because", "the", request.deck[2], "drop", "a", "cake"]
    return ["the", request.deck[3], "hold", "an", "umbrella", "when", "it-rains"]


def all_asks() -> list[str]:
    """Every possible spoken prompt string across the 10 ladder pools."""
    asks: list[str] = []
    for actor in _L1_ACTORS:
        for verb in _L1_VERBS:
            asks.append(f"Let the {actor} {verb}!")
    for actor in _L2_ACTORS:
        for mood in _L2_MOODS:
            asks.append(f"Make the {actor} {mood}!")
    for actor in _L3_ACTORS:
        for verb in _L3_VERBS:
            asks.append(f"Make the {actor} {verb}!")
    for actor in _L4_ACTORS:
        for verb in _L4_VERBS:
            asks.append(f"Make the {actor} {verb}!")
    for actor in _L5_ACTORS:
        for verb, adv in _L5_CHOICES:
            asks.append(f"Make the {actor} {verb} {adv}!")
    for actor in _L6_ACTORS:
        for colour in _L6_COLOURS:
            for prop in _L6_PROPS:
                asks.append(f"Give the {actor} a {colour} {prop} to wear!")
    for actor in _L8_SILLY_ACTORS:
        asks.append(f"What happens if the {actor} wears something silly to eat?")
    asks.extend(
        [
            "Pick a heavy animal to squash the chair!",
            'Use "and" so two actors perform together.',
            'Use "but" for a surprise contrast!',
            'Use "because" to show why an actor is sad or surprised.',
            "Make someone use something useful when it rains.",
        ]
    )
    return list(dict.fromkeys(asks))
