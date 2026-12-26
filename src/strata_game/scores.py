"""Score recording and family leaderboard queries."""

import datetime

from sqlalchemy import func, select
from sqlalchemy.orm import Session
from strata_python.contracts import ApiModel

from strata_game.models import Profile, ScoreEntry


class ScoreOut(ApiModel):
    """One score entry enriched with the player's privacy-safe nickname and avatar."""

    id: int
    profile_id: int
    profile_name: str
    profile_avatar: str
    game_slug: str
    mode: str
    pack: str
    score: int
    highest_tier: int
    duration_s: int
    created: datetime.datetime


def _validate_non_negative(name: str, value: int) -> int:
    if value < 0:
        raise ValueError(f"{name} must be zero or greater.")
    return value


def _validate_label(name: str, value: str, max_len: int) -> str:
    clean = value.strip()
    if not clean or len(clean) > max_len:
        raise ValueError(f"{name} must be 1 to {max_len} characters.")
    return clean


def count(s: Session) -> int:
    return int(s.scalar(select(func.count(ScoreEntry.id))) or 0)


def record_score(
    s: Session,
    profile_id: int,
    game_slug: str,
    mode: str,
    pack: str,
    score: int,
    highest_tier: int = 0,
    duration_s: int = 0,
) -> ScoreOut:
    profile = s.get(Profile, profile_id)
    if profile is None:
        raise KeyError(f"There is no profile {profile_id}.")
    row = ScoreEntry(
        profile_id=profile_id,
        game_slug=_validate_label("Game slug", game_slug, 60),
        mode=_validate_label("Mode", mode, 40),
        pack=_validate_label("Pack", pack, 40),
        score=_validate_non_negative("Score", score),
        highest_tier=_validate_non_negative("Highest tier", highest_tier),
        duration_s=_validate_non_negative("Duration", duration_s),
        created=datetime.datetime.now(datetime.UTC),
    )
    s.add(row)
    s.commit()
    s.refresh(row)
    return ScoreOut(
        id=row.id,
        profile_id=profile.id,
        profile_name=profile.name,
        profile_avatar=profile.avatar,
        game_slug=row.game_slug,
        mode=row.mode,
        pack=row.pack,
        score=row.score,
        highest_tier=row.highest_tier,
        duration_s=row.duration_s,
        created=row.created,
    )


def list_scores(
    s: Session,
    game_slug: str,
    mode: str = "",
    pack: str = "",
    profile_id: int | None = None,
    limit: int = 20,
) -> list[ScoreOut]:
    stmt = (
        select(ScoreEntry, Profile)
        .join(Profile, Profile.id == ScoreEntry.profile_id)
        .where(ScoreEntry.game_slug == game_slug.strip())
    )
    if mode:
        stmt = stmt.where(ScoreEntry.mode == mode.strip())
    if pack:
        stmt = stmt.where(ScoreEntry.pack == pack.strip())
    if profile_id is not None:
        stmt = stmt.where(ScoreEntry.profile_id == profile_id)
    rows = s.execute(stmt.order_by(ScoreEntry.score.desc(), ScoreEntry.created.asc()).limit(limit)).all()
    return [
        ScoreOut(
            id=entry.id,
            profile_id=profile.id,
            profile_name=profile.name,
            profile_avatar=profile.avatar,
            game_slug=entry.game_slug,
            mode=entry.mode,
            pack=entry.pack,
            score=entry.score,
            highest_tier=entry.highest_tier,
            duration_s=entry.duration_s,
            created=entry.created,
        )
        for entry, profile in rows
    ]
