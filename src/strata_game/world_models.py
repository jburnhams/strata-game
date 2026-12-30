"""strata-etch's models as OpenUSD files a world can refer to (`game world-usd --models`).

Each model is asked for once in each colour and material the town uses it in, in full detail, and written beside the world
under `models/`. OpenUSD files hold no pictures here yet, so a material with a picture is painted its average colour, and
the report says which models that was done to. A model Etch does not have leaves the thing its plain boxes.

A building is asked for at its published size first, so that its rooms fit inside it. Etch makes most of them so; the ones
with a fixed shape (a clock tower, a bandstand) come as they are and are scaled, as everything else is."""

import hashlib
import http.client
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path

from strata_game import settings
from strata_game.world_things import Thing

TIMEOUT_S = 120.0  # a model made to order in new materials takes Etch a while the first time


def address(t: Thing) -> str | None:
    """The path of a thing's model in Etch, asked for as the web app does (`etchModelUrl` in `web/src/api.ts`)."""
    return _path(t, "models", {})


def measured_address(t: Thing, in_a_row: bool = False) -> str | None:
    """The path of a building made to its published size, which Etch makes to the centimetre. A model turned a quarter
    round is asked for as wide as the building is deep; one turned part of the way cannot fit its walls. One `in_a_row` is asked to keep between its side walls."""
    quarters, askew = divmod(t.model.hint.yaw_deg, 90)
    if t.kind != "building" or t.size is None or askew:
        return None
    width, depth = (t.size.depth, t.size.width) if quarters % 2 else (t.size.width, t.size.depth)
    sides = {"width": width, "depth": depth, "height": t.size.height}
    asked = {side: f"{round(metres, 2):g}" for side, metres in sides.items()}
    if in_a_row and not quarters % 2:  # turned, its model's sides are the building's front and back
        asked["joined"] = "true"
    return _path(t, "buildings", asked)


def _path(t: Thing, route: str, sides: dict[str, str]) -> str | None:
    asset, hint = t.model.asset, t.model.hint
    if asset is None or not asset.etch_name:
        return None
    asked = {"variant": asset.variant, "colour": hint.colour, "material": hint.material, **sides}
    asked |= {f"colour.{part}": shade for part, shade in asset.part_colours.items()}
    asked |= {f"material.{part}": made_of for part, made_of in asset.part_materials.items()}
    query = urllib.parse.urlencode({k: v for k, v in sorted(asked.items()) if v})
    name = urllib.parse.quote(asset.etch_name, safe="")
    return f"/api/v1/{route}/{name}/model.glb" + (f"?{query}" if query else "")


def _get(url: str, none: tuple[int, ...] = (404,)) -> bytes | None:
    """The bytes at `url`, or None when Etch has no such model. Etch being away is an error: half a town is no use."""
    try:
        with urllib.request.urlopen(url, timeout=TIMEOUT_S) as answer:  # noqa: S310 - the operator's own Etch
            return answer.read()
    except urllib.error.HTTPError as e:
        with e:
            if e.code in none:
                return None
            raise ValueError(f"Etch answered {e.code} for {url}") from e
    except (OSError, http.client.HTTPException) as e:  # the second when an answer is cut short
        raise ValueError(f"Etch is not reachable for {url}: {e}") from e


def painted(glb: bytes) -> tuple[bytes, bool]:
    """`glb` with the average colour of each picture in place of the picture, and whether it had any."""
    from strata_python.model3d import gltf
    from strata_python.model3d.normalize import generalize_materials

    doc, binary = gltf.split_glb(glb)
    if not doc.get("images"):
        return glb, False
    for i, material in enumerate(doc["materials"]):
        material["name"] = f"{material.get('name') or 'material'}_{i}"  # hints are by name, and names may repeat
    hints = {m["name"]: "generic" for m in doc["materials"]}
    return generalize_materials(gltf.join_glb(doc, binary), material_hints=hints).glb, True


@dataclass(frozen=True)
class Made:
    name: str  # its file's
    to_size: bool  # its walls are already where the world says, so it is not scaled


class Models:
    """The models of one world, kept in `folder`/models as they are asked for."""

    def __init__(self, folder: Path, etch: str | None = None) -> None:
        self.folder, self.etch = folder / "models", (settings.etch_url() if etch is None else etch).rstrip("/")
        self.files: dict[str, str | None] = {}
        self.pictures: set[str] = set()

    def file(self, t: Thing, in_a_row: bool = False) -> Made | None:
        """The file with this thing's model, or None when it has none."""
        path, measured = address(t), measured_address(t, in_a_row)
        if path is None:
            return None
        # A 400 is a building of a fixed shape, or walls Etch cannot make that high; a 404, one nobody has approved.
        if measured and (name := self._kept(measured, (400, 404))):
            return Made(name, True)
        name = self._kept(path, (404,))
        return Made(name, False) if name else None

    def _kept(self, path: str, none: tuple[int, ...]) -> str | None:
        if path not in self.files:
            self.files[path] = self._made(path, none)
        return self.files[path]

    def _made(self, path: str, none: tuple[int, ...]) -> str | None:
        from strata_python.model3d.usd import glb_to_usd

        glb = _get(self.etch + path, none)
        if glb is None:
            return None
        parts = urllib.parse.urlsplit(path)
        variant = dict(urllib.parse.parse_qsl(parts.query)).get("variant", "")
        words = f"{urllib.parse.unquote(parts.path.split('/')[4])} {variant}"
        slug = re.sub(r"[^a-z0-9]+", "-", words.lower()).strip("-")
        name = f"{slug}-{hashlib.sha256(path.encode()).hexdigest()[:8]}.usdc"
        try:
            plain, had_pictures = painted(glb)
            glb_to_usd(plain, self.folder / name, allow_drop_textures=True)
        except (ValueError, KeyError, json.JSONDecodeError) as e:
            raise ValueError(f"The model at {path} cannot be written as OpenUSD: {e}") from e
        if had_pictures:
            self.pictures.add(slug)
        return name

    @property
    def missing(self) -> list[str]:
        # A building not made to size is asked for again as it is, so it is only missing if that is.
        asked = {path: name for path, name in self.files.items() if not path.startswith("/api/v1/buildings/")}
        return sorted(path for path, name in asked.items() if name is None)
