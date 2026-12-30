"""Which copy of a made-up world this server plays: strata-taxonomy's newest published revision, whenever it can be had.

A published revision never changes, so one that has been read is kept in the settings home and played when strata-taxonomy
does not answer; the copy in `worlds/` is for a server that has never reached it, and for the tests. It is what
strata-taxonomy published, never edited here: change the world there and publish it."""

import json
import logging
import threading
import time
from collections.abc import Callable
from pathlib import Path
from typing import Any

from pydantic import ValidationError
from strata_python.client import Rejected, Unavailable
from strata_python.clients.taxonomy import TaxonomyClient
from strata_python.files import write_json_atomic

from strata_game import settings
from strata_game.world_things import World

log = logging.getLogger(__name__)
SHIPPED = Path(__file__).parent / "worlds"
LOOK_AGAIN_S = 60.0

type Json = dict[str, Any]


class WorldSource:
    """One world's newest revision. `check` builds what the server needs from it: a revision this version of the app
    cannot build is refused, and the one before is played on."""

    def __init__(self, slug: str, check: Callable[[World], object], *, clock: Callable[[], float] = time.monotonic):
        self.slug = slug
        self._check = check
        self._clock = clock
        self._lock = threading.Lock()
        self._held: World | None = None
        self._looked: float | None = None
        self._refused = 0

    def _kept(self) -> Path:
        return Path(settings.SETTINGS.home()) / "worlds" / f"{self.slug}.json"

    def current(self) -> World:
        with self._lock:
            held = self._held or self._stored()
            now = self._clock()
            if self._looked is None or now - self._looked >= LOOK_AGAIN_S:
                held = self._newest(held)
                self._looked = self._clock()
            self._held = held
            return held

    def _stored(self) -> World:
        """The later of the copy kept from strata-taxonomy and the one that came with the app."""
        shipped = World(json.loads((SHIPPED / f"{self.slug}.json").read_text(encoding="utf-8")))
        kept = self._kept()
        if not kept.is_file():
            return shipped
        try:
            world = World(json.loads(kept.read_text(encoding="utf-8")))
            self._check(world)
        except (OSError, ValueError, KeyError) as e:  # pydantic's and json's errors are ValueErrors
            log.warning("The kept copy of %s cannot be used: %s", self.slug, e)
            return shipped
        return world if world.revision > shipped.revision else shipped

    def _newest(self, held: World) -> World:
        client = TaxonomyClient(settings.taxonomy_url, timeout=5, retries=0)
        try:
            found = next((w for w in client.game_worlds() if w.slug == self.slug), None)
            if found is None or found.revision in (None, held.revision, self._refused):
                return held
            # Asked for by number, so a publish between the two calls cannot change what is read.
            document: Json = client.game_world(self.slug, revision=found.revision)
        except (Unavailable, Rejected) as e:
            log.info("Playing revision %d of %s: %s", held.revision, self.slug, e)
            return held
        try:
            world = World(document)
            self._check(world)
        except (ValidationError, ValueError, KeyError) as e:
            self._refused = found.revision or 0
            log.warning("Revision %d of %s cannot be built here: %s", self._refused, self.slug, e)
            return held
        write_json_atomic(self._kept(), document)
        return world
