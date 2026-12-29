import hashlib
import json
import os
import sys
import tarfile
import urllib.error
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
    game = publish.Game(slug="post-island", models=[1], painted=["1#aabbcc"], sounds=[2], lines=["Hello"])
    return publish.Manifest(format="publish@1", games=[game])


def _build(server, tmp_path: Path) -> publish.Built:
    (tmp_path / "cards").mkdir(exist_ok=True)
    (tmp_path / "cards" / "post-island.jpg").write_bytes(b"jpg")
    (tmp_path / "cards" / "post-island.mp4").write_bytes(b"mp4")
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
        [
            "cards/post-island.jpg",
            "cards/post-island.mp4",
            "credits.json",
            "etch/models/1-aabbcc.glb",
            "etch/models/1.glb",
            "etch/sounds/2.mp3",
            clip,
            "speech.json",
        ]
    )
    asked = [(r.path, r.query) for r in http_server.requests if r.path.endswith("model.glb")]
    assert any("aabbcc" in str(query) for _, query in asked)  # the painted one was asked for in its colour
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


def test_a_game_with_no_moving_picture_is_left_still(http_server, tmp_path):
    _etch(http_server, "CC0-1.0")
    (tmp_path / "cards").mkdir()
    (tmp_path / "cards" / "post-island.jpg").write_bytes(b"jpg")
    spoken = speech.Speech(lambda: tmp_path / "speech", speak=lambda line: _silence())
    built = publish.build(
        _manifest(), etch=http_server.url, spoken=spoken, cards=tmp_path / "cards", out=tmp_path / "bundle.tar.gz"
    )
    with tarfile.open(built.path) as tar:
        assert "cards/post-island.mp4" not in tar.getnames()


def test_the_committed_manifest_reads():
    assert [game.slug for game in publish.read_manifest(ROOT / "web" / "publish.json").games] == [
        "post-island",
        "treasure-maze",
        "potion-shop",
        "silly-theatre",
        "cube-cakes",
        "turn-the-day",
        "freight-shift",
    ]


@pytest.mark.skipif(sys.platform == "win32", reason="the stand-in gh is a script with a shebang")
@pytest.mark.parametrize("before", ["no release", "release without its asset"])
def test_release_pins_only_what_github_holds(tmp_path, monkeypatch, before):
    # A stand-in for GitHub's `gh`, a true external: a release is a folder of files.
    gh = tmp_path / "gh"
    gh.write_text(
        f"#!{sys.executable}\n"
        "import hashlib, json, pathlib, shutil, sys\n"
        f"root = pathlib.Path({str(tmp_path / 'hub')!r})\n"
        "verb, tag = sys.argv[2], sys.argv[3]\n"
        "folder = root / tag\n"
        "if verb == 'view':\n"
        "    if not folder.is_dir(): sys.exit(1)\n"
        "    print(json.dumps({'assets': [{'name': f.name, 'digest': 'sha256:' + hashlib.sha256(f.read_bytes()).hexdigest()} for f in folder.iterdir()]}))\n"
        "else:\n"
        "    folder.mkdir(parents=True, exist_ok=True); shutil.copy(sys.argv[4], folder)\n"
    )
    gh.chmod(0o755)
    monkeypatch.setenv("PATH", f"{tmp_path}{os.pathsep}{os.environ['PATH']}")
    bundle = tmp_path / "other-name.tar.gz"
    bundle.write_bytes(b"bundle")
    digest = hashlib.sha256(b"bundle").hexdigest()
    built = publish.Built(path=str(bundle), sha256=digest, files=1, bytes=6)
    if before == "release without its asset":
        (tmp_path / "hub" / f"pages-assets-{digest[:12]}").mkdir(parents=True)

    tag = publish.release(built, tmp_path / "pin.json")

    assert json.loads((tmp_path / "pin.json").read_text()) == {"tag": tag, "file": publish.ASSET, "sha256": digest}
    assert (tmp_path / "hub" / tag / publish.ASSET).read_bytes() == b"bundle"
    bundle.write_bytes(b"changed")
    with pytest.raises(ValueError, match="changed after it was written"):
        publish.release(built, tmp_path / "pin.json")


def _named(game_asks: list[str]) -> publish.Manifest:
    game = publish.Game(slug="post-island", models=[], sounds=[], lines=[], asks=game_asks)
    return publish.Manifest(format="publish@1", games=[game])


MODEL = "/api/etch/v1/models/potion%20shop/model.glb?variant=jar"
SOUND = "/api/etch/v1/sounds/best.wav?name=potion+shop&action=tap"


