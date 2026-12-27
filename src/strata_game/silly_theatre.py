"""The Silly Theatre's request maker: a level and a seed in, a deterministic audience request out.

Each level draws from small finite pools so every possible prompt line is known ahead of time for `Narration`.
The declarative `TheatreGoal` is evaluated by `web/src/games/silly-theatre/requests.ts`; `web/src/mocks/silly-theatre-runs.json`,
written by `tests/utils/silly_theatre_runs.py`, holds Python and TypeScript to the same answers.
"""

import random
from collections.abc import Callable
from dataclasses import dataclass
from typing import Literal

from strata_python.contracts import ApiModel

GoalKind = Literal[
    "ending",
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
EndingWord = Literal[".", "!", "?"]

_PROGRESSIVE: dict[str, str] = {"jump": "jumping", "walk": "walking", "dance": "dancing"}
_L1_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L1_VERBS: tuple[str, ...] = ("jump", "walk", "dance")
_L2_ACTORS: tuple[str, ...] = ("bear", "frog", "duck", "cat")
_L2_MOODS: tuple[MoodWord, ...] = ("sad", "happy", "angry", "surprised")
_L3_ACTORS: tuple[str, ...] = ("frog", "bear", "duck", "fox")
_L3_CHOICES: tuple[tuple[str, str, AdverbWord, AdverbWord], ...] = (
    ("jump", "walk", "slowly", "quickly"),
    ("walk", "jump", "quickly", "slowly"),
    ("sing", "dance", "loudly", "quietly"),
    ("sing", "dance", "quietly", "loudly"),
)
_L4_ACTORS: tuple[str, ...] = ("duck", "bear", "cat", "penguin")
_L4_COLOURS: tuple[ColourWord, ...] = ("blue", "red")
_L4_PROPS: tuple[str, ...] = ("hat", "crown")
_L5_ACTORS: tuple[str, ...] = ("cat", "bear", "frog", "fox")
_L6_PAIRS: tuple[tuple[str, str], ...] = (("elephant", "frog"), ("dragon", "duck"), ("bear", "cat"))
_L7_SETS: tuple[tuple[str, str, str, str], ...] = (
    ("bear", "duck", "dance", "sing"),
    ("frog", "cat", "jump", "walk"),
    ("fox", "penguin", "dance", "jump"),
)
_L8_PAIRS: tuple[tuple[str, str], ...] = (("frog", "fox"), ("bear", "duck"), ("cat", "dragon"))
_L9_ACTORS: tuple[str, ...] = ("bear", "duck", "frog", "penguin")
_L10_TRIPLES: tuple[tuple[str, str, str], ...] = (("duck", "penguin", "dragon"), ("bear", "fox", "frog"))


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
    ending: EndingWord | None = None


class TheatreRequestOut(ApiModel):
    """One audience request, shared in shape by the starter set and the server ladder."""

    id: str
    title: str
    ask: str
    skill: str
    given: list[str]
    deck: list[str]
    goal: TheatreGoal
    weather: Literal["sunny", "rainy"] = "sunny"
    is_check: bool = False


@dataclass(frozen=True)
class LevelSpec:
    name: str
    build: Callable[[str, random.Random], TheatreRequestOut]


def _l1(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L1_ACTORS)
    verb = rng.choice(_L1_VERBS)
    return TheatreRequestOut(
        id=req_id,
        title="Finish the sentence",
        ask=f"The {actor} keeps {_PROGRESSIVE[verb]}! Put a full stop at the end.",
        skill="Sentence end (.)",
        given=["the", actor, verb],
        deck=["the", actor, verb, ".", "!", "?"],
        goal=TheatreGoal(kind="ending", actor=actor, ending="."),
    )


def _l2(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L2_ACTORS)
    mood = rng.choice(_L2_MOODS)
    return TheatreRequestOut(
        id=req_id,
        title=f"Make the {actor} {mood}",
        ask=f"Make the {actor} {mood}, then finish with a full stop.",
        skill="Describing feelings",
        given=["the", actor, "is"],
        deck=["the", actor, "is", "happy", "sad", "angry", "surprised", "."],
        goal=TheatreGoal(kind="mood", actor=actor, mood=mood, ending="."),
    )


def _l3(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L3_ACTORS)
    verb, alt, adv, other_adv = rng.choice(_L3_CHOICES)
    return TheatreRequestOut(
        id=req_id,
        title="Slow down or speed up",
        ask=f"Make the {actor} {verb} {adv}.",
        skill="Adverbs (-ly)",
        given=["the", actor],
        deck=["the", actor, verb, alt, adv, other_adv, "."],
        goal=TheatreGoal(kind="adverb", actor=actor, verb=verb, adverb=adv, ending="."),
    )


def _l4(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L4_ACTORS)
    colour = rng.choice(_L4_COLOURS)
    prop = rng.choice(_L4_PROPS)
    return TheatreRequestOut(
        id=req_id,
        title=f"A {colour} {prop}",
        ask=f"Give the {actor} a {colour} {prop} to wear.",
        skill="Expanded noun phrase",
        given=[],
        deck=["the", actor, "wear", "red", "blue", "hat", "crown", "."],
        goal=TheatreGoal(kind="colour-wear", actor=actor, colour=colour, prop=prop, ending="."),
    )


def _l5(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L5_ACTORS)
    return TheatreRequestOut(
        id=req_id,
        title="A silly hat",
        ask=f"What happens if the {actor} wears something silly to eat?",
        skill="Real-world affordances",
        given=["the", actor, "wear"],
        deck=["the", actor, "wear", "hat", "cake", "apple", "glasses", "."],
        goal=TheatreGoal(kind="silly-hat", actor=actor),
    )


def _l6(req_id: str, rng: random.Random) -> TheatreRequestOut:
    heavy, light = rng.choice(_L6_PAIRS)
    return TheatreRequestOut(
        id=req_id,
        title="Too heavy!",
        ask="Make a tiny or big animal sit on the chair.",
        skill="Size and weight",
        given=[],
        deck=["the", heavy, light, "big", "tiny", "sit", "chair", "."],
        goal=TheatreGoal(kind="chair-weight"),
    )


def _l7(req_id: str, rng: random.Random) -> TheatreRequestOut:
    a1, a2, v1, v2 = rng.choice(_L7_SETS)
    return TheatreRequestOut(
        id=req_id,
        title="Two things at once",
        ask='Use "and" so two actors perform together.',
        skill="Joining with and",
        given=[],
        deck=["the", a1, a2, v1, v2, "and", "."],
        goal=TheatreGoal(kind="connector", connector="and"),
    )


def _l8(req_id: str, rng: random.Random) -> TheatreRequestOut:
    a1, a2 = rng.choice(_L8_PAIRS)
    return TheatreRequestOut(
        id=req_id,
        title="Big surprise!",
        ask='Use "but" and end with an exclamation mark.',
        skill="Contrast (but) and !",
        given=[],
        deck=["the", a1, a2, "sleep", "sing", "loudly", "but", "!"],
        goal=TheatreGoal(kind="connector", connector="but", ending="!"),
    )


def _l9(req_id: str, rng: random.Random) -> TheatreRequestOut:
    actor = rng.choice(_L9_ACTORS)
    return TheatreRequestOut(
        id=req_id,
        title="Why did it happen?",
        ask='Use "because" to show why an actor is sad or surprised.',
        skill="Subordination (because)",
        given=[],
        deck=["the", actor, "is", "sad", "surprised", "because", "drop", "cake", "balloon", "."],
        goal=TheatreGoal(kind="because-mood"),
    )


def _l10(req_id: str, rng: random.Random) -> TheatreRequestOut:
    a1, a2, a3 = rng.choice(_L10_TRIPLES)
    return TheatreRequestOut(
        id=req_id,
        title="Rainy day",
        ask="Make someone use something useful when it rains.",
        skill="Unpractised check (when/if)",
        given=[],
        deck=["the", a1, a2, a3, "wear", "umbrella", "hat", "when", "if", "it-rains", "."],
        weather="rainy",
        is_check=True,
        goal=TheatreGoal(kind="rain-umbrella"),
    )


LADDER: tuple[LevelSpec, ...] = (
    LevelSpec("Finish the sentence", _l1),
    LevelSpec("Describing feelings", _l2),
    LevelSpec("Slow down or speed up", _l3),
    LevelSpec("Expanded noun phrase", _l4),
    LevelSpec("A silly hat", _l5),
    LevelSpec("Too heavy!", _l6),
    LevelSpec("Two things at once", _l7),
    LevelSpec("Big surprise!", _l8),
    LevelSpec("Why did it happen?", _l9),
    LevelSpec("Rainy day", _l10),
)


def make(level: int, seed: int) -> TheatreRequestOut:
    if not 1 <= level <= len(LADDER):
        raise ValueError(f"The Silly Theatre has levels 1 to {len(LADDER)}, not {level}.")
    rng = random.Random(seed)  # noqa: S311
    return LADDER[level - 1].build(f"st-l{level}-s{seed}", rng)


def example_answer(request: TheatreRequestOut) -> list[str]:
    """A valid tile sequence built solely from `request.deck` and starting with `request.given`."""
    g = request.goal
    if g.kind == "ending":
        return [*request.given, g.ending or "."]
    if g.kind == "mood":
        return [*request.given, g.mood or "", "."]
    if g.kind == "adverb":
        return [*request.given, g.verb or "", g.adverb or "", "."]
    if g.kind == "colour-wear":
        return ["the", g.actor or "", "wear", g.colour or "", g.prop or "", "."]
    if g.kind == "silly-hat":
        return [*request.given, "cake", "."]
    if g.kind == "chair-weight":
        return ["the", request.deck[1], "big", "sit", "chair", "."]
    if g.kind == "connector" and g.connector == "and":
        return ["the", request.deck[1], request.deck[3], "and", request.deck[2], request.deck[4], "."]
    if g.kind == "connector":
        return ["the", request.deck[1], "sleep", "but", request.deck[2], "sing", "loudly", "!"]
    if g.kind == "because-mood":
        return ["the", request.deck[1], "is", "sad", "because", "drop", "cake", "."]
    return ["the", request.deck[1], "wear", "umbrella", "when", "it-rains", "."]


def all_asks() -> list[str]:
    """Every possible spoken prompt string across the 10 ladder pools."""
    asks: list[str] = []
    for actor in _L1_ACTORS:
        for verb in _L1_VERBS:
            asks.append(f"The {actor} keeps {_PROGRESSIVE[verb]}! Put a full stop at the end.")
    for actor in _L2_ACTORS:
        for mood in _L2_MOODS:
            asks.append(f"Make the {actor} {mood}, then finish with a full stop.")
    for actor in _L3_ACTORS:
        for verb, _, adv, _ in _L3_CHOICES:
            asks.append(f"Make the {actor} {verb} {adv}.")
    for actor in _L4_ACTORS:
        for colour in _L4_COLOURS:
            for prop in _L4_PROPS:
                asks.append(f"Give the {actor} a {colour} {prop} to wear.")
    for actor in _L5_ACTORS:
        asks.append(f"What happens if the {actor} wears something silly to eat?")
    asks.extend(
        [
            "Make a tiny or big animal sit on the chair.",
            'Use "and" so two actors perform together.',
            'Use "but" and end with an exclamation mark.',
            'Use "because" to show why an actor is sad or surprised.',
            "Make someone use something useful when it rains.",
        ]
    )
    return list(dict.fromkeys(asks))
