"""Ray-traces a game's card picture: one of its levels, lit by a low sun, with the name in solid letters over it.

    <python with bpy> scripts/render_card.py --font <a heavy .ttf, such as NotoSerif-Black> --out ~/.game/cards/post-island.jpg

Needs Blender's Python module (`bpy`), which the app does not depend on. It renders on the CPU, so it takes no GPU from
anything else. The models are the ones the game asks Etch for, by the same numbers (`web/publish.json`)."""

import argparse
import json
import math
import tempfile
import urllib.request
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).parent.parent
LEVEL = "green-15"  # the dragon, the feather that tickles it and the pond
# Number and scale of each model, as in `games/post-island/assets.ts`.
MODELS = {
    "tuppence": (5336, 1.1),
    "house": (4559, 0.1),
    "tree": (4132, 0.15),
    "pine": (4193, 0.14),
    "duck": (4169, 0.7),
    "parcel": (4798, 1.1),
    "dragon": (5391, 0.78),
    "feather": (4209, 2.2),
}


def linear(colour: str) -> tuple[float, float, float, float]:
    def channel(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = (channel(int(colour[i : i + 2], 16) / 255) for i in (1, 3, 5))
    return r, g, b, 1.0


def material(colour: str, roughness: float = 0.7, metallic: float = 0.0, glow: float = 0.0):
    made = bpy.data.materials.new(colour)
    made.use_nodes = True
    shader = made.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = linear(colour)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if glow:
        shader.inputs["Emission Color"].default_value = linear(colour)
        shader.inputs["Emission Strength"].default_value = glow
    return made


def box(at, size, colour, bevel=0.03, **look):
    bpy.ops.mesh.primitive_cube_add(size=1, location=at)
    thing = bpy.context.object
    thing.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    if bevel:
        thing.modifiers.new("bevel", "BEVEL").width = bevel
        thing.modifiers["bevel"].segments = 3
    thing.data.materials.append(material(colour, **look))
    return thing


def ball(at, radius, colour, **look):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=radius, location=at)
    thing = bpy.context.object
    thing.data.materials.append(material(colour, **look))
    bpy.ops.object.shade_smooth()
    return thing


class Etch:
    def __init__(self, url: str, folder: Path):
        self.url, self.folder = url, folder
        games = json.loads((ROOT / "web/publish.json").read_text())["games"]
        self.cleared = {ident for game in games for ident in game["models"]}

    def put(self, name: str, at, turn: float = 0.0) -> None:
        """A model standing at `at`; `turn` is the game's, 0 facing away from us and 90 to the right."""
        ident, scale = MODELS[name]
        # `game export` checks the licence of what `publish.json` lists, so the picture may use nothing else.
        if ident not in self.cleared:
            raise ValueError(f"Model {ident} is not in web/publish.json, so its licence is not checked.")
        file = self.folder / f"{ident}.glb"
        if not file.exists():
            with urllib.request.urlopen(f"{self.url}/api/v1/instances/{ident}/model.glb", timeout=60) as answer:  # noqa: S310
                file.write_bytes(answer.read())
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(file))
        new = [o for o in bpy.data.objects if o not in before]
        holder = bpy.data.objects.new(name, None)
        bpy.context.collection.objects.link(holder)
        for thing in new:
            if thing.parent is None:
                thing.parent = holder
        holder.location = at
        holder.scale = (scale, scale, scale)
        holder.rotation_euler.z = math.radians(180 - turn)


def island(etch: Etch, rows: list[str]) -> None:
    width, depth = len(rows[0]), len(rows)
    box((0, 0, -0.95), (width + 0.06, depth + 0.06, 1.3), "#c9925a", bevel=0.12)
    for y, row in enumerate(rows):
        for x, tile in enumerate(row):
            px, py = x - (width - 1) / 2, (depth - 1) / 2 - y
            if tile == "~":
                box((px, py, -0.24), (0.98, 0.98, 0.2), "#2fb4e6", roughness=0.05)
                if (x, y) == (width - 3, 2):  # one duck, as on the board
                    etch.put("duck", (px, py, -0.14), 120)
                continue
            box((px, py, -0.15), (0.97, 0.97, 0.3), "#86c552" if (x + y) % 2 else "#9bd66d", bevel=0.05)
            if tile == "T":
                etch.put("pine" if (x * 3 + y) % 2 else "tree", (px, py, 0), (x * 5 + y * 3) * 40)
            elif tile == "H":
                etch.put("house", (px, py, 0), 270)
                box((px - 0.05, py, 1.0), (0.05, 0.05, 0.55), "#6b5b4a")
                box((px + 0.14, py, 1.16), (0.36, 0.04, 0.23), "#d64545", bevel=0.01)
            elif tile == "G":
                box((px, py, 0.02), (0.72, 0.72, 0.05), "#d64545")
                etch.put("parcel", (px + 0.28, py - 0.3, 0.05), 20)
            elif tile == "R":
                etch.put("dragon", (px, py, 0), 235)
                for i in range(9):  # its breath, towards her
                    far = (i + 1) / 9
                    at = (
                        px - 0.25 - 0.75 * far,
                        py - 0.05 + 0.07 * math.sin(i * 3),
                        0.62 - 0.2 * far + 0.06 * math.sin(i * 5),
                    )
                    ball(at, 0.04 + 0.1 * far, ["#ff4a00", "#ff8000", "#ffb300"][i % 3], glow=1.1)
                lamp = bpy.data.lights.new("fire", "POINT")
                lamp.energy, lamp.color, lamp.shadow_soft_size = 45, (1.0, 0.45, 0.12), 0.25
                fire = bpy.data.objects.new("fire", lamp)
                fire.location = (px - 0.8, py - 0.35, 0.75)
                bpy.context.collection.objects.link(fire)
            elif tile == "r":
                box((px, py, 0.02), (0.78, 0.78, 0.04), "#fff3c4", bevel=0.01)
                etch.put("feather", (px, py, 0.08), 30)
    # She is on her way, a square along from the start, looking a little towards us.
    etch.put("tuppence", ((1 - (width - 1) / 2), (depth - 1) / 2 - 1 - 0.12, 0.0), 125)
    sea = box((0, -3, -1.75), (60, 24, 0.3), "#1f7fb5", bevel=0, roughness=0.12)
    bumps = sea.data.materials[0].node_tree
    noise = bumps.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 90
    bump = bumps.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.15
    bumps.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    bumps.links.new(bump.outputs["Normal"], bumps.nodes["Principled BSDF"].inputs["Normal"])


