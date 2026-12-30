import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import pytest
import uvicorn
from fastapi.testclient import TestClient
from strata_python.testing import assert_openapi_current

from strata_game import __version__, etch_proxy, settings
from strata_game.server import app as server_app
from strata_game.server.app import create_app

OPENAPI = Path(__file__).parents[2] / "web" / "openapi.json"


def test_committed_openapi_is_current():
    assert_openapi_current(create_app, OPENAPI)


def test_validate_segment_rejects_traversal():
    assert etch_proxy.validate_segment("cat") == "cat"
    for bad in ("", "../cat", "a/b", "a\\b", "a\x00b", "x" * 121):
        with pytest.raises(ValueError, match="Invalid"):
            etch_proxy.validate_segment(bad)


def test_profiles_storage_scores_and_system_routes(client: TestClient):
    p = client.post("/api/profiles", json={"name": "Fox", "avatar": "fox"}).json()
    assert client.get("/api/profiles").json()[0]["id"] == p["id"]
    assert client.get(f"/api/profiles/{p['id']}").json()["name"] == "Fox"
    assert client.put(f"/api/profiles/{p['id']}", json={"name": "Otter"}).json()["name"] == "Otter"

    ns = f"/api/profiles/{p['id']}/games/boing-box/storage/saves"
    assert client.get(f"{ns}/slot-1").status_code == 404
    assert client.put(f"{ns}/slot-1", json={"kind": "json", "json": '{"score":12}'}).status_code == 204
    assert client.get(f"{ns}/slot-1").json() == {"kind": "json", "json": '{"score":12}', "bytes_base64": None}
    assert client.get(ns).json() == {"keys": ["slot-1"]}
    assert client.put(f"{ns}/~.", json={"kind": "json", "json": '{"dot":true}'}).status_code == 204
    assert client.put(f"{ns}/~..", json={"kind": "json", "json": '{"dotdot":true}'}).status_code == 204
    assert client.get(f"{ns}/~.").json() == {"kind": "json", "json": '{"dot":true}', "bytes_base64": None}
    assert client.get(f"{ns}/~..").json() == {"kind": "json", "json": '{"dotdot":true}', "bytes_base64": None}
    assert client.get(ns).json() == {"keys": [".", "..", "slot-1"]}
    assert client.delete(f"{ns}/~..").status_code == 204
    assert client.delete(f"{ns}/~.").status_code == 204
    assert client.delete(f"{ns}/slot-1").status_code == 204
    assert client.delete(ns).status_code == 204

    sc = client.post(
        "/api/scores",
        json={"profile_id": p["id"], "game_slug": "boing-box", "mode": "classic", "pack": "animals", "score": 88},
    ).json()
    assert sc["profile_name"] == "Otter"
    assert client.get("/api/games/boing-box/scores").json()[0]["score"] == 88

    sys_info = client.get("/api/system").json()
    assert sys_info["version"] == __version__
    assert sys_info["profiles"] == 1
    assert sys_info["scores"] == 1
    assert sys_info["storage_entries"] == 0

    assert client.delete(f"/api/profiles/{p['id']}").json()["id"] == p["id"]
    assert client.get("/api/profiles").json() == []


