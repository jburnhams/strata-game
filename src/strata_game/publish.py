"""The bundle for the static edition: every model, sound, voice clip and card picture that the published games use.

`web/publish.json` says what (it is written from the web code, and a test keeps it current). The bundle is one archive
that `scripts/deploy-static` unpacks beside the built site. Only what is listed goes in, only under an open licence, and
nothing about any player."""

import gzip
import hashlib
import io
import json
import re
import subprocess
import tarfile
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable
from pathlib import Path
from typing import Any, cast

from pydantic import Field
from strata_python.contracts import ApiModel

from strata_game import speech

# The licences a file may have to be published. Anything else stops the export, so a person looks at it first.
OPEN_LICENCES = frozenset({"CC0-1.0", "CC-BY-4.0", "Apache-2.0", "Public domain", "Stability AI Community License"})
VOICE_CREDIT = {"name": "voice", "licence": "Apache-2.0", "source": "https://huggingface.co/hexgrad/Kokoro-82M"}
WORDS_CREDIT = {"name": "word meanings", "licence": "CC-BY-4.0", "source": "https://en-word.net/"}
# Drawings made for these games (by hand or by our own agent) carry no third-party licence.
OWN_DRAWINGS = ("seed:", "strata-agent:")
BITRATE = "48k"  # mono speech and short effects


class Game(ApiModel):
    slug: str
    models: list[int]
    painted: list[str] = Field(default_factory=list)  # a model repainted by Etch, as `number#rrggbb`
    sounds: list[int]
    lines: list[str]
    parts: list[str] = Field(default_factory=list)  # pieces of lines, stitched as they are said
    world: list[str] = Field(default_factory=list)  # concepts whose world facts go with the game
    asks: list[str] = Field(default_factory=list)  # asked of Etch by name, as the game's server is asked
    # As `asks`, but left out while Etch has none: plain shapes are drawn.
    wants: list[str] = Field(default_factory=list)


class Manifest(ApiModel):
    format: str
    games: list[Game]


class Built(ApiModel):
    path: str
    sha256: str
    files: int
    bytes: int


def read_manifest(path: Path) -> Manifest:
    manifest = Manifest.model_validate_json(path.read_text(encoding="utf-8"))
    if manifest.format != "publish@1":
        raise ValueError(f"{path} is {manifest.format}; this reads publish@1.")
    return manifest


def _get(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=60) as answer:  # noqa: S310 - the operator's own Etch
        return answer.read()


def _best(url: str) -> tuple[bytes, str]:
    """A best sound, and the number of the take that Etch chose."""
    with urllib.request.urlopen(url, timeout=60) as answer:  # noqa: S310 - the operator's own Etch
        return answer.read(), answer.headers.get("x-etch-sound-id", "")


def _mp3(wav: bytes) -> bytes:
    """A wav as a small mp3, which every browser can play."""
    command = ["ffmpeg", "-v", "error", "-f", "wav", "-i", "pipe:0", "-ac", "1", "-b:a", BITRATE]
    # No tags or encoder stamp, so the same sound makes the same bytes.
    command += [
        "-map_metadata",
        "-1",
        "-fflags",
        "+bitexact",
        "-flags:a",
        "+bitexact",
        "-id3v2_version",
        "0",
        "-write_id3v1",
        "0",
        "-f",
        "mp3",
        "pipe:1",
    ]
    return subprocess.run(command, input=wav, capture_output=True, check=True).stdout  # noqa: S603 - our own arguments


def _checked(kind: str, ident: int | str, meta: dict[str, Any]) -> dict[str, Any]:
    licence = str(meta.get("licence") or "")
    source = str(meta.get("source") or meta.get("source_ref"))
    if not licence and kind == "picture" and source.startswith(OWN_DRAWINGS):
        return {"name": str(meta.get("name")), "licence": "Own work", "source": source}
    if licence not in OPEN_LICENCES:
        raise ValueError(f"Etch {kind} {ident} has licence {licence or 'none'}, which is not one to publish.")
    credit = {"name": str(meta.get("name") or f"{kind} {ident}"), "licence": licence, "source": source}
    if author := meta.get("author") or meta.get("attribution"):
        credit["author"] = str(author)
    return credit


def _credit(etch: str, kind: str, ident: int) -> dict[str, Any]:
    address = f"{etch}/api/v1/instances/{ident}/model/meta" if kind == "model" else f"{etch}/api/v1/sounds/{ident}/meta"
    return _checked(kind, ident, json.loads(_get(address)))


