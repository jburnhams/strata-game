"""Privacy-safe player profile CRUD (nickname + Etch avatar slug)."""

import datetime
import re

from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session
from strata_python.contracts import ApiModel

from strata_game.models import GameRun, GameStorageEntry, Profile, RunPuzzle, ScoreEntry

MAX_NAME = 40
MAX_AVATAR = 60
_AVATAR_RE = re.compile(r"^[a-z0-9-]+$")


class ProfileOut(ApiModel):
    """One player profile slot."""

    id: int
    name: str
    avatar: str
    created: datetime.datetime


def _validate_name(name: str) -> str:
    clean = name.strip()
    if not clean:
        raise ValueError("Enter a nickname for this player.")
    if len(clean) > MAX_NAME:
        raise ValueError(f"Use at most {MAX_NAME} characters for the nickname; this is {len(clean)}.")
    return clean


def _validate_avatar(avatar: str) -> str:
    clean = avatar.strip().lower()
    if not clean or len(clean) > MAX_AVATAR or not _AVATAR_RE.match(clean):
        raise ValueError("Choose an avatar name using lowercase letters, digits and hyphens.")
    return clean


def _to_out(row: Profile) -> ProfileOut:
    return ProfileOut(id=row.id, name=row.name, avatar=row.avatar, created=row.created)


def count(s: Session) -> int:
    return int(s.scalar(select(func.count(Profile.id))) or 0)


def list_profiles(s: Session) -> list[ProfileOut]:
    rows = s.scalars(select(Profile).order_by(Profile.id.asc())).all()
    return [_to_out(r) for r in rows]


def get_profile(s: Session, profile_id: int) -> ProfileOut:
    row = s.get(Profile, profile_id)
    if row is None:
        raise KeyError(f"There is no profile {profile_id}.")
    return _to_out(row)


def create_profile(s: Session, name: str, avatar: str = "fox") -> ProfileOut:
    row = Profile(
        name=_validate_name(name),
        avatar=_validate_avatar(avatar),
        created=datetime.datetime.now(datetime.UTC),
    )
    s.add(row)
    s.commit()
    s.refresh(row)
    return _to_out(row)


def update_profile(s: Session, profile_id: int, name: str | None = None, avatar: str | None = None) -> ProfileOut:
    row = s.get(Profile, profile_id)
    if row is None:
        raise KeyError(f"There is no profile {profile_id}.")
    if name is not None:
        row.name = _validate_name(name)
    if avatar is not None:
        row.avatar = _validate_avatar(avatar)
    s.commit()
    s.refresh(row)
    return _to_out(row)


def delete_profile(s: Session, profile_id: int) -> ProfileOut:
    row = s.get(Profile, profile_id)
    if row is None:
        raise KeyError(f"There is no profile {profile_id}.")
    out = _to_out(row)
    # Delete child rows explicitly so SQLite works identically even when foreign_keys pragma is off.
    s.execute(delete(GameStorageEntry).where(GameStorageEntry.profile_id == profile_id))
    s.execute(delete(ScoreEntry).where(ScoreEntry.profile_id == profile_id))
    mine = select(GameRun.id).where(GameRun.profile_id == profile_id)
    s.execute(delete(RunPuzzle).where(RunPuzzle.run_id.in_(mine)))
    s.execute(delete(GameRun).where(GameRun.profile_id == profile_id))
    s.delete(row)
    s.commit()
    return out
