"""Unit tests for `POST /api/etch/v1/bundle` and `etch_proxy.post_upstream_bundle`."""

from __future__ import annotations

import email.message
import io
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
        "/api/v1/models/cake/model.glb?colour.sponge=%23e8c48d&colour.icing=%23ff5500",
        "/api/v1/instances/42/model.glb",
        "/api/v1/concepts/7/still.png?size=64",
        "/api/v1/sounds/best.wav?name=car&action=idle",
        "/api/v1/sounds/9.wav",
        "/api/v1/pictures/cat?format=svg",
        "/api/v1/picture?name=cat&format=png",
        "/api/v1/canopy.png?leaf=oak",
        "/api/v1/canopy.png?leaf=oak&leaf=birch&normals=true&light=1.5",
        "/api/v1/canopy.png?leaf=oak&normals=1",
        "/api/v1/canopy.png?leaf=oak&normals=0",
        "/api/v1/canopy.png?leaf=oak&normals=yes",
        "/api/v1/canopy.png?leaf=oak&normals=no",
    ]
    assert etch_proxy.validate_bundle_paths(good) == good

    for bad in (
        "/api/models/3/model.glb",
        "/api/v1/pictures/cat/meta",
        "/api/v1/models/../secret/model.glb",
        "/api/v1/models/car/meta",
        "/api/v1/sounds/nope.wav",
        "/api/v1/canopy.png",
        "/api/v1/canopy.png?leaf=oak&size=512",
        "/api/v1/canopy.png?leaf=oak&across=8",
        "/api/v1/canopy.png?leaf=oak&layers=4",
        "/api/v1/canopy.png?leaf=oak&seed=7",
        "/api/v1/canopy.png?leaf=../secret",
        "/api/v1/canopy.png?" + "&".join(f"leaf=l{i}" for i in range(9)),
        "/api/v1/canopy.png?leaf=oak&normals=maybe",
        "/api/v1/canopy.png?leaf=oak&normals=true&normals=false",
        "/api/v1/canopy.png?leaf=oak&light=0.1",
        "/api/v1/canopy.png?leaf=oak&light=99",
        "/api/v1/canopy.png?leaf=oak&light=nan",
        "/api/v1/canopy.png?leaf=oak&light=1&light=2",
    ):
        with pytest.raises(ValueError, match=r"Bundle path|bundle path|Invalid|Canopy|Duplicate"):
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
                    body=(b"P" * 40) if "aliasbig" in p else (b"PNG" if "pictures" in p else b"glTF"),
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

        # 1. Pure model/sound paths (including encoded hex colours) pass through unchanged.
        raw_paths = [
            "/api/v1/models/cake/model.glb?colour.sponge=%23e8c48d&colour.icing=%23ff5500",
            "/api/v1/models/car/model.glb",
        ]
        resp = client.post("/api/etch/v1/bundle", json={"paths": raw_paths})
        assert resp.status_code == 200
        assert resp.headers["content-type"] == BUNDLE_MEDIA_TYPE
        assert resp.headers["cache-control"] == "private, no-store"
        assert seen_bodies[-1] == raw_paths
        assert [e.path for e in unpack_bundle(resp.content)] == raw_paths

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

        # 2b. Corrupt upstream bundle maps to 502 on BOTH rewritten and unchanged paths.
        for bad_bundle_path in ("/api/v1/pictures/corrupt", "/api/v1/models/corrupt/model.glb"):
            corrupt = client.post("/api/etch/v1/bundle", json={"paths": [bad_bundle_path]})
            assert corrupt.status_code == 502
            assert corrupt.json() == {"detail": "Etch returned an invalid bundle."}

        # 2c. Alias expansion crossing MAX_BUNDLE_BYTES maps to 502 instead of 400.
        monkeypatch.setattr(etch_proxy, "MAX_BUNDLE_BYTES", 300)
        aliased = client.post(
            "/api/etch/v1/bundle",
            json={"paths": ["/api/v1/pictures/aliasbig.png", "/api/v1/pictures/aliasbig"]},
        )
        assert aliased.status_code == 502
        assert aliased.json() == {"detail": "Etch response exceeded size limit."}
        monkeypatch.setattr(etch_proxy, "MAX_BUNDLE_BYTES", 128 * 1024 * 1024)

        # 3. Upstream HTTP error status and JSON detail are forwarded verbatim.
        err = client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/models/error/model.glb"]})
        assert err.status_code == 500
        assert err.json() == {"detail": "boom"}

        # 4. Disallowed paths and canopy query params are rejected with 400 before contacting upstream.
        before = len(seen_bodies)
        assert client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/pictures/cat/meta"]}).status_code == 400
        assert (
            client.post("/api/etch/v1/bundle", json={"paths": ["/api/v1/canopy.png?leaf=oak&size=2048"]}).status_code
            == 400
        )
        assert len(seen_bodies) == before
    finally:
        httpd.shutdown()
        httpd.server_close()


class _FakeUpstreamResponse(io.BytesIO):
    def __init__(self, body: bytes, *, headers: dict[str, str], status: int = 200) -> None:
        super().__init__(body)
        self.status = status
        msg = email.message.Message()
        for k, v in headers.items():
            msg[k] = v
        self.headers = msg

    def __enter__(self) -> _FakeUpstreamResponse:
        return self

    def __exit__(self, *_args: object) -> None:
        self.close()


def test_bundle_proxy_maps_transport_errors(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(etch_proxy, "MAX_BUNDLE_BYTES", 10)

    def make_opener(body: bytes, headers: dict[str, str]) -> Any:
        def opener(*_args: Any, **_kwargs: Any) -> _FakeUpstreamResponse:
            return _FakeUpstreamResponse(body, headers=headers)

        return opener

    for opener, expected in (
        (
            make_opener(b"1234", {"Content-Type": BUNDLE_MEDIA_TYPE, "Content-Length": "11"}),
            "size limit",
        ),
        (
            make_opener(b"0123456789X", {"Content-Type": BUNDLE_MEDIA_TYPE, "Transfer-Encoding": "chunked"}),
            "size limit",
        ),
        (
            make_opener(b"1234", {"Content-Type": BUNDLE_MEDIA_TYPE, "Content-Length": "8"}),
            "incomplete",
        ),
    ):
        monkeypatch.setattr(urllib.request, "urlopen", opener)
        resp = etch_proxy.post_upstream_bundle(["/api/v1/models/car/model.glb"], base_url="http://127.0.0.1:1")
        assert resp.status_code == 502
        assert expected in bytes(resp.body).decode("utf-8")

    def raise_url_error(*_args: Any, **_kwargs: Any) -> Any:
        raise urllib.error.URLError("down")

    monkeypatch.setattr(urllib.request, "urlopen", raise_url_error)
    resp = etch_proxy.post_upstream_bundle(["/api/v1/models/car/model.glb"], base_url="http://127.0.0.1:1")
    assert resp.status_code == 502
    assert "not reachable" in bytes(resp.body).decode("utf-8")
