"""Runs, for every game with levels: a handful of fresh puzzles, how each went, one score, and what to play next.

A game only makes puzzles (`ladders.py`) and says how each try went. Everything else is worked out here from the log of
runs, so nothing about a player is stored twice: their level, what they still owe and their progress are all read from it.

The score is from 0 to 1 and means the same in every game: how much of this level did they do by themselves?
"""

import datetime
import itertools
import random
import secrets
from collections.abc import Sequence
from dataclasses import dataclass

from pydantic import TypeAdapter
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from strata_python.contracts import ApiModel

from strata_game.ladders import LADDERS, Ladder, Puzzle, ladder_of
from strata_game.models import GameRun, Profile, RunPuzzle

_PUZZLE: TypeAdapter[Puzzle] = TypeAdapter(Puzzle)

LENGTH = 5  # puzzles in a run
RETURNS = 2  # the most of them that bring something back
ENOUGH = 3  # puzzles tried before a run says anything about the level
HARDER, SAME = 0.85, 0.5  # a run's score for going up, and for staying
MISSED, GOOD = 0.4, 0.8  # a puzzle's score, at most and at least


class RunPuzzleOut(ApiModel):
    """One puzzle of a run, and how it has gone so far."""

    position: int
    level: int
    name: str
    back: bool  # here because this level was missed before
    tries: int
    helped: bool
    done: bool
    score: float | None  # None until it is tried
    puzzle: Puzzle


class ChapterOut(ApiModel):
    """A chapter of a game's levels. The game has its title, by the id."""

    id: str
    first: int  # its first level


class RunOut(ApiModel):
    """A run, with the level to play after it as things stand."""

    id: int
    game_slug: str
    profile_id: int | None
    ladder_version: int
    level: int
    levels: int
    name: str
    score: float | None
    next_level: int
    chapter: int | None  # which of the chapters the level is in, from 0; None for a game without
    chapters: list[ChapterOut]
    puzzles: list[RunPuzzleOut]


class LadderOut(ApiModel):
    """The levels a game has now, for an app that chooses the level itself."""

    game_slug: str
    version: int
    levels: list[str]


class ProgressOut(ApiModel):
    """Where a player is in one game."""

    game_slug: str
    level: int
    levels: int
    name: str
    runs: int
    last_score: float | None


@dataclass(frozen=True)
class Slot:
    """What goes in one place of a run."""

    level: int
    back: bool = False


def puzzle_score(tries: int, helped: bool, done: bool) -> float | None:
    """Mending is part of playing well, so one mend costs little. Speed never counts."""
    if not done:
        return 0.0 if tries else None
    if helped:
        return 0.4
    return {1: 1.0, 2: 0.8}.get(tries, 0.6)


def run_score(scores: Sequence[float | None]) -> float | None:
    """The average of what was tried. A puzzle never tried is not held against anyone."""
    tried = [score for score in scores if score is not None]
    return round(sum(tried) / len(tried), 2) if tried else None


def next_level(played: Sequence[tuple[int, float]], levels: int) -> int:
    """The level after these runs, each a level and a score, oldest first. Someone new goes up by twos until a run is less
    than easy, so that an able player is not kept in the shallows."""
    if not played:
        return 1
    level, score = played[-1]
    if score >= HARDER:
        level += 2 if all(before >= HARDER for _, before in played) else 1
    elif score < SAME:
        level -= 1
    return min(max(level, 1), levels)


def owed(played: Sequence[Sequence[tuple[int, float]]], level: int) -> list[int]:
    """The levels under this one to bring back, longest waiting first. Each run is its tried puzzles, a level and a score.

    A miss is owed two good goes. The first is due in the next run and the second a run after that, so it comes back further
    apart. A missed level at or above this one is not owed: it comes round by itself as the player climbs. A run left early counts here: it says little about the level, but a miss in
    it is still a miss."""
    waits: dict[int, tuple[int, int]] = {}  # level: good goes still owed, the run it is due in
    for number, run in enumerate(played):
        for at, score in run:
            if score <= MISSED:
                waits[at] = (2, number + 1)
            elif at in waits and score >= GOOD:
                left = waits[at][0] - 1
                waits[at] = (left, number + 2)
                if not left:
                    del waits[at]
    due = [(run, at) for at, (_, run) in waits.items() if at < level and run <= len(played)]
    return [at for _, at in sorted(due)]


