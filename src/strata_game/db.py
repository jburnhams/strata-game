"""Where player profiles, game saves and scores live.

`STRATA_DB_URL` or `STRATA_GAME_DATABASE_URL` names a database (shared Postgres in deployment);
otherwise a SQLite file in `~/.game/game.db` (moved with `GAME_HOME`)."""

from collections.abc import Generator
from contextlib import contextmanager

from sqlalchemy.orm import Session
from strata_python.db import Project, local_url

from strata_game import settings

PROJECT = Project.load(__file__)


def default_url() -> str:
    """The SQLite fallback URL, read when needed so test overrides of `GAME_HOME` apply."""
    return local_url(settings.SETTINGS)


@contextmanager
def session() -> Generator[Session]:
    """A session on the migrated database for one CLI command."""
    engine = PROJECT.open(default=default_url())
    try:
        with Session(engine) as s:
            yield s
    finally:
        engine.dispose()
