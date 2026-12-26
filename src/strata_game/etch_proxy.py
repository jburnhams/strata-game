"""Safe read-only reverse-proxy helpers to configured upstream `strata-etch` and `strata-taxonomy` servers.

Using stdlib `urllib` avoids adding an extra runtime HTTP dependency while strictly validating
path segments so callers can never traverse outside allowed read-only `/api/v1/` endpoints."""

import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Sequence
from typing import Protocol

from fastapi import Response

from strata_game import settings

_PASS_HEADERS = ("Cache-Control", "X-Etch-Sha256", "X-Etch-Sound-Id", "X-Etch-Picture-Id")
MAX_UPSTREAM_BYTES = 32 * 1024 * 1024
_CHUNK_BYTES = 64 * 1024


class _Readable(Protocol):
    def read(self, size: int = -1, /) -> bytes: ...


class _UpstreamTooLargeError(Exception):
    """Raised when an upstream response body exceeds `MAX_UPSTREAM_BYTES`."""


def _read_bounded(stream: _Readable, limit: int | None = None) -> bytes:
    """Reads an upstream stream in chunks and raises if total length exceeds `limit`."""
    cap = MAX_UPSTREAM_BYTES if limit is None else limit
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = stream.read(_CHUNK_BYTES)
        if not chunk:
            break
        total += len(chunk)
        if total > cap:
            raise _UpstreamTooLargeError
        chunks.append(chunk)
    return b"".join(chunks)


def validate_segment(value: str, label: str = "path segment") -> str:
    """Rejects empty, overly long or traversal-containing path segments before calling upstream."""
    if not value or len(value) > 120 or "/" in value or "\\" in value or ".." in value:
        raise ValueError(f"Invalid {label}.")
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
        raise ValueError(f"Invalid {label}.")
    return value


def fetch_upstream(
    path: str,
    params: Sequence[tuple[str, str]],
    *,
    base_url: str | None = None,
    pass_headers: Sequence[str] = _PASS_HEADERS,
    service_name: str = "Etch",
    timeout_s: float = 10.0,
) -> Response:
    """Fetches a read-only resource from an upstream service, preserving media type and selected cache headers."""
    root = (base_url if base_url is not None else settings.etch_url()).rstrip("/")
    query = urllib.parse.urlencode(params)
    url = f"{root}{path}" + (f"?{query}" if query else "")
    req = urllib.request.Request(url, method="GET")  # noqa: S310 - operator-configured upstream URL
    try:
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as upstream:  # noqa: S310 - operator-configured upstream URL
                body = _read_bounded(upstream)
                media_type = upstream.headers.get_content_type()
                headers = {name: upstream.headers[name] for name in pass_headers if upstream.headers.get(name)}
                return Response(content=body, status_code=upstream.status, media_type=media_type, headers=headers)
        except urllib.error.HTTPError as exc:
            with exc:
                body = _read_bounded(exc)
                media_type = exc.headers.get_content_type() if exc.headers else "application/json"
            return Response(content=body, status_code=exc.code, media_type=media_type)
    except _UpstreamTooLargeError:
        return Response(
            content=f'{{"detail":"{service_name} response exceeded size limit."}}'.encode(),
            status_code=502,
            media_type="application/json",
        )
    except (urllib.error.URLError, TimeoutError, OSError):
        return Response(
            content=f'{{"detail":"{service_name} is not reachable."}}'.encode(),
            status_code=502,
            media_type="application/json",
        )