def filed(path: str) -> str:
    """Where an answer to `path` is kept: the same name as `filed` in `web/src/api.ts`."""
    ending = next(
        (
            end
            for mark, end in (("/model.glb", "glb"), (".wav", "mp3"), ("/pictures/", "svg"), ("/canopy.png", "png"))
            if mark in path
        ),
        "json",
    )
    # A tar holds names up to 100 letters, so a long path is cut and told apart by its FNV-1a number.
    number = 2_166_136_261
    for byte in path.encode():
        number = ((number ^ byte) * 16_777_619) % 2**32
    name = re.sub(r"[^a-zA-Z0-9]+", "_", path.removeprefix("/api/"))
    return f"api/{name[:70]}_{number:08x}.{ending}"


def _asked(etch: str, path: str) -> tuple[bytes, list[dict[str, Any]]]:
    """The answer to a model, sound, picture or model's details asked for by name, and the credit for it."""
    if not path.startswith("/api/etch/"):
        raise ValueError(f"{path} is not one of Etch's, so it cannot be published.")
    address = f"{etch}/api/{path.removeprefix('/api/etch/')}"
    asked = urllib.parse.urlsplit(address)
    name = asked.path.rpartition("/")[2]
    if asked.path.endswith("/model.glb"):
        variant = urllib.parse.parse_qs(asked.query).get("variant", [""])[0]
        meta = f"{address.partition('/model.glb')[0]}/meta?variant={urllib.parse.quote(variant)}"
        return _get(address), [_checked("model", path, json.loads(_get(meta)))]
    if "/v1/models/" in asked.path and name == "meta":
        answer = _get(address)
        return answer, [_checked("model", path, json.loads(answer))]
    if "/v1/pictures/" in asked.path:
        # The look that was asked for is the one whose licence counts.
        look = urllib.parse.parse_qs(asked.query).get("look", [""])[0]
        meta = f"{etch}{asked.path}/meta?{urllib.parse.urlencode({'look': look})}"
        return _get(address), [_checked("picture", path, json.loads(_get(meta)))]
    if asked.path.endswith("/v1/canopy.png"):
        # Painted from models, so it is their licences that count.
        credits: list[dict[str, Any]] = []
        for leaf in urllib.parse.parse_qs(asked.query)["leaf"]:
            model, _, variant = leaf.partition(":")
            meta = f"{etch}/api/v1/models/{urllib.parse.quote(model)}/meta?variant={urllib.parse.quote(variant)}"
            credits.append(_checked("model", path, json.loads(_get(meta))))
        return _get(address), credits
    if asked.path.endswith("/sounds/best.wav"):
        # The take that was served, not another of the same name, is the one whose licence counts.
        wav, take = _best(address)
        if not take:
            raise ValueError(f"Etch has no sound for {path}.")
        return wav, [_checked("sound", path, json.loads(_get(f"{etch}/api/v1/sounds/{take}/meta")))]
    raise ValueError(f"{path} is not something that can be published.")


def _world(taxonomy: str, names: list[str]) -> bytes:
    """What the taxonomy says of these concepts, without their keywords and descriptions, which no game reads."""
    every = cast("list[dict[str, Any]]", json.loads(_get(f"{taxonomy}/api/v1/concepts"))["concepts"])
    cast_of = set(names)
    wanted: list[dict[str, Any]] = [{**c, "names": [], "description": ""} for c in every if c["name"] in cast_of]
    missing = set(names) - {c["name"] for c in wanted}
    if missing:
        raise ValueError(f"The taxonomy has no {', '.join(sorted(missing))}.")
    asked = urllib.parse.urlencode([("concept", c["id"]) for c in wanted])
    colouring = json.loads(_get(f"{taxonomy}/api/v1/colouring?{asked}"))
    return json.dumps({"concepts": wanted, "colouring": colouring}, sort_keys=True).encode()


def _clips(spoken: speech.Speech, lines: list[str], parts: list[str]) -> dict[str, Path]:
    """Every line's clip, made now if it has none."""
    if spoken.clips(lines, parts).making:
        spoken.wait()
    made = spoken.clips(lines, parts)
    if made.making:
        raise ValueError(f"{made.making} lines have no clip. Is strata-models running?")
    return {line: spoken.path_of(Path(address).stem) for line, address in made.clips.items()}