def sky() -> None:
    """Evening: gold at the horizon into deep blue, which also fills the shadows with blue."""
    world = bpy.context.scene.world or bpy.data.worlds.new("sky")
    bpy.context.scene.world = world
    world.use_nodes = True
    tree = world.node_tree
    where = tree.nodes.new("ShaderNodeTexCoord")
    split = tree.nodes.new("ShaderNodeSeparateXYZ")
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    tree.links.new(where.outputs["Generated"], split.inputs[0])
    # The camera looks down, so the "sky" it sees past the end of the sea is a little below level.
    band = tree.nodes.new("ShaderNodeMapRange")
    band.inputs["From Min"].default_value, band.inputs["From Max"].default_value = -0.31, -0.06
    tree.links.new(split.outputs["Z"], band.inputs["Value"])
    tree.links.new(band.outputs["Result"], ramp.inputs["Fac"])
    stops = ramp.color_ramp.elements
    stops[0].position, stops[0].color = 0.0, linear("#ffc46b")
    stops[1].position, stops[1].color = 0.95, linear("#223a85")
    for position, colour in ((0.2, "#fb7f6a"), (0.38, "#9457a8"), (0.6, "#3c4a9c")):
        stops.new(position).color = linear(colour)
    back = tree.nodes["Background"]
    tree.links.new(ramp.outputs["Color"], back.inputs["Color"])
    back.inputs["Strength"].default_value = 0.8


def sun(energy: float, colour, pitch: float, yaw: float, angle: float) -> None:
    lamp = bpy.data.lights.new("sun", "SUN")
    lamp.energy, lamp.color, lamp.angle = energy, colour, math.radians(angle)
    made = bpy.data.objects.new("sun", lamp)
    made.rotation_euler = (math.radians(pitch), 0, math.radians(yaw))
    bpy.context.collection.objects.link(made)


def camera(at, towards, lens: float):
    lens_data = bpy.data.cameras.new("camera")
    lens_data.lens = lens
    eye = bpy.data.objects.new("camera", lens_data)
    eye.location = at
    eye.rotation_euler = (Vector(towards) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(eye)
    bpy.context.scene.camera = eye
    return eye


def title(words: str, font: Path, eye) -> None:
    """Solid golden letters that face the camera, with a dark rim behind them so they read against the sky."""
    face = bpy.data.fonts.load(str(font))
    for name, offset, extrude, back, colour, look in (
        ("letters", 0.006, 0.09, 0.0, "#ffc83d", {"roughness": 0.25, "metallic": 0.6, "glow": 0.25}),
        ("rim", 0.04, 0.04, 0.12, "#3a1d52", {"roughness": 0.5}),
    ):
        curve = bpy.data.curves.new(name, "FONT")
        curve.body, curve.font, curve.align_x, curve.align_y = words, face, "CENTER", "CENTER"
        curve.size, curve.offset, curve.extrude, curve.bevel_depth = 1.0, offset, extrude, 0.008
        made = bpy.data.objects.new(name, curve)
        made.data.materials.append(material(colour, **look))
        bpy.context.collection.objects.link(made)
        # Placed in the camera's own space: up the picture and in front of it.
        made.parent = eye
        made.location = (0, 1.5, -10 - back)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--etch", default="http://127.0.0.1:8376")
    parser.add_argument("--font", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--samples", type=int, default=160)
    parser.add_argument("--width", type=int, default=1200)
    args = parser.parse_args()
    levels = json.loads((ROOT / "web/src/games/post-island/levels.json").read_text())["levels"]
    rows = next(level["map"] for level in levels if level["id"] == LEVEL)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    with tempfile.TemporaryDirectory() as folder:
        island(Etch(args.etch, Path(folder)), rows)
        sky()
        sun(3.6, (1.0, 0.74, 0.45), 55, -50, 2)  # low and warm from the left
        sun(1.6, (0.5, 0.65, 1.0), 60, 140, 8)  # cool rim from behind
        eye = camera((0.9, -9.1, 4.3), (0, 0.0, 0.62), 43)
        title("Post Island", args.font, eye)

        scene = bpy.context.scene
        scene.render.engine = "CYCLES"
        scene.cycles.samples = args.samples
        scene.cycles.use_denoising = True
        scene.render.resolution_x, scene.render.resolution_y = args.width, args.width * 630 // 1200
        scene.render.image_settings.file_format = "JPEG"
        scene.render.image_settings.quality = 90
        scene.view_settings.look = "AgX - Medium High Contrast"
        args.out.parent.mkdir(parents=True, exist_ok=True)
        scene.render.filepath = str(args.out.resolve())
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
