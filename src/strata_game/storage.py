"""Database-backed key/value store matching `strata-react/game`'s `createHttpStorageBackend`."""

import base64
import binascii
import datetime
from typing import Literal

from pydantic import ConfigDict, Field
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session
from strata_python.contracts import ApiModel

from strata_game.models import GameStorageEntry, Profile

MAX_SLUG = 60
MAX_NAMESPACE = 128
MAX_KEY = 512

StorageKind = Literal["json", "bytes"]


class StorageValueIn(ApiModel):
    """Wire shape written by `createHttpStorageBackend`."""

    model_config = ConfigDict(populate_by_name=True)

    kind: StorageKind
    json_text: str | None = Field(default=None, alias="json")
    bytes_base64: str | None = None


class StorageValueOut(ApiModel):
    """Wire shape read back by `createHttpStorageBackend`."""

    model_config = ConfigDict(populate_by_name=True)

    kind: StorageKind
    json_text: str | None = Field(default=None, alias="json")
    bytes_base64: str | None = None


class StorageKeysOut(ApiModel):
    """Sorted keys inside one `(profile, game, namespace)` scope."""

    keys: list[str]


def _ensure_profile(s: Session, profile_id: int) -> None:
    if s.get(Profile, profile_id) is None:
        raise KeyError(f"There is no profile {profile_id}.")


def decode_segment(value: str) -> str:
    """Invert `strata-react/game`'s reversible `~` prefix for `.`, `..` and `~`-prefixed URL segments."""
    if value in {"~.", "~.."} or value.startswith("~~"):
        return value[1:]
    return value


def _clean_scope(game_slug: str, namespace: str) -> tuple[str, str]:
    slug = game_slug.strip()
    if not slug or len(slug) > MAX_SLUG:
        raise ValueError(f"Game slug must be 1 to {MAX_SLUG} characters.")
    if not namespace or len(namespace) > MAX_NAMESPACE:
        raise ValueError(f"Storage namespace must be 1 to {MAX_NAMESPACE} characters.")
    return slug, namespace


def _clean_key(key: str) -> str:
    if not key or len(key) > MAX_KEY:
        raise ValueError(f"Storage key must be 1 to {MAX_KEY} characters.")
    return key


def _payload_of(value: StorageValueIn) -> str:
    if value.kind == "json":
        if not value.json_text:
            raise ValueError("JSON storage values must include a non-empty 'json' string.")
        return value.json_text
    if value.bytes_base64 is None:
        raise ValueError("Binary storage values must include 'bytes_base64'.")
    try:
        base64.b64decode(value.bytes_base64, validate=True)
    except (binascii.Error, ValueError) as exc:
        raise ValueError("bytes_base64 is not valid base64 data.") from exc
    return value.bytes_base64


def count(s: Session) -> int:
    return int(s.scalar(select(func.count(GameStorageEntry.id))) or 0)


def list_keys(s: Session, profile_id: int, game_slug: str, namespace: str, prefix: str | None = None) -> StorageKeysOut:
    _ensure_profile(s, profile_id)
    slug, ns = _clean_scope(game_slug, namespace)
    rows = s.scalars(
        select(GameStorageEntry.key).where(
            GameStorageEntry.profile_id == profile_id,
            GameStorageEntry.game_slug == slug,
            GameStorageEntry.namespace == ns,
        )
    ).all()
    filtered = [k for k in rows if prefix is None or k.startswith(prefix)]
    filtered.sort()
    return StorageKeysOut(keys=filtered)


def get_value(s: Session, profile_id: int, game_slug: str, namespace: str, key: str) -> StorageValueOut:
    _ensure_profile(s, profile_id)
    slug, ns = _clean_scope(game_slug, namespace)
    clean_key = _clean_key(key)
    row = s.scalar(
        select(GameStorageEntry).where(
            GameStorageEntry.profile_id == profile_id,
            GameStorageEntry.game_slug == slug,
            GameStorageEntry.namespace == ns,
            GameStorageEntry.key == clean_key,
        )
    )
    if row is None:
        raise KeyError(f"No storage value for '{clean_key}'.")
    if row.kind == "json":
        return StorageValueOut.model_validate({"kind": "json", "json": row.payload})
    return StorageValueOut(kind="bytes", bytes_base64=row.payload)


def set_value(s: Session, profile_id: int, game_slug: str, namespace: str, key: str, value: StorageValueIn) -> None:
    _ensure_profile(s, profile_id)
    slug, ns = _clean_scope(game_slug, namespace)
    clean_key = _clean_key(key)
    payload = _payload_of(value)
    now = datetime.datetime.now(datetime.UTC)
    existing = s.scalar(
        select(GameStorageEntry).where(
            GameStorageEntry.profile_id == profile_id,
            GameStorageEntry.game_slug == slug,
            GameStorageEntry.namespace == ns,
            GameStorageEntry.key == clean_key,
        )
    )
    if existing is None:
        s.add(
            GameStorageEntry(
                profile_id=profile_id,
                game_slug=slug,
                namespace=ns,
                key=clean_key,
                kind=value.kind,
                payload=payload,
                updated=now,
            )
        )
        try:
            s.commit()
            return
        except IntegrityError:
            s.rollback()
            existing = s.scalar(
                select(GameStorageEntry).where(
                    GameStorageEntry.profile_id == profile_id,
                    GameStorageEntry.game_slug == slug,
                    GameStorageEntry.namespace == ns,
                    GameStorageEntry.key == clean_key,
                )
            )
            if existing is None:
                raise
    existing.kind = value.kind
    existing.payload = payload
    existing.updated = now
    s.commit()


def delete_value(s: Session, profile_id: int, game_slug: str, namespace: str, key: str) -> None:
    _ensure_profile(s, profile_id)
    slug, ns = _clean_scope(game_slug, namespace)
    clean_key = _clean_key(key)
    s.execute(
        delete(GameStorageEntry).where(
            GameStorageEntry.profile_id == profile_id,
            GameStorageEntry.game_slug == slug,
            GameStorageEntry.namespace == ns,
            GameStorageEntry.key == clean_key,
        )
    )
    s.commit()


def clear_namespace(s: Session, profile_id: int, game_slug: str, namespace: str) -> None:
    _ensure_profile(s, profile_id)
    slug, ns = _clean_scope(game_slug, namespace)
    s.execute(
        delete(GameStorageEntry).where(
            GameStorageEntry.profile_id == profile_id,
            GameStorageEntry.game_slug == slug,
            GameStorageEntry.namespace == ns,
        )
    )
    s.commit()