def compose(level: int, back: Sequence[int] = (), mate: int | None = None) -> list[Slot]:
    """What a run holds. It opens at its level, brings things back in the middle, and ends on something that should go well.
    `mate` is another level, for a change, when there is nothing to bring back. Only one, so that the level still decides
    the score."""
    slots = [Slot(level) for _ in range(LENGTH - 1)] + [Slot(max(1, level - 1))]
    if mate is not None:
        slots[1] = Slot(mate)
    for place, at in zip((1, 3), back[:RETURNS], strict=False):
        slots[place] = Slot(at, back=True)
    return slots


def compose_chapter(levels: range, back: Sequence[int], seed: int) -> list[Slot]:
    """A bag of one chapter: what was missed there, then any of its levels, as few twice as can be, easiest first."""
    due = [at for at in back if at in levels][:RETURNS]
    others = [at for at in levels if at not in due]
    random.Random(seed).shuffle(others)  # noqa: S311  (a repeatable bag, not security)
    picks = itertools.islice(itertools.cycle(others or due), LENGTH - len(due))
    return sorted([*(Slot(at, back=True) for at in due), *map(Slot, picks)], key=lambda slot: slot.level)


def _history(
    s: Session, game_slug: str, version: int, profile_id: int | None, player: str | None = None, upto: int | None = None
) -> list[GameRun]:
    """A player's runs on this version of the ladder, oldest first. A guest has none."""
    if profile_id is None and player is None:
        return []
    mine = select(GameRun).where(
        GameRun.game_slug == game_slug,
        GameRun.ladder_version == version,
        GameRun.profile_id == profile_id,
        GameRun.player == player,
    )
    if upto is not None:
        mine = mine.where(GameRun.id <= upto)
    return list(s.scalars(mine.order_by(GameRun.id)))


def _score(row: RunPuzzle) -> float | None:
    return puzzle_score(row.tries, row.helped, row.done)


def _tried(run: GameRun) -> list[tuple[int, float]]:
    return [(row.level, score) for row in run.puzzles if (score := _score(row)) is not None]


def _next(runs: Sequence[GameRun], ladder: Ladder) -> int:
    if runs and len(_tried(runs[-1])) < ENOUGH:
        return runs[-1].level  # left early, or not played yet: it says nothing, so stay where the player chose to be
    tried = [(run.level, [score for _, score in _tried(run)]) for run in runs]
    played = [(level, run_score(scores) or 0.0) for level, scores in tried if len(scores) >= ENOUGH]
    return next_level(played, len(ladder.levels))


def _out(s: Session, run: GameRun) -> RunOut:
    ladder = ladder_of(run.game_slug)
    runs = _history(s, run.game_slug, run.ladder_version, run.profile_id, run.player, upto=run.id) or [run]
    return RunOut(
        id=run.id,
        game_slug=run.game_slug,
        profile_id=run.profile_id,
        ladder_version=run.ladder_version,
        level=run.level,
        levels=len(ladder.levels),
        name=ladder.name(run.level),
        score=run_score([_score(row) for row in run.puzzles]),
        next_level=_next(runs, ladder),
        chapter=ladder.chapter(run.level),
        chapters=[ChapterOut(id=chapter, first=first) for chapter, first in ladder.chapters],
        puzzles=[
            RunPuzzleOut(
                position=row.position,
                level=row.level,
                name=ladder.name(row.level),
                back=row.back,
                tries=row.tries,
                helped=row.helped,
                done=row.done,
                score=_score(row),
                puzzle=_PUZZLE.validate_json(row.puzzle),
            )
            for row in run.puzzles
        ],
    )


def count(s: Session) -> int:
    return int(s.scalar(select(func.count(GameRun.id))) or 0)


