"""SQLAlchemy models for player profiles, game storage (`ignifx` `StorageBackend`) and family scores.

Models stay portable (generic SQLAlchemy types) across the local SQLite fallback and shared Postgres."""

import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, MetaData, String, Text, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, MappedAsDataclass, mapped_column, relationship
from strata_python.db import NAMING_CONVENTION


class Base(MappedAsDataclass, DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class Profile(Base):
    """A privacy-safe player slot identified only by nickname and an Etch avatar slug."""

    __tablename__ = "profiles"
    __table_args__ = {"sqlite_autoincrement": True}  # noqa: RUF012 - SQLAlchemy reads it from the class

    id: Mapped[int] = mapped_column(Integer, primary_key=True, init=False)
    name: Mapped[str] = mapped_column(String(40))
    avatar: Mapped[str] = mapped_column(String(60))
    created: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True))


class GameStorageEntry(Base):
    """One opaque JSON or base64-encoded binary value saved through ignifx's `StorageBackend`."""

    __tablename__ = "game_storage"
    __table_args__ = (
        UniqueConstraint("profile_id", "game_slug", "namespace", "key"),
        {"sqlite_autoincrement": True},
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, init=False)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    game_slug: Mapped[str] = mapped_column(String(60))
    namespace: Mapped[str] = mapped_column(String(128))
    key: Mapped[str] = mapped_column(String(512))
    kind: Mapped[str] = mapped_column(String(16))
    payload: Mapped[str] = mapped_column(Text)
    updated: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True))


class ScoreEntry(Base):
    """One finished score run for a player, game, mode and pack."""

    __tablename__ = "scores"
    __table_args__ = {"sqlite_autoincrement": True}  # noqa: RUF012 - SQLAlchemy reads it from the class

    id: Mapped[int] = mapped_column(Integer, primary_key=True, init=False)
    profile_id: Mapped[int] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    game_slug: Mapped[str] = mapped_column(String(60), index=True)
    mode: Mapped[str] = mapped_column(String(40))
    pack: Mapped[str] = mapped_column(String(40))
    score: Mapped[int] = mapped_column(Integer)
    highest_tier: Mapped[int] = mapped_column(Integer)
    duration_s: Mapped[int] = mapped_column(Integer)
    created: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True))


class GameRun(Base):
    """A run of a few puzzles at one level of a game (`runs.py`). A guest's has no profile and no player."""

    __tablename__ = "game_runs"
    __table_args__ = {"sqlite_autoincrement": True}  # noqa: RUF012 - SQLAlchemy reads it from the class

    id: Mapped[int] = mapped_column(Integer, primary_key=True, init=False)
    profile_id: Mapped[int | None] = mapped_column(ForeignKey("profiles.id", ondelete="CASCADE"), index=True)
    game_slug: Mapped[str] = mapped_column(String(60), index=True)
    ladder_version: Mapped[int] = mapped_column(Integer)
    level: Mapped[int] = mapped_column(Integer)
    seed: Mapped[int] = mapped_column(Integer)
    created: Mapped[datetime.datetime] = mapped_column(DateTime(timezone=True))
    puzzles: Mapped[list["RunPuzzle"]] = relationship(order_by="RunPuzzle.position", cascade="all, delete-orphan")
    # Someone playing through another app (Flashtap), which made this id up for this game alone and keeps who it is.
    player: Mapped[str | None] = mapped_column(String(64), index=True, default=None)


class RunPuzzle(Base):
    """One puzzle of a run, kept as it was made, and how it went."""

    __tablename__ = "run_puzzles"

    run_id: Mapped[int] = mapped_column(ForeignKey("game_runs.id", ondelete="CASCADE"), primary_key=True, init=False)
    position: Mapped[int] = mapped_column(Integer, primary_key=True)
    level: Mapped[int] = mapped_column(Integer)
    back: Mapped[bool] = mapped_column(Boolean)
    puzzle: Mapped[str] = mapped_column(Text)
    tries: Mapped[int] = mapped_column(Integer, default=0)
    helped: Mapped[bool] = mapped_column(Boolean, default=False)
    done: Mapped[bool] = mapped_column(Boolean, default=False)
