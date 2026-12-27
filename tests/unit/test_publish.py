import json
import tarfile
from pathlib import Path

import pytest

from strata_game import publish, speech

ROOT = Path(__file__).parents[2]


def _silence() -> bytes:
    import io
    import wave

    out = io.BytesIO()
    with wave.open(out, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(22050)
        w.writeframes(bytes(4410))
    return out.getvalue()


def _etch(server, licence: str) -> None:
    meta = {"name": "duck", "licence": licence, "source": "made"}
    server.route("GET", "/api/v1/instances/1/model/meta", meta)
    server.route("GET", "/api/v1/instances/1/model.glb", b"glb")
    server.route("GET", "/api/v1/sounds/2/meta", meta)
    server.route("GET", "/api/v1/sounds/2.wav", _silence())


def _manifest() -> publish.Manifest:
    game = publish.Game(slug="post-island", models=[1], sounds=[2], lines=["Hello"])
    return publish.Manifest(format="publish@1", games=[game])


def _build(server, tmp_path: Path) -> publish.Built:
    (tmp_path / "cards").mkdir(exist_ok=True)
    (tmp_path / "cards" / "post-island.jpg").write_bytes(b"jpg")
    spoken = speech.Speech(lambda: tmp_path / "speech", speak=lambda line: _silence())
    return publish.build(
        _manifest(), etch=server.url, spoken=spoken, cards=tmp_path / "cards", out=tmp_path / "bundle.tar.gz"
    )


def test_bundle_holds_what_is_listed_and_nothing_else(http_server, tmp_path):
    _etch(http_server, "CC0-1.0")
    first = _build(http_server, tmp_path)
    with tarfile.open(first.path) as tar:
        names = tar.getnames()
        said = json.load(tar.extractfile("speech.json"))  # pyright: ignore[reportArgumentType]
        sound = tar.extractfile("etch/sounds/2.mp3").read()  # pyright: ignore[reportOptionalMemberAccess]
        assert {(m.uid, m.mtime, m.uname) for m in tar.getmembers()} == {(0, 0, "")}
    clip = said["Hello"]
    assert sorted(names) == sorted(
        ["cards/post-island.jpg", "credits.json", "etch/models/1.glb", "etch/sounds/2.mp3", clip, "speech.json"]
    )
    assert sound[:2] in (b"\xff\xf3", b"\xff\xfb")  # an mp3 frame, with no tag before it
    assert _build(http_server, tmp_path).sha256 == first.sha256


def test_a_licence_that_is_not_open_stops_it(http_server, tmp_path):
    _etch(http_server, "CC-BY-NC-4.0")
    with pytest.raises(ValueError, match="CC-BY-NC"):
        publish.build(
            publish.Manifest(format="publish@1", games=[publish.Game(slug="a", models=[1], sounds=[], lines=[])]),
            etch=http_server.url,
            spoken=speech.Speech(lambda: tmp_path),
            cards=tmp_path,
            out=tmp_path / "bundle.tar.gz",
        )
    assert not (tmp_path / "bundle.tar.gz").exists()
    http_server.requests.clear()


def test_the_committed_manifest_reads():
    assert [game.slug for game in publish.read_manifest(ROOT / "web" / "publish.json").games] == ["post-island"]
