"""User settings: one JSON file, `~/.game/settings.json` (moved with `GAME_HOME`).

`GAME_ETCH_URL` and `GAME_DEFAULT_LOOK` override the file for tests and one-off runs."""

from strata_python.settings import Setting, Settings, non_empty

SETTINGS = Settings(
    "game",
    [
        Setting("etch_url", default="http://127.0.0.1:8376", normalise=non_empty),
        Setting("default_look", default="child-vivid", normalise=non_empty),
    ],
)


def etch_url() -> str:
    """Base URL of the upstream strata-etch server."""
    return SETTINGS.get("etch_url").rstrip("/")


def default_look() -> str:
    """Default Etch visual look used for game sprites and avatars."""
    return SETTINGS.get("default_look")
