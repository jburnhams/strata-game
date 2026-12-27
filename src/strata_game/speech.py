"""What games say aloud, in the voice Flashtap has: each line is made once by strata-models' `speak` role and kept.

A game sends the lines it can say when it opens (`POST /api/speech`) and gets the clips there are. Lines with none are
made in the background, one at a time, and are there the next time the game asks; until then the browser's own voice
says them. So a game's words are written in one place, its own code, and nothing has to be run by hand.

A clip is named by a hash of its line and voice. When strata-models changes its voice model, delete the folder and
they are made again."""

import hashlib
import logging
import re
import threading
from collections.abc import Callable
from pathlib import Path
from typing import Annotated, Any

from pydantic import BaseModel, Field
from strata_python import files
from strata_python.clients import models

VOICE = "bf_emma"  # Flashtap's (`flashtap.voice`), so a child hears one voice in both
LANGUAGE = "en-gb"
PART_EDGE = 0.02  # tight silence trim for stitched phrase chunks
MAX_CLIPS = 5000  # about 150 KB each
APP = "strata-game"  # what strata-models files the work under

_log = logging.getLogger(__name__)
_CLIP = re.compile(r"[0-9a-f]{16}")

LineText = Annotated[str, Field(min_length=1, max_length=200)]


class SpeechIn(BaseModel):
    lines: Annotated[list[LineText], Field(max_length=1000)] = []
    parts: Annotated[list[LineText], Field(max_length=1000)] = []


class SpeechOut(BaseModel):
    clips: dict[str, str]  # line -> its clip's address, for every line that has one
    making: int  # lines asked for here that have no clip yet


def speak(line: str, edge: float | None = None) -> bytes:
    if edge is None:
        made = models.speak(line, APP, voice=VOICE, language=LANGUAGE, seed=0)
    else:
        made = models.speak(line, APP, voice=VOICE, language=LANGUAGE, seed=0, edge=edge)
    return Path(str(made["path"])).read_bytes()


def _speak_part(line: str, edge: float) -> bytes:
    return speak(line, edge=edge)


_default_speak = speak


class Speech:
    """The clips in one folder, and the thread that makes the missing ones."""

    def __init__(
        self,
        folder: Callable[[], Path],
        speak: Callable[[str], bytes] = speak,
        speak_part: Callable[[str, float], bytes] | None = None,
    ) -> None:
        self._folder = folder
        self._speak = speak
        self._speak_part = speak_part if speak_part is not None else (_speak_part if speak is _default_speak else None)
        self._lock = threading.Lock()
        self._wanted: dict[tuple[str, float | None], None] = {}  # in the order asked for
        self._worker: threading.Thread | None = None

    def _file(self, line: str, edge: float | None = None) -> Path:
        raw = f"{VOICE}\0{LANGUAGE}\0{line}" if edge is None else f"{VOICE}\0{LANGUAGE}\0{edge}\0{line}"
        return self._folder() / f"{hashlib.sha256(raw.encode()).hexdigest()[:16]}.wav"

    def path_of(self, clip: str) -> Path:
        """The file of a clip by its name in the address."""
        path = self._folder() / f"{clip}.wav"
        if not _CLIP.fullmatch(clip) or not path.is_file():
            raise KeyError("There is no such clip.")
        return path

    def clips(self, lines: list[str], parts: list[str] | None = None) -> SpeechOut:
        whole = list(dict.fromkeys(lines))
        whole_set = set(whole)
        chunks = [part for part in dict.fromkeys(parts or ()) if part not in whole_set]
        entries: list[tuple[str, float | None]] = [(line, None) for line in whole]
        entries.extend((part, PART_EDGE) for part in chunks)
        found: dict[str, str] = {}
        missing: list[tuple[str, float | None]] = []
        for line, edge in entries:
            file = self._file(line, edge)
            if file.is_file():
                found[line] = file.stem
            else:
                missing.append((line, edge))
        if missing:
            self._make(missing)
        return SpeechOut(clips={line: f"/api/speech/{clip}.wav" for line, clip in found.items()}, making=len(missing))

    def _make(self, entries: list[tuple[str, float | None]]) -> None:
        with self._lock:
            # One may have been finished since the caller looked. A clip is written before its line stops being wanted.
            self._wanted.update(dict.fromkeys(entry for entry in entries if not self._file(*entry).is_file()))
            if self._wanted and self._worker is None:
                self._worker = threading.Thread(target=self._work, name="speech", daemon=True)
                self._worker.start()

    def _next(self) -> tuple[str, float | None] | None:
        with self._lock:
            entry = next(iter(self._wanted), None)
            if entry is None:
                self._worker = None
            return entry

    def _call_speak(self, line: str, edge: float | None) -> bytes:
        if edge is not None and self._speak_part is not None:
            return self._speak_part(line, edge)
        return self._speak(line)

    def _work(self) -> None:
        while (entry := self._next()) is not None:
            line, edge = entry
            unreachable = False
            try:
                file = self._file(line, edge)
                if sum(1 for _ in self._folder().glob("*.wav")) >= MAX_CLIPS:
                    raise RuntimeError(f"the folder has its {MAX_CLIPS} clips")
                wav = self._call_speak(line, edge)
                file.parent.mkdir(parents=True, exist_ok=True)
                files.write_bytes_atomic(file, wav)
            except Exception as e:  # the browser says this line; it is tried again when the game next asks
                _log.warning("No clip was made for a line: %s", e)
                unreachable = isinstance(e, models.Unavailable)
            with self._lock:  # wanted until now, so asking again meanwhile does not make it twice
                if unreachable:
                    self._wanted.clear()
                else:
                    self._wanted.pop(entry, None)

    def wait(self, timeout: float | None = None) -> None:
        """Until nothing is being made (for tests)."""
        worker: Any = self._worker
        if worker is not None:
            worker.join(timeout)