def test_etch_proxy_forwards_reads_and_maps_errors(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    seen: list[str] = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            seen.append(self.path)
            if self.path.startswith("/api/v1/canopy.png?leaf=hedge+leaves%3Abroad&normals=true"):
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(b"CANOPY")
            elif self.path.startswith("/api/v1/pictures/cat?"):
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.send_header("Cache-Control", "public, max-age=300")
                self.end_headers()
                self.wfile.write(b"PNGDATA")
            elif self.path.startswith("/api/v1/sounds/best.wav"):
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav")
                self.send_header("X-Etch-Sound-Id", "42")
                self.end_headers()
                self.wfile.write(b"RIFF")
            elif self.path == "/api/v1/sounds/7.wav" or self.path.startswith("/api/v1/instances/7/model.glb"):
                self.send_response(200)
                self.send_header("Content-Type", "audio/wav" if self.path.endswith("wav") else "model/gltf-binary")
                self.send_header("Cache-Control", "public, max-age=31536000, immutable")
                self.end_headers()
                self.wfile.write(b"BY-NUMBER")
            elif self.path.startswith(("/api/v1/sounds", "/api/v1/sound-actions", "/api/pictures", "/api/models")):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"items":[],"next":null}')
            elif self.path.startswith("/api/v1/models/chair/meta"):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"name":"chair"}')
            elif self.path.startswith("/api/v1/models/chair/model.glb"):
                self.send_response(200)
                self.send_header("Content-Type", "model/gltf-binary")
                self.end_headers()
                self.wfile.write(b"GLB")
            elif self.path.startswith("/api/v1/models/chair/still.png"):
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(b"STILL")
            elif self.path.startswith("/api/v1/concepts"):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"version":1,"concepts":[],"called":{}}')
            elif self.path.startswith(("/api/v1/find", "/api/v1/pronunciations")):
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b"{}")
            else:
                self.send_response(404)
                self.send_header("Content-Type", "application/json")
                self.end_headers()
                self.wfile.write(b'{"detail":"missing"}')

        def log_message(self, format: str, *args: object) -> None:
            return

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{httpd.server_address[1]}"
        monkeypatch.setenv("GAME_ETCH_URL", base)
        monkeypatch.setenv("GAME_TAXONOMY_URL", base)
        canopy = client.get("/api/etch/v1/canopy.png", params={"leaf": "hedge leaves:broad", "normals": True})
        assert (canopy.status_code, canopy.content) == (200, b"CANOPY")
        assert client.get("/api/etch/v1/canopy.png", params={"leaf": "../x"}).status_code == 400
        pic = client.get("/api/etch/v1/pictures/cat", params={"size": 128, "tag": "happy"})
        assert (pic.status_code, pic.content, pic.headers["cache-control"]) == (200, b"PNGDATA", "public, max-age=300")
        legacy_pic = client.get("/api/etch/v1/pictures/cat.png", params={"size": 128, "tag": "happy"})
        assert (legacy_pic.status_code, legacy_pic.content) == (200, b"PNGDATA")
        wav = client.get(
            "/api/etch/v1/sounds/best.wav",
            params={"name": "cat", "action": "meow", "asset_id": 2, "clip": "idle", "tag": "soft"},
        )
        assert (wav.status_code, wav.content, wav.headers["x-etch-sound-id"]) == (200, b"RIFF", "42")
        assert (
            client.get(
                "/api/etch/v1/sounds",
                params={"name": "cat", "action": "meow", "asset_id": 2, "clip": "idle", "tag": "soft"},
            ).status_code
            == 200
        )
        assert client.get("/api/etch/v1/sound-actions", params={"family": "vocalisation"}).status_code == 200
        assert (
            client.get(
                "/api/etch/v1/pictures", params={"q": "cat", "category": "animal", "look": "noto", "after": 1}
            ).status_code
            == 200
        )
        assert any(path.startswith("/api/pictures?") and "status=approved" in path for path in seen)
        assert (
            client.get(
                "/api/etch/v1/models", params={"q": "chair", "category": "furniture", "pack": "made", "after": 1}
            ).status_code
            == 200
        )
        assert any(path.startswith("/api/models?") and "status=approved" in path for path in seen)
        assert client.get("/api/etch/v1/models/chair/meta", params={"variant": "oak"}).json() == {"name": "chair"}
        assert (
            client.get(
                "/api/etch/v1/models/chair/model.glb",
                params={
                    "variant": "oak",
                    "detail": "low",
                    "colour": "blue",
                    "colour.cushion": "red",
                    "material": "copper",
                    "material.legs": "oak",
                },
            ).content
            == b"GLB"
        )
        assert any(
            p.startswith("/api/v1/models/chair/model.glb?")
            and "variant=oak" in p
            and "detail=low" in p
            and "colour=blue" in p
            and "colour.cushion=red" in p
            and "material=copper" in p
            and "material.legs=oak" in p
            for p in seen
        )
        assert (
            client.get("/api/etch/v1/models/chair/still.png", params={"variant": "oak", "size": 128}).content
            == b"STILL"
        )
        for path in ("/api/etch/v1/sounds/7.wav", "/api/etch/v1/instances/7/model.glb"):
            by_number = client.get(path)
            assert (by_number.status_code, by_number.content) == (200, b"BY-NUMBER")
            assert "immutable" in by_number.headers["cache-control"]
        assert (
            client.get(
                "/api/etch/v1/instances/7/model.glb",
                params={"detail": "low", "colour": "red", "colour.hat": "blue"},
            ).status_code
            == 200
        )
        assert any(
            p.startswith("/api/v1/instances/7/model.glb?")
            and "detail=low" in p
            and "colour=red" in p
            and "colour.hat=blue" in p
            for p in seen
        )
        assert client.get("/api/etch/v1/instances/8/model.glb").status_code == 404
        assert client.get("/api/etch/v1/instances/chair/model.glb").status_code == 422
        assert client.get("/api/etch/v1/models/..bad/meta").status_code == 400
        assert client.get("/api/taxonomy/v1/concepts").json() == {"version": 1, "concepts": [], "called": {}}
        assert client.get("/api/taxonomy/v1/concepts/version").status_code == 200
        assert client.get("/api/taxonomy/v1/concepts/42").status_code == 200
        assert client.get("/api/taxonomy/v1/find", params={"name": "table"}).status_code == 200
        assert (
            client.get("/api/taxonomy/v1/pronunciations", params={"text": "table", "meaning": "oewn-1-n"}).status_code
            == 200
        )
        assert client.get("/api/etch/v1/pictures/missing.png").status_code == 404
        assert client.get("/api/etch/v1/pictures/..bad.png").status_code == 400
        client.get("/api/etch/v1/pictures/cat.png%3Fsize%3D1024%23.png", params={"size": 16})
        assert any(
            path.startswith("/api/v1/pictures/cat.png%3Fsize%3D1024%23?") and "format=png" in path and "size=16" in path
            for path in seen
        )
    finally:
        httpd.shutdown()
        httpd.server_close()

    monkeypatch.setenv("GAME_ETCH_URL", "http://127.0.0.1:1")
    monkeypatch.setenv("GAME_TAXONOMY_URL", "http://127.0.0.1:1")
    down = client.get("/api/etch/v1/pictures/cat")
    assert down.status_code == 502
    assert down.json() == {"detail": "Etch is not reachable."}
    tax_down = client.get("/api/taxonomy/v1/concepts")
    assert tax_down.status_code == 502
    assert tax_down.json() == {"detail": "Taxonomy is not reachable."}
    assert any("look=child-vivid" in path and "format=png" in path for path in seen)

    import io
    import urllib.error
    import urllib.request

    closed = False

    class FailingBody(io.BytesIO):
        def read(self, size: int | None = -1) -> bytes:
            raise TimeoutError("body read timed out")

        def close(self) -> None:
            nonlocal closed
            closed = True
            super().close()

    def raise_http_error(*args: object, **kwargs: object) -> object:
        raise urllib.error.HTTPError("http://127.0.0.1/x", 404, "Not Found", {}, FailingBody())  # type: ignore[arg-type]

    monkeypatch.setattr(urllib.request, "urlopen", raise_http_error)
    assert etch_proxy.fetch_upstream("/api/v1/pictures/cat.png", []).status_code == 502
    assert closed is True


