"""Unit tests for `POST /api/etch/v1/bundle` and `etch_proxy.post_upstream_bundle`."""

from __future__ import annotations

import json
import threading
import urllib.error
import urllib.parse
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

import pytest
from fastapi.testclient import TestClient
from strata_python.bundle import BUNDLE_MEDIA_TYPE, BundleEntry, pack_bundle, unpack_bundle

from strata_game import etch_proxy


def test_validate_bundle_paths_enforces_allowlist() -> None:
    good = [
        "/api/v1/models/car/model.glb?variant=estate",
        "/api/v1/instances/42/model.glb",
        "/api/v1/concepts/7/still.png?size=64",
        "/api/v1/sounds/best.wav?name=car&action=idle",
        "/api/v1/sounds/9.wav",
        "/api/v1/pictures/cat?format=svg",
        "/api/v1/picture?name=cat&format=png",
        "/api/v1/canopy.png?leaf=oak",
    ]
    assert etch_proxy.validate_bundle_paths(good) == good

    for bad in (
        "/api/models/3/model.glb",
        "/api/v1/pictures/cat/meta",
        "/api/v1/models/../secret/model.glb",
        "/api/v1/models/car/meta",
        "/api/v1/sounds/nope.wav",
    ):
        with pytest.raises(ValueError, match=r"Bundle path|bundle path|Invalid"):
            etch_proxy.validate_bundle_paths([bad])


def test_bundle_proxy_forwards_raw_and_normalizes_picture_defaults(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    seen_bodies: list[list[str]] = []

    class Handler(BaseHTTPRequestHandler):
        def do_POST(self) -> None:
            length = int(self.headers["Content-Length"])
            req_body = json.loads(self.rfile.read(length))
            paths: list[str] = req_body["paths"]
            seen_bodies.append(paths)
            if "/api/v1/models/error/model.glb" in paths:
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"detail":"boom"}')
                return
            if any("corrupt" in p for p in paths):
                bad = b"NOT-A-BUNDLE"
                self.send_response(200)
                self.send_header("Content-Type", BUNDLE_MEDIA_TYPE)
                self.send_header("Content-Length", str(len(bad)))
                self.end_headers()
                self.wfile.write(bad)
                return
            entries = [
                BundleEntry(
                    path=p,
                    status=200,
                    content_type="image/png" if "pictures" in p else "model/gltf-binary",
                    body=b"PNG" if "pictures" in p else b"glTF",
                    headers={"Cache-Control": "public, max-age=300"},
                )
                for p in paths
            ]
            packed = pack_bundle(entries)
            self.send_response(200)
            self.send_header("Content-Type", BUNDLE_MEDIA_TYPE)
            self.send_header("Cache-Control", "private, no-store")
            self.send_header("Content-Length", str(len(packed)))
            self.end_headers()
            self.wfile.write(packed)

        def log_message(self, format: str, *args: object) -> None:
            return

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv("GAME_ETCH_URL", f"http://127.0.0.1:{httpd.server_address[1]}")

        # 1. Pure model/sound paths pass through unchanged with zero unpack/repack.
        raw_paths = ["/api/v1/models/car/model.glb", "/api/v1/models/car/model.glb"]
        resp = client.post("/api/etch/v1/bundle", json={"paths": raw_paths})
        assert resp.status_code == 200
        assert resp.headers["content-type"] == BUNDLE_MEDIA_TYPE
        assert resp.headers["cache-control"] == "private, no-store"
        assert seen_bodies[-1] == raw_paths
        assert len(unpack_bundle(resp.content)) == 2

        # 2. Picture paths normalize legacy `.png` + missing/empty defaults and remap back to caller paths.
        mixed_paths = [
            "/api/v1/pictures/cat.png",
            "/api/v1/pictures/cat?look=&format=&background=",
            "/api/v1/pictures/dog?look=noto&format=svg&background=white",
        ]
        resp2 = client.post("/api/etch/v1/bundle", json={"paths": mixed_paths})
        assert resp2.status_code == 200
        sent = seen_bodies[-1]
        assert len(sent) == 2
        parsed_cat = urllib.parse.urlsplit(sent[0])
        assert parsed_cat.path == "/api/v1/pictures/cat"
        qs = dict(urllib.parse.parse_qsl(parsed_cat.query))
        assert qs == {"look": "child-vivid", "format": "png", "background": "transparent"}
        assert sent[1] == "/api/v1/pictures/dog?look=noto&format=svg&background=white"
        unpacked = unpack_bundle(resp2.content)
        assert [e.path for e in unpacked] == mixed_paths
        assert all(e.body == b"PNG" for e in unpacked)

        # 2b. Corrupt upstream bundle on a rewritten request maps to 502 instead of 400.
        corrupt = client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/pictures/corrupt"]})
        assert corrupt.status_code == 502
        assert corrupt.json() == {"detail": "Etch returned an invalid bundle."}

        # 3. Upstream HTTP error status and JSON detail are forwarded verbatim.
        err = client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/models/error/model.glb"]})
        assert err.status_code == 500
        assert err.json() == {"detail": "boom"}

        # 4. Disallowed paths are rejected with 400 before contacting upstream.
        before = len(seen_bodies)
        assert client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/pictures/cat/meta"]}).status_code == 400
        assert len(seen_bodies) == before
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_bundle_proxy_maps_transport_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    def raise_too_large(*_args: Any, **_kwargs: Any) -> Any:
        raise etch_proxy._UpstreamTooLargeError

    def raise_incomplete(*_args: Any, **_kwargs: Any) -> Any:
        raise etch_proxy._UpstreamIncompleteError

    def raise_url_error(*_args: Any, **_kwargs: Any) -> Any:
        raise urllib.error.URLError("down")

    for fn, expected in (
        (raise_too_large, "size limit"),
        (raise_incomplete, "incomplete"),
        (raise_url_error, "not reachable"),
    ):
        monkeypatch.setattr(urllib.request, "urlopen", fn)
        resp = etch_proxy.post_upstream_bundle(["/api/v1/models/car/model.glb"], base_url="http://127.0.0.1:1")
        assert resp.status_code == 502
        assert expected in bytes(resp.body).decode("utf-8")
