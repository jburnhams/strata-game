"""App-specific numbers added to strata-python's `GET /api/system` response."""

import contextlib
import os

from strata_python.contracts import ApiModel


class AppNumbers(ApiModel):
    """The app's own fields in `GET /api/system`."""

    profiles: int
    scores: int
    runs: int
    storage_entries: int
    home_bytes: int


def folder_bytes(path: str) -> int:
    """Total size of files under `path` (missing or unreadable entries are skipped)."""
    total = 0
    for root, _dirs, files in os.walk(path):
        for name in files:
            with contextlib.suppress(OSError):
                total += os.path.getsize(os.path.join(root, name))
    return total
