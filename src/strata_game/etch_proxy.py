"""Safe read-only reverse-proxy helpers to configured upstream `strata-etch` and `strata-taxonomy` servers.

Using stdlib `urllib` avoids adding an extra runtime HTTP dependency while strictly validating
path segments so callers can never traverse outside allowed read-only `/api/v1/` endpoints."""

import http.client
import json
import math
import re
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Sequence
from typing import Protocol

from fastapi import Response
from strata_python.bundle import (
    BUNDLE_MEDIA_TYPE,
    BundleEntry,
    pack_bundle,
    unpack_bundle,
    validate_bundle_path,
)

from strata_game import settings

_PASS_HEADERS = ("Cache-Control", "X-Etch-Sha256", "X-Etch-Sound-Id", "X-Etch-Picture-Id")
MAX_UPSTREAM_BYTES = 32 * 1024 * 1024
MAX_BUNDLE_BYTES = 128 * 1024 * 1024
_CHUNK_BYTES = 64 * 1024

_BUNDLEABLE_PATTERNS: tuple[re.Pattern[str], ...] = (
    re.compile(r"^/api/v1/models/[^/]+/(model\.glb|still\.png)$"),
    re.compile(r"^/api/v1/instances/\d+/(model\.glb|still\.png)$"),
    re.compile(r"^/api/v1/concepts/\d+/(model\.glb|still\.png)$"),
    re.compile(r"^/api/v1/sounds/(best|\d+)\.wav$"),
    re.compile(r"^/api/v1/pictures/.+$"),
    re.compile(r"^/api/v1/picture$"),
    re.compile(r"^/api/v1/canopy\.png$"),
)


class _Readable(Protocol):
    def read(self, size: int = -1, /) -> bytes: ...


class _HeaderLookup(Protocol):
    def get(self, name: str, /) -> object: ...


class _UpstreamTooLargeError(Exception):
    """Raised when an upstream response body exceeds `MAX_UPSTREAM_BYTES`."""


class _UpstreamIncompleteError(Exception):
    """Raised when an upstream fixed-length response hits EOF before its declared `Content-Length`."""


def _expected_content_length(headers: _HeaderLookup | None) -> int | None:
    """Returns a non-negative declared `Content-Length` when transfer encoding is not chunked."""
    if not headers or headers.get("Transfer-Encoding"):
        return None
    raw = headers.get("Content-Length")
    if raw is None:
        return None
    try:
        value = int(str(raw).strip())
    except ValueError:
        return None
    return value if value >= 0 else None


def _read_bounded(stream: _Readable, limit: int | None = None, *, expected_length: int | None = None) -> bytes:
    """Reads an upstream stream in chunks, enforcing `limit` and declared `expected_length`."""
    cap = MAX_UPSTREAM_BYTES if limit is None else limit
    if expected_length is not None and expected_length > cap:
        raise _UpstreamTooLargeError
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
    # Sized reads on HTTPResponse return b"" on premature EOF instead of raising IncompleteRead.
    if expected_length is not None and total < expected_length:
        raise _UpstreamIncompleteError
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
                body = _read_bounded(upstream, expected_length=_expected_content_length(upstream.headers))
                media_type = upstream.headers.get_content_type()
                headers = {name: upstream.headers[name] for name in pass_headers if upstream.headers.get(name)}
                return Response(content=body, status_code=upstream.status, media_type=media_type, headers=headers)
        except urllib.error.HTTPError as exc:
            with exc:
                body = _read_bounded(exc, expected_length=_expected_content_length(exc.headers))
                media_type = exc.headers.get_content_type() if exc.headers else "application/json"
            return Response(content=body, status_code=exc.code, media_type=media_type)
    except _UpstreamTooLargeError:
        return Response(
            content=f'{{"detail":"{service_name} response exceeded size limit."}}'.encode(),
            status_code=502,
            media_type="application/json",
        )
    except (_UpstreamIncompleteError, http.client.IncompleteRead):
        return Response(
            content=f'{{"detail":"{service_name} returned an incomplete response."}}'.encode(),
            status_code=502,
            media_type="application/json",
        )
    except (urllib.error.URLError, http.client.HTTPException, TimeoutError, OSError):
        return Response(
            content=f'{{"detail":"{service_name} is not reachable."}}'.encode(),
            status_code=502,
            media_type="application/json",
        )


_CANOPY_BOOL_VALUES = frozenset({"true", "false", "1", "0", "yes", "no"})


def _validate_canopy_query(query: str) -> None:
    """Enforce the same allowlist on `/api/v1/canopy.png` query parameters as `proxy_etch_canopy`."""
    leaves: list[str] = []
    seen_normals = False
    seen_light = False
    for key, value in urllib.parse.parse_qsl(query, keep_blank_values=True):
        if key == "leaf":
            leaves.append(validate_segment(value, "leaf name"))
        elif key == "normals":
            if seen_normals or value.lower() not in _CANOPY_BOOL_VALUES:
                raise ValueError(f"Invalid canopy normals parameter: {value!r}")
            seen_normals = True
        elif key == "light":
            if seen_light:
                raise ValueError("Duplicate canopy light parameter.")
            try:
                light = float(value)
            except ValueError as exc:
                raise ValueError(f"Invalid canopy light parameter: {value!r}") from exc
            if not math.isfinite(light) or not (0.25 <= light <= 4.0):
                raise ValueError(f"Invalid canopy light parameter: {value!r}")
            seen_light = True
        else:
            raise ValueError(f"Canopy query parameter is not allowed: {key!r}")
    if not (1 <= len(leaves) <= 8):
        raise ValueError("Canopy requests require between 1 and 8 leaf names.")


