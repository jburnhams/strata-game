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

from strata_python.client import Rejected, Unavailable
from strata_python.clients.taxonomy import TaxonomyClient
from strata_python.files import write_json_atomic

from strata_game import settings
from strata_game.world_things import World

log = logging.getLogger(__name__)
SHIPPED = Path(__file__).parent / "worlds"
LOOK_AGAIN_S = 60.0
# What an answer that is not what was asked for raises when it is read: pydantic's and json's errors are ValueErrors.
UNREADABLE = (ValueError, KeyError, TypeError, AttributeError)

type Json = dict[str, Any]


class WorldSource:
    """One world's newest revision. `check` builds what the server needs from it: a revision this version of the app
    cannot build is refused, and the one before is played on."""

    def __init__(self, slug: str, check: Callable[[World], object], *, clock: Callable[[], float] = time.monotonic):
        self.slug = slug
        self.check = check
        self._clock = clock
        self._lock = threading.Lock()
        self._held: World | None = None
        self._looked: float | None = None
        self._looking = False
        self._refused = 0
        self._unkept: Json | None = None

    def _kept(self) -> Path:
        return Path(settings.SETTINGS.home()) / "worlds" / f"{self.slug}.json"

    def current(self) -> World:
        """The revision to play. Whoever asks when a look is due waits for it; the others are given the one held."""
        with self._lock:
            if self._held is None or self._looked is None:
                self._held = self._newest(self._stored())
                self._looked = self._clock()
                return self._held
            if self._looking or self._clock() - self._looked < LOOK_AGAIN_S:
                return self._held
            self._looking, held = True, self._held
        try:
            held = self._newest(held)
        finally:
            with self._lock:
                self._held, self._looked, self._looking = held, self._clock(), False
        return held

    def _stored(self) -> World:
        """The later of the copy kept from strata-taxonomy and the one that came with the app."""
        shipped = World(json.loads((SHIPPED / f"{self.slug}.json").read_text(encoding="utf-8")))
        kept = self._kept()
        if not kept.is_file():
            return shipped
        try:
            world = World(json.loads(kept.read_text(encoding="utf-8")))
            self.check(world)
        except (OSError, *UNREADABLE) as e:
            log.warning("The kept copy of %s cannot be used: %s", self.slug, e)
            return shipped
        return world if world.revision > shipped.revision else shipped

    def _newest(self, held: World) -> World:
        self._keep()
        client = TaxonomyClient(settings.taxonomy_url, timeout=5, retries=0)
        try:
            found = next((w for w in client.game_worlds() if w.slug == self.slug), None)
            # An older one is a strata-taxonomy put back from a backup: a revision never changes, so the later one stands.
            if (
                found is None
                or not found.revision
                or found.revision <= held.revision
                or found.revision == self._refused
            ):
                return held
            # Asked for by number, so a publish between the two calls cannot change what is read.
            document: Json = client.game_world(self.slug, revision=found.revision)
            if document["revision"] != found.revision:
                raise ValueError(f"asked for revision {found.revision} and was given {document['revision']}")
        except (Unavailable, Rejected, *UNREADABLE) as e:
            log.info("Playing revision %d of %s: %s", held.revision, self.slug, e)
            return held
        try:
            world = World(document)
            self.check(world)
        except UNREADABLE as e:
            self._refused = found.revision
            log.warning("Revision %d of %s cannot be built here: %s", self._refused, self.slug, e)
            return held
        self._unkept = document
        self._keep()
        return world

    def _keep(self) -> None:
        """Save the revision last read, and try again at the next look if it cannot be: it is played either way."""
        if self._unkept is None:
            return
        try:
            write_json_atomic(self._kept(), self._unkept)
        except OSError as e:
            log.warning("The copy of %s could not be kept: %s", self.slug, e)
        else:
            self._unkept = None
