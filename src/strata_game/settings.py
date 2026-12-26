"""User settings: one JSON file, `~/.game/settings.json` (moved with `GAME_HOME`).

`GAME_DEFAULT_LOOK` overrides the file setting. `GAME_ETCH_URL` and `GAME_TAXONOMY_URL` are operator-only environment
configuration so browser settings cannot redirect server-side proxy requests."""

import os

from strata_python.settings import Setting, Settings, non_empty

DEFAULT_ETCH_URL = "http://127.0.0.1:8376"
DEFAULT_TAXONOMY_URL = "http://127.0.0.1:8378"

SETTINGS = Settings(
    "game",
    [
        Setting("default_look", default="child-vivid", normalise=non_empty),
    ],
)


def etch_url() -> str:
    """Operator-configured base URL of the upstream strata-etch server."""
    raw = os.environ.get("GAME_ETCH_URL", DEFAULT_ETCH_URL).strip()
    return (raw or DEFAULT_ETCH_URL).rstrip("/")


def taxonomy_url() -> str:
    """Operator-configured base URL of the upstream strata-taxonomy server."""
    raw = os.environ.get("GAME_TAXONOMY_URL", DEFAULT_TAXONOMY_URL).strip()
    return (raw or DEFAULT_TAXONOMY_URL).rstrip("/")


def default_look() -> str:
    """Default Etch visual look used for game sprites and avatars."""
    return SETTINGS.get("default_look")