def test_etch_proxy_forwards_normalize_and_max_texture(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    seen: list[str] = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            seen.append(self.path)
            self.send_response(200)
            self.send_header("Content-Type", "model/gltf-binary")
            self.send_header("Cache-Control", "public, max-age=300")
            self.end_headers()
            self.wfile.write(b"glTF")

        def log_message(self, format: str, *args: object) -> None:
            return

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv("GAME_ETCH_URL", f"http://127.0.0.1:{httpd.server_address[1]}")

        by_name = client.get(
            "/api/etch/v1/models/chair/model.glb",
            params={"normalize": "true", "max_texture": 256},
        )
        assert (by_name.status_code, by_name.content, by_name.headers["cache-control"]) == (
            200,
            b"glTF",
            "public, max-age=300",
        )
        assert seen[-1] == "/api/v1/models/chair/model.glb?normalize=true&max_texture=256"

        by_id = client.get(
            "/api/etch/v1/instances/7/model.glb",
            params={"normalize": "true", "max_texture": 512},
        )
        assert (by_id.status_code, by_id.content, by_id.headers["cache-control"]) == (
            200,
            b"glTF",
            "public, max-age=300",
        )
        assert seen[-1] == "/api/v1/instances/7/model.glb?normalize=true&max_texture=512"

        plain_name = client.get("/api/etch/v1/models/chair/model.glb")
        assert plain_name.status_code == 200
        assert seen[-1] == "/api/v1/models/chair/model.glb"

        plain_id = client.get("/api/etch/v1/instances/7/model.glb")
        assert plain_id.status_code == 200
        assert seen[-1] == "/api/v1/instances/7/model.glb"

        for bad in (32, 4096):
            assert client.get("/api/etch/v1/models/chair/model.glb", params={"max_texture": bad}).status_code == 422
            assert client.get("/api/etch/v1/instances/7/model.glb", params={"max_texture": bad}).status_code == 422
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_etch_proxy_rejects_oversized_responses(monkeypatch: pytest.MonkeyPatch):
    import email.message
    import io
    import urllib.error
    import urllib.request

    monkeypatch.setattr(etch_proxy, "MAX_UPSTREAM_BYTES", 16)
    closed_flags: list[str] = []

    class OversizedBody(io.BytesIO):
        def __init__(self, tag: str, data: bytes) -> None:
            super().__init__(data)
            self.tag = tag
            self.headers = email.message.Message()
            self.headers["Content-Type"] = "application/octet-stream"
            self.status = 200

        def __enter__(self) -> "OversizedBody":
            return self

        def __exit__(self, *args: object) -> None:
            self.close()

        def close(self) -> None:
            closed_flags.append(self.tag)
            super().close()

    monkeypatch.setattr(
        urllib.request,
        "urlopen",
        lambda *args, **kwargs: OversizedBody("normal", b"x" * 17),
    )
    too_big = etch_proxy.fetch_upstream("/api/v1/models/chair/model.glb", [], service_name="Etch")
    assert too_big.status_code == 502
    assert too_big.body == b'{"detail":"Etch response exceeded size limit."}'
    assert closed_flags == ["normal"]

    def raise_oversized_error(*args: object, **kwargs: object) -> object:
        raise urllib.error.HTTPError(
            "http://127.0.0.1/x",
            500,
            "Server Error",
            {},  # type: ignore[arg-type]
            OversizedBody("http-error", b"y" * 20),
        )

    monkeypatch.setattr(urllib.request, "urlopen", raise_oversized_error)
    too_big_err = etch_proxy.fetch_upstream("/api/v1/concepts", [], service_name="Taxonomy")
    assert too_big_err.status_code == 502
    assert too_big_err.body == b'{"detail":"Taxonomy response exceeded size limit."}'
    assert closed_flags == ["normal", "http-error"]


def test_etch_proxy_rejects_incomplete_responses(monkeypatch: pytest.MonkeyPatch):
    assert etch_proxy._expected_content_length(None) is None
    assert etch_proxy._expected_content_length({"Transfer-Encoding": "chunked", "Content-Length": "10"}) is None
    assert etch_proxy._expected_content_length({"Content-Length": "abc"}) is None
    assert etch_proxy._expected_content_length({"Content-Length": "-1"}) is None
    assert etch_proxy._expected_content_length({"Content-Length": "10"}) == 10

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            if self.path == "/truncated-ok":
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", "10")
                self.end_headers()
                self.wfile.write(b"abc")
            elif self.path == "/truncated-err":
                self.send_response(500)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", "10")
                self.end_headers()
                self.wfile.write(b"err")
            elif self.path == "/complete-404":
                self.send_response(404)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", "10")
                self.end_headers()
                self.wfile.write(b"0123456789")
            else:
                self.send_response(200)
                self.send_header("Content-Type", "application/octet-stream")
                self.send_header("Content-Length", "100")
                self.end_headers()

        def log_message(self, format: str, *args: object) -> None:
            return

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        base = f"http://127.0.0.1:{httpd.server_address[1]}"
        trunc_ok = etch_proxy.fetch_upstream("/truncated-ok", [], base_url=base, service_name="Etch")
        assert trunc_ok.status_code == 502
        assert trunc_ok.body == b'{"detail":"Etch returned an incomplete response."}'

        trunc_err = etch_proxy.fetch_upstream("/truncated-err", [], base_url=base, service_name="Etch")
        assert trunc_err.status_code == 502
        assert trunc_err.body == b'{"detail":"Etch returned an incomplete response."}'

        complete_err = etch_proxy.fetch_upstream("/complete-404", [], base_url=base, service_name="Etch")
        assert (complete_err.status_code, complete_err.body) == (404, b"0123456789")

        monkeypatch.setattr(etch_proxy, "MAX_UPSTREAM_BYTES", 16)
        declared_big = etch_proxy.fetch_upstream("/declared-big", [], base_url=base, service_name="Etch")
        assert declared_big.status_code == 502
        assert declared_big.body == b'{"detail":"Etch response exceeded size limit."}'
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_server_main(monkeypatch: pytest.MonkeyPatch):
    runs: list[tuple[str, int, str]] = []
    monkeypatch.setattr(uvicorn, "run", lambda app, host, port, log_level: runs.append((host, port, log_level)))
    server_app.main(["--host", "127.0.0.1"])
    assert runs == [("127.0.0.1", 8381, "warning")]


def test_etch_picture_proxy_background_and_svg_stripping(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    seen: list[str] = []
    marked_svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        '<rect data-bg="1" width="512" height="512" fill="#ffffff"/>'
        '<circle cx="256" cy="256" r="100" fill="#ff9900"/>'
        "</svg>"
    )
    unmarked_svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
        '<rect width="512" height="512" fill="#f1f8ff"/>'
        '<circle cx="256" cy="256" r="100" fill="#e63946"/>'
        "</svg>"
    )

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self) -> None:
            seen.append(self.path)
            if self.path.startswith("/api/v1/pictures/sheep?"):
                body = marked_svg.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "image/svg+xml")
                self.send_header("Content-Length", str(len(body)))
                self.send_header("Cache-Control", "public, max-age=300")
                self.end_headers()
                self.wfile.write(body)
            elif self.path.startswith("/api/v1/pictures/cherry?"):
                body = unmarked_svg.encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "image/svg+xml")
                self.end_headers()
                self.wfile.write(body)
            elif self.path.startswith("/api/v1/pictures/missing?"):
                body = marked_svg.encode("utf-8")
                self.send_response(404)
                self.send_header("Content-Type", "image/svg+xml")
                self.end_headers()
                self.wfile.write(body)
            else:
                self.send_response(200)
                self.send_header("Content-Type", "image/png")
                self.end_headers()
                self.wfile.write(b"PNGDATA")

        def log_message(self, format: str, *args: object) -> None:
            return

    httpd = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    thread.start()
    try:
        monkeypatch.setenv("GAME_ETCH_URL", f"http://127.0.0.1:{httpd.server_address[1]}")
        # Default background=transparent strips data-bg="1" rect and omits `size` for SVG.
        sheep = client.get("/api/etch/v1/pictures/sheep", params={"format": "svg", "size": 512})
        assert sheep.status_code == 200
        assert sheep.headers["content-type"].startswith("image/svg+xml")
        assert sheep.headers["cache-control"] == "public, max-age=300"
        assert "data-bg" not in sheep.text
        assert "<circle" in sheep.text
        assert int(sheep.headers["content-length"]) == len(sheep.content)
        assert any(
            p.startswith("/api/v1/pictures/sheep?") and "background=transparent" in p and "size=" not in p for p in seen
        )

        # Unmarked full-canvas rect is also stripped on transparent SVG.
        cherry = client.get("/api/etch/v1/pictures/cherry", params={"format": "svg", "background": "transparent"})
        assert cherry.status_code == 200
        assert "<rect" not in cherry.text
        assert "<circle" in cherry.text

        # background=white preserves the backdrop rect and forwards background=white.
        sheep_white = client.get("/api/etch/v1/pictures/sheep", params={"format": "svg", "background": "white"})
        assert sheep_white.status_code == 200
        assert 'data-bg="1"' in sheep_white.text
        assert any(p.startswith("/api/v1/pictures/sheep?") and "background=white" in p for p in seen)

        # colour parameter forwards to Etch on picture requests.
        blue_hat = client.get("/api/etch/v1/pictures/top%20hat", params={"format": "svg", "colour": "blue"})
        assert blue_hat.status_code == 200
        assert any(p.startswith("/api/v1/pictures/top%20hat?") and "colour=blue" in p for p in seen)

        # /meta forwards look and tag to Etch picture metadata route.
        meta = client.get("/api/etch/v1/pictures/bear/meta", params={"look": "child-vivid", "tag": "full-body"})
        assert meta.status_code == 200
        assert any(
            p.startswith("/api/v1/pictures/bear/meta?") and "look=child-vivid" in p and "tag=full-body" in p
            for p in seen
        )

        # Taxonomy colouring proxy forwards repeated concept ids.
        monkeypatch.setenv("GAME_TAXONOMY_URL", f"http://127.0.0.1:{httpd.server_address[1]}")
        col = client.get("/api/taxonomy/v1/colouring", params=[("concept", "91"), ("concept", "633")])
        assert col.status_code == 200
        assert any(p == "/api/v1/colouring?concept=91&concept=633" for p in seen)

        # Non-200 SVG responses and PNG responses pass through untouched, with size forwarded for PNG.
        missing = client.get("/api/etch/v1/pictures/missing", params={"format": "svg"})
        assert missing.status_code == 404
        assert 'data-bg="1"' in missing.text
        png = client.get("/api/etch/v1/pictures/cat", params={"format": "png", "size": 128})
        assert png.status_code == 200
        assert png.content == b"PNGDATA"
        assert any(
            p.startswith("/api/v1/pictures/cat?") and "background=transparent" in p and "size=128" in p for p in seen
        )
    finally:
        httpd.shutdown()
        httpd.server_close()