def test_what_is_asked_by_name_is_kept_under_the_name_the_page_looks_for(http_server, tmp_path):
    meta = {"name": "potion shop", "licence": "CC0-1.0", "source": "made", "author": "us"}
    http_server.route("GET", "/api/v1/models/potion%20shop/model.glb", b"glb")
    http_server.route("GET", "/api/v1/models/potion%20shop/meta", meta)
    # The best take is not the first one of its name: its own number says whose licence to read.
    http_server.route("GET", "/api/v1/sounds/best.wav", _silence(), headers={"x-etch-sound-id": "3"})
    http_server.route("GET", "/api/v1/sounds/3/meta", meta)
    (tmp_path / "cards").mkdir()
    (tmp_path / "cards" / "post-island.jpg").write_bytes(b"jpg")
    built = publish.build(
        _named([MODEL, SOUND]),
        etch=http_server.url,
        spoken=speech.Speech(lambda: tmp_path / "speech"),
        cards=tmp_path / "cards",
        out=tmp_path / "bundle.tar.gz",
    )
    with tarfile.open(built.path) as tar:
        names = tar.getnames()
        credits = json.load(tar.extractfile("credits.json"))  # pyright: ignore[reportArgumentType]
        kept = json.load(tar.extractfile("asked.json"))  # pyright: ignore[reportArgumentType]
    assert "api/etch_v1_models_potion_20shop_model_glb_variant_jar_1c41ca90.glb" in names
    assert "api/etch_v1_sounds_best_wav_name_potion_shop_action_tap_b6bc2cd6.mp3" in names
    assert {"name": "potion shop", "licence": "CC0-1.0", "source": "made", "author": "us"} in credits
    assert set(kept) == {MODEL, SOUND}
    assert set(kept.values()) <= set(names)


@pytest.mark.parametrize(
    ("asked", "why"),
    [
        ("/api/taxonomy/v1/concepts", "not one of Etch's"),
        ("/api/etch/v1/sounds/2.wav", "not something that can be published"),
        (SOUND, "no sound"),
    ],
)
def test_what_cannot_be_published_by_name_stops_it(http_server, tmp_path, asked, why):
    http_server.route("GET", "/api/v1/sounds/best.wav", _silence())
    with pytest.raises(ValueError, match=why):
        publish.build(
            _named([asked]),
            etch=http_server.url,
            spoken=speech.Speech(lambda: tmp_path / "speech"),
            cards=tmp_path,
            out=tmp_path / "bundle.tar.gz",
        )


def test_what_a_game_only_wants_goes_out_once_etch_has_it(http_server, tmp_path):
    meta = {"name": "duck", "licence": "CC0-1.0", "source": "made"}
    http_server.route("GET", "/api/v1/models/duck/model.glb", b"glb")
    http_server.route("GET", "/api/v1/models/duck/meta", meta)
    missing = "/api/etch/v1/models/harp/model.glb"
    http_server.route("GET", "/api/v1/models/harp/model.glb", b"", status=404)
    there = "/api/etch/v1/models/duck/model.glb"
    built = _theatre(http_server, tmp_path, lines=[], wants=[there, missing])
    with tarfile.open(built.path) as tar:
        kept = json.load(tar.extractfile("asked.json"))  # pyright: ignore[reportArgumentType]
    assert set(kept) == {there}

    broken = "/api/etch/v1/models/drum/model.glb"
    http_server.route("GET", "/api/v1/models/drum/model.glb", b"", status=500)  # anything but "none" still stops it
    with pytest.raises(urllib.error.HTTPError):
        _theatre(http_server, tmp_path, lines=[], wants=[broken])


def test_the_one_world_holds_every_games_concepts(http_server, tmp_path):
    concepts = [{"id": 7, "name": "duck", "world": {"mass_kg": 1}}, {"id": 8, "name": "harp", "world": {"mass_kg": 40}}]
    http_server.route("GET", "/api/v1/concepts", {"concepts": concepts})
    http_server.route("GET", "/api/v1/colouring", [])
    (tmp_path / "cards").mkdir()
    for slug in ("a", "b"):
        (tmp_path / "cards" / f"{slug}.jpg").write_bytes(b"jpg")
    games = [
        publish.Game(slug=slug, models=[], sounds=[], lines=[], world=[name])
        for slug, name in (("a", "duck"), ("b", "harp"))
    ]
    built = publish.build(
        publish.Manifest(format="publish@1", games=games),
        etch=http_server.url,
        spoken=speech.Speech(lambda: tmp_path / "speech", speak=lambda line: _silence()),
        cards=tmp_path / "cards",
        out=tmp_path / "bundle.tar.gz",
        taxonomy=http_server.url,
    )
    with tarfile.open(built.path) as tar:
        world = json.load(tar.extractfile("api/theatre-world.json"))  # pyright: ignore[reportArgumentType]
    assert {c["name"]: c["world"]["mass_kg"] for c in world["concepts"]} == {"duck": 1, "harp": 40}


