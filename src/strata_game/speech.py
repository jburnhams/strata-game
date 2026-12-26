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
MAX_CLIPS = 5000  # about 150 KB each
APP = "strata-game"  # what strata-models files the work under

_log = logging.getLogger(__name__)
_CLIP = re.compile(r"[0-9a-f]{16}")


class SpeechIn(BaseModel):
    lines: Annotated[list[Annotated[str, Field(min_length=1, max_length=200)]], Field(max_length=200)]


class SpeechOut(BaseModel):
    clips: dict[str, str]  # line -> its clip's address, for every line that has one
    making: int  # lines asked for here that have no clip yet


def speak(line: str) -> bytes:
    made = models.speak(line, APP, voice=VOICE, language=LANGUAGE, seed=0)
    return Path(str(made["path"])).read_bytes()


class Speech:
    """The clips in one folder, and the thread that makes the missing ones."""

    def __init__(self, folder: Callable[[], Path], speak: Callable[[str], bytes] = speak) -> None:
        self._folder = folder
        self._speak = speak
        self._lock = threading.Lock()
        self._wanted: dict[str, None] = {}  # in the order asked for
        self._worker: threading.Thread | None = None

    def _file(self, line: str) -> Path:
        return self._folder() / f"{hashlib.sha256(f'{VOICE}\0{LANGUAGE}\0{line}'.encode()).hexdigest()[:16]}.wav"

    def path_of(self, clip: str) -> Path:
        """The file of a clip by its name in the address."""
        path = self._folder() / f"{clip}.wav"
        if not _CLIP.fullmatch(clip) or not path.is_file():
            raise KeyError("There is no such clip.")
        return path

    def clips(self, lines: list[str]) -> SpeechOut:
        found = {line: file.stem for line in lines if (file := self._file(line)).is_file()}
        missing = [line for line in dict.fromkeys(lines) if line not in found]
        if missing:
            self._make(missing)
        return SpeechOut(clips={line: f"/api/speech/{clip}.wav" for line, clip in found.items()}, making=len(missing))

    def _make(self, lines: list[str]) -> None:
        with self._lock:
            self._wanted.update(dict.fromkeys(lines))
            if self._worker is None:
                self._worker = threading.Thread(target=self._work, name="speech", daemon=True)
                self._worker.start()

    def _next(self) -> str | None:
        with self._lock:
            line = next(iter(self._wanted), None)
            if line is None:
                self._worker = None
            return line

    def _work(self) -> None:
        while (line := self._next()) is not None:
            unreachable = False
            try:
                file = self._file(line)
                if sum(1 for _ in self._folder().glob("*.wav")) >= MAX_CLIPS:
                    raise RuntimeError(f"the folder has its {MAX_CLIPS} clips")
                wav = self._speak(line)
                file.parent.mkdir(parents=True, exist_ok=True)
                files.write_bytes_atomic(file, wav)
            except Exception as e:  # the browser says this line; it is tried again when the game next asks
                _log.warning("No clip was made for a line: %s", e)
                unreachable = isinstance(e, models.Unavailable)
            with self._lock:  # wanted until now, so asking again meanwhile does not make it twice
                if unreachable:
                    self._wanted.clear()
                else:
                    self._wanted.pop(line, None)

    def wait(self, timeout: float | None = None) -> None:
        """Until nothing is being made (for tests)."""
        worker: Any = self._worker
        if worker is not None:
            worker.join(timeout)