def test_taxonomy_world_model_proxies_against_memory_taxonomy(client: TestClient, monkeypatch: pytest.MonkeyPatch):
    from strata_python.clients.taxonomy import Concept, ConceptName, Material, PartFact, WorldFacts
    from strata_python.clients.taxonomy_memory import MemoryTaxonomy

    memory = MemoryTaxonomy()
    memory.put(
        Concept(
            10,
            "oak",
            category="material",
            world=WorldFacts(material_family="wood", density_kg_m3=700.0, restitution=0.2, friction=0.6),
        )
    )
    memory.put(
        Concept(
            20,
            "chair",
            category="furniture",
            names=(ConceptName("chair", "", "added"),),
            world=WorldFacts(
                measure="h",
                size_m=0.9,
                mass_kg=5.0,
                typical_materials=("oak",),
                parts=(PartFact(30, "leg", "support", 4, "fixed"),),
                states=("whole", "broken"),
            ),
        )
    )
    memory.put(Concept(30, "leg", category="parts"))
    memory.material_entries.append(Material(10, "oak", "wood", 700.0, 0.2, 0.6))
    with memory.serve() as base:
        monkeypatch.setenv("GAME_TAXONOMY_URL", base)
        colours = client.get("/api/taxonomy/v1/colours")
        assert colours.status_code == 200
        names = {row["name"] for row in colours.json()}
        assert {"red", "grey", "gold"}.issubset(names)

        mats = client.get("/api/taxonomy/v1/materials")
        assert mats.status_code == 200
        assert mats.json()[0]["name"] == "oak"
        mats_wood = client.get("/api/taxonomy/v1/materials", params={"family": "wood"})
        assert mats_wood.status_code == 200
        assert [m["name"] for m in mats_wood.json()] == ["oak"]
        mats_metal = client.get("/api/taxonomy/v1/materials", params={"family": "metal"})
        assert mats_metal.status_code == 200
        assert mats_metal.json() == []

        plausible = client.get("/api/taxonomy/v1/concepts/20/materials")
        assert plausible.status_code == 200
        assert "main" in plausible.json()
        assert "parts" in plausible.json()
        assert client.get("/api/taxonomy/v1/concepts/99999/materials").status_code == 404

        gaps = client.get("/api/taxonomy/v1/world/gaps", params={"require": ["size_m", "mass_kg"]})
        assert gaps.status_code == 200
        assert "gaps" in gaps.json()
        assert gaps.json()["required"] == ["size_m", "mass_kg"]
        gaps_list = client.get("/api/taxonomy/v1/world/gaps", params={"list": "missing-list", "require": ["size_m"]})
        assert gaps_list.status_code == 404

    app = create_app()
    registered = {
        route.path
        for route in app.routes
        if hasattr(route, "path") and getattr(route, "path", "").startswith("/api/taxonomy/v1/")
    }
    expected = {
        "/api/taxonomy/v1/concepts",
        "/api/taxonomy/v1/concepts/version",
        "/api/taxonomy/v1/concepts/{concept_id}",
        "/api/taxonomy/v1/colouring",
        "/api/taxonomy/v1/colours",
        "/api/taxonomy/v1/materials",
        "/api/taxonomy/v1/concepts/{concept_id}/materials",
        "/api/taxonomy/v1/world/gaps",
        "/api/taxonomy/v1/find",
        "/api/taxonomy/v1/pronunciations",
    }
    assert expected.issubset(registered)


def test_a_card_picture_comes_from_the_apps_folder_and_nothing_else_does(client: TestClient):
    cards = Path(settings.SETTINGS.home()) / "cards"
    cards.mkdir(parents=True)
    (cards / "post-island.jpg").write_bytes(b"picture")
    (cards.parent / "private.jpg").write_bytes(b"private")
    (cards / "post-island.mp4").write_bytes(b"loop")
    loop = client.get("/api/cards/post-island.mp4")
    assert (loop.content, loop.headers["content-type"]) == (b"loop", "video/mp4")
    assert client.get("/api/cards/potion-shop.mp4").status_code == 404
    card = client.get("/api/cards/post-island.jpg")
    assert (card.content, card.headers["content-type"]) == (b"picture", "image/jpeg")
    for slug in ("potion-shop", "..%2Fprivate", "Post%20Island", "a" * 300):
        assert client.get(f"/api/cards/{slug}.jpg").status_code == 404