def test_a_painted_canopy_is_credited_to_its_leaves(http_server, tmp_path):
    canopy = "/api/etch/v1/canopy.png?leaf=ivy&leaf=ivy%3Abroad&light=1.4"
    http_server.route("GET", "/api/v1/canopy.png", b"png")
    http_server.route("GET", "/api/v1/models/ivy/meta", {"name": "ivy", "licence": "CC0-1.0", "source": "made"})
    built = _theatre(http_server, tmp_path, lines=[], asks=[canopy])
    with tarfile.open(built.path) as tar:
        kept = json.load(tar.extractfile("asked.json"))  # pyright: ignore[reportArgumentType]
        credits = json.load(tar.extractfile("credits.json"))  # pyright: ignore[reportArgumentType]
    assert kept[canopy].endswith(".png")
    assert kept[canopy] == publish.filed(canopy)
    assert "ivy" in [credit["name"] for credit in credits]


PICTURE = "/api/etch/v1/pictures/bear?format=svg&look=child-vivid"
DETAILS = "/api/etch/v1/models/duck/meta?variant=sitting"


def _theatre(http_server, tmp_path, **game) -> publish.Built:
    (tmp_path / "cards").mkdir(exist_ok=True)
    (tmp_path / "cards" / "a.jpg").write_bytes(b"jpg")
    manifest = publish.Manifest(format="publish@1", games=[publish.Game(slug="a", models=[], sounds=[], **game)])
    return publish.build(
        manifest,
        etch=http_server.url,
        spoken=speech.Speech(lambda: tmp_path / "speech", speak=lambda line: _silence()),
        cards=tmp_path / "cards",
        out=tmp_path / "bundle.tar.gz",
        taxonomy=http_server.url,
    )


@pytest.mark.parametrize("source_ref", ["seed:bear:abc", "strata-agent:abc"])
def test_a_game_keeps_its_pictures_words_and_parts_of_lines(http_server, tmp_path, source_ref):
    http_server.route("GET", "/api/v1/pictures/bear", b"<svg/>")
    drawn = {"name": "bear", "licence": "", "source_ref": source_ref, "attribution": ""}
    http_server.route("GET", "/api/v1/pictures/bear/meta", drawn)
    http_server.route("GET", "/api/v1/models/duck/meta", {"name": "duck", "licence": "CC0-1.0", "source": "made"})
    concept = {"id": 7, "name": "duck", "names": ["mallard"], "description": "a bird"}
    other = {"id": 8, "name": "cow", "names": [], "description": ""}
    http_server.route("GET", "/api/v1/concepts", {"concepts": [concept, other]})
    http_server.route("GET", "/api/v1/colouring", [{"concept_id": 7, "colours": ["yellow"]}])

    built = _theatre(
        http_server, tmp_path, lines=["Ready"], asks=[PICTURE, DETAILS], world=["duck"], parts=["the duck"]
    )

    with tarfile.open(built.path) as tar:
        said = json.load(tar.extractfile("speech.json"))  # pyright: ignore[reportArgumentType]
        world = json.load(tar.extractfile("api/theatre-world.json"))  # pyright: ignore[reportArgumentType]
        credits = json.load(tar.extractfile("credits.json"))  # pyright: ignore[reportArgumentType]
    assert set(said) == {"Ready", "the duck"}
    assert world == {
        "concepts": [{"id": 7, "name": "duck", "names": [], "description": ""}],
        "colouring": [{"concept_id": 7, "colours": ["yellow"]}],
    }
    assert {"name": "bear", "licence": "Own work", "source": source_ref} in credits
    assert publish.WORDS_CREDIT in credits


def test_a_word_the_taxonomy_lacks_stops_it(http_server, tmp_path):
    http_server.route("GET", "/api/v1/concepts", {"concepts": []})
    with pytest.raises(ValueError, match="unicorn"):
        _theatre(http_server, tmp_path, lines=[], world=["unicorn"])


def test_a_borrowed_picture_with_no_licence_stops_it(http_server, tmp_path):
    http_server.route("GET", "/api/v1/pictures/bear", b"<svg/>")
    http_server.route("GET", "/api/v1/pictures/bear/meta", {"name": "bear", "licence": "", "source_ref": "noto:bear"})
    with pytest.raises(ValueError, match="licence none"):
        _theatre(http_server, tmp_path, lines=[], asks=[PICTURE])
