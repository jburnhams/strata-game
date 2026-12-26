"""Safe reverse-proxy from `/api/etch/v1/*` to the configured upstream `strata-etch` server.

Using stdlib `urllib` avoids adding an extra runtime HTTP dependency while strictly validating
path segments so callers can never traverse outside Etch's read-only `/api/v1/` endpoints."""

import urllib.error
import urllib.parse
import urllib.request

from fastapi import Response

from strata_game import settings

_PASS_HEADERS = ("Cache-Control", "X-Etch-Sha256", "X-Etch-Sound-Id", "X-Etch-Picture-Id")


def validate_segment(value: str, label: str = "path segment") -> str:
    """Rejects empty, overly long or traversal-containing path segments before calling upstream."""
    if not value or len(value) > 120 or "/" in value or "\\" in value or ".." in value:
        raise ValueError(f"Invalid {label}.")
    if any(ord(ch) < 32 or ord(ch) == 127 for ch in value):
        raise ValueError(f"Invalid {label}.")
    return value


def fetch_upstream(path: str, params: list[tuple[str, str]], timeout_s: float = 10.0) -> Response:
    """Fetches a read-only resource from `strata-etch`, preserving media type and cache headers."""
    query = urllib.parse.urlencode(params)
    url = f"{settings.etch_url()}{path}" + (f"?{query}" if query else "")
    req = urllib.request.Request(url, method="GET")  # noqa: S310 - operator-configured Etch URL
    try:
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as upstream:  # noqa: S310 - operator-configured Etch URL
                body = upstream.read()
                media_type = upstream.headers.get_content_type()
                headers = {name: upstream.headers[name] for name in _PASS_HEADERS if upstream.headers.get(name)}
                return Response(content=body, status_code=upstream.status, media_type=media_type, headers=headers)
        except urllib.error.HTTPError as exc:
            with exc:
                body = exc.read()
                media_type = exc.headers.get_content_type() if exc.headers else "application/json"
            return Response(content=body, status_code=exc.code, media_type=media_type)
    except (urllib.error.URLError, TimeoutError, OSError):
        return Response(
            content=b'{"detail":"Etch is not reachable."}',
            status_code=502,
            media_type="application/json",
        )