def validate_bundle_paths(paths: Sequence[str]) -> list[str]:
    """Validate every bundle path against `validate_bundle_path` and the read-only binary `/api/v1/` allowlist."""
    validated: list[str] = []
    for raw in paths:
        clean = validate_bundle_path(raw)
        parts = urllib.parse.urlsplit(clean)
        pathname = parts.path
        if pathname.startswith("/api/v1/pictures/") and pathname.endswith("/meta"):
            raise ValueError(f"Bundle path is not allowed: {clean}")
        if not any(pattern.match(pathname) for pattern in _BUNDLEABLE_PATTERNS):
            raise ValueError(f"Bundle path is not allowed: {clean}")
        if pathname == "/api/v1/canopy.png":
            _validate_canopy_query(parts.query)
        validated.append(clean)
    return validated


def _normalize_picture_path(path: str) -> str:
    """Apply `strata-game`'s picture defaults (`default_look`, `format=png`, `background=transparent`, legacy `.png` strip)."""
    parts = urllib.parse.urlsplit(path)
    if not parts.path.startswith("/api/v1/pictures/"):
        return path
    pathname = parts.path.removesuffix(".png")
    raw_pairs = urllib.parse.parse_qsl(parts.query, keep_blank_values=True)
    defaults = {"look": settings.default_look(), "format": "png", "background": "transparent"}
    pairs = [(k, v) for k, v in raw_pairs if k not in defaults or v]
    keys = {k for k, _ in pairs}
    changed = pathname != parts.path or len(pairs) != len(raw_pairs)
    for key, value in defaults.items():
        if key not in keys:
            pairs.append((key, value))
            changed = True
    if not changed:
        return path
    return f"{pathname}?{urllib.parse.urlencode(pairs)}"


def post_upstream_bundle(
    paths: Sequence[str],
    *,
    base_url: str | None = None,
    timeout_s: float = 60.0,
) -> Response:
    """Forward a read-only binary bundle request to Etch `POST /api/v1/bundle`, normalizing picture defaults."""
    validated = validate_bundle_paths(paths)
    upstream_to_originals: dict[str, list[str]] = {}
    rewritten = False
    for original in validated:
        upstream_path = _normalize_picture_path(original)
        if upstream_path != original:
            rewritten = True
        upstream_to_originals.setdefault(upstream_path, []).append(original)

    upstream_paths = list(upstream_to_originals.keys()) if rewritten else validated
    root = (base_url if base_url is not None else settings.etch_url()).rstrip("/")
    payload = json.dumps({"paths": upstream_paths}).encode("utf-8")
    req = urllib.request.Request(  # noqa: S310 - operator-configured upstream URL
        f"{root}/api/v1/bundle",
        data=payload,
        method="POST",
        headers={"Content-Type": "application/json", "Accept": BUNDLE_MEDIA_TYPE},
    )
    try:
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as upstream:  # noqa: S310 - operator-configured upstream URL
                body = _read_bounded(
                    upstream,
                    limit=MAX_BUNDLE_BYTES,
                    expected_length=_expected_content_length(upstream.headers),
                )
                media_type = upstream.headers.get_content_type()
                headers = (
                    {"Cache-Control": upstream.headers["Cache-Control"]}
                    if upstream.headers.get("Cache-Control")
                    else {}
                )
                if upstream.status == 200 and media_type == BUNDLE_MEDIA_TYPE:
                    try:
                        items = unpack_bundle(body, max_bytes=MAX_BUNDLE_BYTES)
                    except ValueError:
                        return Response(
                            content=b'{"detail":"Etch returned an invalid bundle."}',
                            status_code=502,
                            media_type="application/json",
                        )
                    if rewritten:
                        remapped: list[BundleEntry] = []
                        for item in items:
                            for orig in upstream_to_originals.get(item.path, [item.path]):
                                remapped.append(
                                    BundleEntry(
                                        path=orig,
                                        status=item.status,
                                        content_type=item.content_type,
                                        body=item.body,
                                        headers=item.headers,
                                    )
                                )
                        try:
                            body = pack_bundle(remapped, max_bytes=MAX_BUNDLE_BYTES)
                        except ValueError:
                            return Response(
                                content=b'{"detail":"Etch response exceeded size limit."}',
                                status_code=502,
                                media_type="application/json",
                            )
                return Response(content=body, status_code=upstream.status, media_type=media_type, headers=headers)
        except urllib.error.HTTPError as exc:
            with exc:
                body = _read_bounded(
                    exc,
                    limit=MAX_BUNDLE_BYTES,
                    expected_length=_expected_content_length(exc.headers),
                )
                media_type = exc.headers.get_content_type() if exc.headers else "application/json"
            return Response(content=body, status_code=exc.code, media_type=media_type)
    except _UpstreamTooLargeError:
        return Response(
            content=b'{"detail":"Etch response exceeded size limit."}',
            status_code=502,
            media_type="application/json",
        )
    except (_UpstreamIncompleteError, http.client.IncompleteRead):
        return Response(
            content=b'{"detail":"Etch returned an incomplete response."}',
            status_code=502,
            media_type="application/json",
        )
    except (urllib.error.URLError, http.client.HTTPException, TimeoutError, OSError):
        return Response(
            content=b'{"detail":"Etch is not reachable."}',
            status_code=502,
            media_type="application/json",
        )