def ladder(game_slug: str) -> LadderOut:
    found = ladder_of(game_slug)
    return LadderOut(game_slug=found.slug, version=found.version, levels=list(found.levels))


def start(
    s: Session,
    game_slug: str,
    profile_id: int | None = None,
    level: int | None = None,
    seed: int | None = None,
    player: str | None = None,
    chapter: str | None = None,
) -> RunOut:
    """A new run, at the level asked for or else the player's own. A guest starts at the first. With a chapter it is a bag of
    that chapter's levels, and counts as a run at the middle one. `player` is someone from another app, in place of a
    profile."""
    ladder = ladder_of(game_slug)
    if profile_id is not None and player is not None:
        raise ValueError("A run is for a profile or for a player from another app, not both.")
    if profile_id is not None and s.get(Profile, profile_id) is None:
        raise KeyError(f"There is no profile {profile_id}.")
    if chapter is not None and level is not None:
        raise ValueError("A run is at a level or of a chapter, not both.")
    if seed is None:
        seed = secrets.randbelow(2**31)
    before = _history(s, game_slug, ladder.version, profile_id, player)
    tried = [_tried(run) for run in before]
    slots: list[Slot] = []
    if chapter is not None:
        levels = ladder.levels_of(chapter)
        slots = compose_chapter(levels, owed(tried, levels.stop), seed)
        level = slots[LENGTH // 2].level
    if level is None:
        level = _next(before, ladder)
    if not 1 <= level <= len(ladder.levels):
        raise ValueError(f"This game has levels 1 to {len(ladder.levels)}, not {level}.")
    if not slots:
        mates = ladder.mates(level)
        slots = compose(level, owed(tried, level), mates[seed % len(mates)] if mates else None)
    run = GameRun(
        profile_id=profile_id,
        game_slug=game_slug,
        ladder_version=ladder.version,
        level=level,
        seed=seed,
        created=datetime.datetime.now(datetime.UTC),
        puzzles=[
            RunPuzzle(
                position=n,
                level=slot.level,
                back=slot.back,
                puzzle=ladder.make(slot.level, seed * LENGTH + n).model_dump_json(),
            )
            for n, slot in enumerate(slots)
        ],
        player=player,
    )
    s.add(run)
    s.commit()
    return _out(s, run)


def get(s: Session, run_id: int) -> RunOut:
    return _out(s, _run(s, run_id))


def _run(s: Session, run_id: int) -> GameRun:
    run = s.get(GameRun, run_id)
    if run is None:
        raise KeyError(f"There is no run {run_id}.")
    return run


def report(s: Session, run_id: int, position: int, tries: int, helped: bool, done: bool) -> RunOut:
    """How a puzzle has gone so far. Once it is done it stays as it was, so playing it again for fun changes nothing."""
    run = _run(s, run_id)
    row = next((row for row in run.puzzles if row.position == position), None)
    if row is None:
        raise KeyError(f"Run {run_id} has no puzzle {position}.")
    if tries < 1:
        raise ValueError("A puzzle is reported once it has been tried.")
    if not row.done:
        row.tries, row.helped, row.done = max(row.tries, tries), row.helped or helped, done
        s.commit()
    return _out(s, run)


def progress(s: Session, profile_id: int) -> list[ProgressOut]:
    """Where a player is in each game with levels that they have played."""
    if s.get(Profile, profile_id) is None:
        raise KeyError(f"There is no profile {profile_id}.")
    found: list[ProgressOut] = []
    for ladder in LADDERS.values():
        runs = _history(s, ladder.slug, ladder.version, profile_id)
        if not runs:
            continue
        level = _next(runs, ladder)
        scores = [score for run in runs if (score := run_score([score for _, score in _tried(run)])) is not None]
        found.append(
            ProgressOut(
                game_slug=ladder.slug,
                level=level,
                levels=len(ladder.levels),
                name=ladder.name(level),
                runs=len(runs),
                last_score=scores[-1] if scores else None,
            )
        )
    return found