def build(
    manifest: Manifest,
    *,
    etch: str,
    spoken: speech.Speech,
    taxonomy: str = "",
    cards: Path,
    out: Path,
    encode: Callable[[bytes], bytes] = _mp3,
) -> Built:
    """Writes the bundle to `out`. The same content makes the same bytes, so its hash names it."""
    files: dict[str, bytes] = {}
    said: dict[str, str] = {}
    asked: dict[str, str] = {}  # where each thing asked for by name is kept, for `deploy-static` to check
    credits: list[dict[str, Any]] = [VOICE_CREDIT]
    for game in manifest.games:
        for ident in game.models:
            credits.append(_credit(etch, "model", ident))
            files[f"etch/models/{ident}.glb"] = _get(f"{etch}/api/v1/instances/{ident}/model.glb")
        for painted in game.painted:  # credited with the model it is painted from, which is in `models`
            ident_text, _, colour = painted.partition("#")
            address = f"{etch}/api/v1/instances/{int(ident_text)}/model.glb?colour=%23{colour}"
            files[f"etch/models/{int(ident_text)}-{colour}.glb"] = _get(address)
        for ident in game.sounds:
            credits.append(_credit(etch, "sound", ident))
            files[f"etch/sounds/{ident}.mp3"] = encode(_get(f"{etch}/api/v1/sounds/{ident}.wav"))
        for path in [*game.asks, *game.wants]:
            try:
                answer, found = _asked(etch, path)
            except urllib.error.HTTPError as e:
                if e.code != 404 or path not in game.wants:
                    raise
                continue
            credits += [credit for credit in found if credit not in credits]
            files[filed(path)] = encode(answer) if ".wav" in path else answer
            asked[path] = filed(path)
        for line, clip in _clips(spoken, game.lines, game.parts).items():
            name = f"speech/{clip.stem}.mp3"
            said[line] = name
            if name not in files:
                files[name] = encode(clip.read_bytes())
        card = cards / f"{game.slug}.jpg"
        if not card.is_file():
            raise ValueError(f"There is no card picture at {card}. Make it with scripts/render_card.py.")
        files[f"cards/{game.slug}.jpg"] = card.read_bytes()
        moving = card.with_suffix(".mp4")  # without one the card is left still
        if moving.is_file():
            files[f"cards/{game.slug}.mp4"] = moving.read_bytes()
    # The bundle holds one world, of every concept that any game asks about.
    if world := sorted({name for game in manifest.games for name in game.world}):
        files["api/theatre-world.json"] = _world(taxonomy, world)
        credits.append(WORDS_CREDIT)
    if asked:
        files["asked.json"] = json.dumps(asked, sort_keys=True).encode()
    files["speech.json"] = json.dumps(said, sort_keys=True).encode()
    files["credits.json"] = json.dumps(credits, indent=1).encode()

    packed = io.BytesIO()
    with tarfile.open(fileobj=packed, mode="w", format=tarfile.USTAR_FORMAT) as tar:
        for name in sorted(files):
            info = tarfile.TarInfo(name)  # owner, group and time stay zero: nothing of this machine
            info.size = len(files[name])
            info.mode = 0o644
            tar.addfile(info, io.BytesIO(files[name]))
    data = gzip.compress(packed.getvalue(), mtime=0)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_bytes(data)
    return Built(path=str(out), sha256=hashlib.sha256(data).hexdigest(), files=len(files), bytes=len(data))


ASSET = "pages-assets.tar.gz"  # the asset's name, whatever the bundle was written to


def release(built: Built, pin: Path) -> str:
    """Uploads the bundle as a release asset (with `gh`) and pins it in `pin`, which `scripts/deploy-static` reads.

    What is uploaded is a private copy that is checked against the hash, and the pin is written only once the release
    is seen to hold those bytes, so an upload that half failed is made good by running it again."""
    tag = f"pages-assets-{built.sha256[:12]}"
    data = Path(built.path).read_bytes()
    if hashlib.sha256(data).hexdigest() != built.sha256:
        raise ValueError(f"{built.path} changed after it was written; export again.")
    with tempfile.TemporaryDirectory() as folder:
        copy = Path(folder) / ASSET
        copy.write_bytes(data)
        held = _held(tag)
        if held is None:
            note = (
                "Models, sounds, voice clips and pictures for the static edition. Licences are in credits.json inside."
            )
            _gh("release", "create", tag, str(copy), "--title", tag, "--notes", note, "--latest=false")
        elif held.get(ASSET) != f"sha256:{built.sha256}":
            _gh("release", "upload", tag, str(copy), "--clobber")
    if (_held(tag) or {}).get(ASSET) != f"sha256:{built.sha256}":
        raise ValueError(f"The release {tag} does not hold the bundle; the pin is unchanged.")
    pinned = {"tag": tag, "file": ASSET, "sha256": built.sha256}
    pin.write_text(json.dumps(pinned, indent=1) + "\n", encoding="utf-8")
    return tag


def _gh(*arguments: str) -> None:
    subprocess.run(["gh", *arguments], check=True)  # noqa: S603, S607 - our own arguments


def _held(tag: str) -> dict[str, str] | None:
    """The assets of a release by name, with their digests; None when there is no such release."""
    view = ["gh", "release", "view", tag, "--json", "assets"]
    answer = subprocess.run(view, capture_output=True, check=False)  # noqa: S603
    if answer.returncode != 0:
        return None
    return {asset["name"]: str(asset.get("digest")) for asset in json.loads(answer.stdout)["assets"]}
