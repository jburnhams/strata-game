"""Ray-traces a game's card picture: one of its levels, lit by a low sun, with the name on a sign behind it.

    <python with bpy> scripts/render_card.py --font <a heavy .ttf, such as NotoSerif-Black> --out ~/.game/cards/post-island.jpg
    <python with bpy> scripts/render_card.py ... --animate --out ~/.game/cards/post-island.mp4   (needs ffmpeg)
    <python with bpy> scripts/render_card.py --game treasure-maze --font <the same> --out ~/.game/cards/treasure-maze.jpg

Needs Blender's Python module (`bpy`), which the app does not depend on. It renders on the CPU, so it takes no GPU from
anything else. The models are the ones the game asks Etch for, by the same numbers (`web/publish.json`)."""

import argparse
import json
import math
import random
import subprocess
import tempfile
import urllib.request
from collections.abc import Callable
from pathlib import Path

import bpy
from mathutils import Vector

ROOT = Path(__file__).parent.parent
LEVEL = "green-15"  # the dragon, the feather that tickles it and the pond
# Number and scale of each model, as in `games/post-island/assets.ts`.
MODELS = {
    "tuppence": (5336, 1.1),
    "house": (5627, 0.1),
    "tree": (5542, 0.15),
    "pine": (5543, 0.14),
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

    def put(self, name: str, at, turn: float = 0.0):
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
        return holder


Move = Callable[[float], None]
"""Puts the things that move where they are `t` of the way round their loop."""


def bobbing(thing, rise: float, sway: float = 0.0, turns: int = 1, phase: float = 0.0) -> Move:
    at, lean = thing.location.copy(), thing.rotation_euler.copy()

    def move(t: float) -> None:
        swing = math.sin(math.tau * (turns * t + phase))
        thing.location.z = at.z + rise * swing
        thing.rotation_euler.y = lean.y + sway * swing

    return move


def island(etch: Etch, rows: list[str]) -> list[Move]:
    moves: list[Move] = []
    width, depth = len(rows[0]), len(rows)
    box((0, 0.5, -0.95), (width + 0.06, depth + 1.06, 1.3), "#c9925a", bevel=0.12)
    for x in range(width):  # a strip behind the board, for the sign
        box(
            (x - (width - 1) / 2, (depth + 1) / 2, -0.15),
            (0.97, 0.97, 0.3),
            "#86c552" if x % 2 else "#9bd66d",
            bevel=0.05,
        )
    for y, row in enumerate(rows):
        for x, tile in enumerate(row):
            px, py = x - (width - 1) / 2, (depth - 1) / 2 - y
            if tile == "~":
                box((px, py, -0.24), (0.98, 0.98, 0.2), "#2fb4e6", roughness=0.05)
                if (x, y) == (width - 3, 2):  # one duck, as on the board
                    duck = etch.put("duck", (px, py, -0.14), 120)

                    def swim(t: float, duck=duck, px=px, py=py) -> None:  # round and round its square
                        angle = math.tau * t
                        duck.location = (px + 0.17 * math.cos(angle), py + 0.17 * math.sin(angle), -0.14)
                        duck.rotation_euler.z = angle + math.pi

                    moves.append(swim)
                continue
            box((px, py, -0.15), (0.97, 0.97, 0.3), "#86c552" if (x + y) % 2 else "#9bd66d", bevel=0.05)
            if tile == "T":
                tree = etch.put("pine" if (x * 3 + y) % 2 else "tree", (px, py, 0), (x * 5 + y * 3) * 40)
                moves.append(bobbing(tree, 0.0, 0.05, phase=x * 0.2))
            elif tile == "H":
                etch.put("house", (px, py, 0), 270)
                box((px - 0.05, py, 1.0), (0.05, 0.05, 0.55), "#6b5b4a")
                box((px + 0.14, py, 1.16), (0.36, 0.04, 0.23), "#d64545", bevel=0.01)
            elif tile == "G":
                box((px, py, 0.02), (0.72, 0.72, 0.05), "#d64545")
                parcel = etch.put("parcel", (px + 0.28, py - 0.3, 0.05), 20)
                moves.append(bobbing(parcel, 0.03, 0.12, turns=4))
            elif tile == "R":
                dragon = etch.put("dragon", (px, py, 0), 235)
                moves.append(bobbing(dragon, 0.04, 0.05, turns=2))
                for i in range(9):  # its breath, towards her
                    far = (i + 1) / 9
                    at = (
                        px - 0.25 - 0.75 * far,
                        py - 0.05 + 0.07 * math.sin(i * 3),
                        0.62 - 0.2 * far + 0.06 * math.sin(i * 5),
                    )
                    puff = ball(at, 0.04 + 0.1 * far, ["#ff4a00", "#ff8000", "#ffb300"][i % 3], glow=1.1)

                    def breathe(t: float, puff=puff, far=far, px=px, py=py) -> None:  # puffs drifting out and swelling
                        along = (far + 2 * t) % 1.0
                        puff.location = (
                            px - 0.25 - 0.75 * along,
                            py - 0.05 + 0.07 * math.sin(math.tau * (along * 2 + t)),
                            0.62 - 0.2 * along + 0.05 * math.sin(math.tau * (along * 3 - t * 4)),
                        )
                        size = (0.04 + 0.1 * along) / (0.04 + 0.1 * far) * min(1.0, 5 * (1 - along))
                        puff.scale = (size, size, size)

                    moves.append(breathe)
                lamp = bpy.data.lights.new("fire", "POINT")
                lamp.energy, lamp.color, lamp.shadow_soft_size = 45, (1.0, 0.45, 0.12), 0.25
                fire = bpy.data.objects.new("fire", lamp)
                fire.location = (px - 0.8, py - 0.35, 0.75)
                bpy.context.collection.objects.link(fire)
            elif tile == "r":
                box((px, py, 0.02), (0.78, 0.78, 0.04), "#fff3c4", bevel=0.01)
                feather = etch.put("feather", (px, py, 0.08), 30)
                moves.append(bobbing(feather, 0.04, 0.3, turns=2))
    # She is on her way, a square along from the start, looking a little towards us.
    start = ((1 - (width - 1) / 2), (depth - 1) / 2 - 1 - 0.12, 0.0)
    robot = etch.put("tuppence", start, 125)

    def roll(t: float) -> None:  # up to the dragon's breath, a think, and back
        along = 0.35 * (1 - math.cos(math.tau * t)) / 2
        robot.location = (start[0] + along, start[1], 0.03 * abs(math.sin(math.tau * t * 6)))
        robot.rotation_euler.y = 0.08 * math.sin(math.tau * t * 3)

    moves.append(roll)
    sea = box((0, -3, -1.75), (60, 24, 0.3), "#1f7fb5", bevel=0, roughness=0.12)
    sea.name = "sea"
    bumps = sea.data.materials[0].node_tree
    noise = bumps.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = 90
    bump = bumps.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.25
    bump.inputs["Distance"].default_value = 0.15
    bumps.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    bumps.links.new(bump.outputs["Normal"], bumps.nodes["Principled BSDF"].inputs["Normal"])
    return moves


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


RED, CREAM, GOLD, BLUE, TIMBER = "#c8202a", "#fff3d6", "#f2b632", "#2456a8", "#7a4a2b"


def letters(words: str, face, size: float, at, colour: str, depth: float = 0.035, **look):
    """Solid lettering standing upright, facing us."""
    curve = bpy.data.curves.new(words, "FONT")
    curve.body, curve.font, curve.align_x, curve.align_y = words, face, "CENTER", "CENTER"
    curve.size, curve.extrude, curve.bevel_depth, curve.offset = size, depth, size * 0.008, size * 0.006
    made = bpy.data.objects.new(words, curve)
    made.data.materials.append(material(colour, **look))
    made.location, made.rotation_euler = at, (math.radians(90), 0, 0)
    bpy.context.collection.objects.link(made)
    return made


def rod(at, radius: float, length: float, colour: str, along_y: bool = False, **look):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64, radius=radius, depth=length, location=at)
    thing = bpy.context.object
    if along_y:
        thing.rotation_euler.x = math.radians(90)
    thing.modifiers.new("bevel", "BEVEL").width = min(0.025, radius / 3)
    thing.data.materials.append(material(colour, **look))
    return thing


def envelope(at, size: float, roll: float, yaw: float):
    holder = bpy.data.objects.new("envelope", None)
    bpy.context.collection.objects.link(holder)
    paper = box((0, 0, 0), (size, 0.03, size * 0.64), CREAM, bevel=0.008)
    w, h = size / 2 - 0.02, size * 0.32 - 0.02
    parts = [paper]
    for side in (-1, 1):  # the folds of the flap
        length, tilt = math.hypot(w, h), math.atan2(h, w)
        fold = box((side * w / 2, -0.022, h / 2), (length, 0.008, 0.014), "#b08d57", bevel=0)
        fold.rotation_euler.y = side * tilt
        parts.append(fold)
    parts.append(rod((0, -0.03, 0.0), size * 0.075, 0.02, RED, along_y=True, roughness=0.35))  # the seal
    for part in parts:
        part.parent = holder
    holder.location = at
    holder.rotation_euler = (0, math.radians(roll), math.radians(yaw))
    return holder


def sign(words: str, font: Path, y: float, size: float = 0.82, post: bool = True, hang: bool = False) -> None:
    """The name as the island's post office sign: red enamel with an airmail edge, on two posts at the back, or
    with `hang` on two chains from somewhere above."""
    face = bpy.data.fonts.load(str(font))
    wide, tall, middle = 5.1, 1.25, 1.92
    for x in (-wide / 2 + 0.35, wide / 2 - 0.35):
        if hang:
            chain((x, y, middle + tall / 2 + 0.17))
            continue
        rod((x, y + 0.12, middle / 2), 0.09, middle, TIMBER)
        ball((x, y + 0.12, middle + tall / 2 + 0.22), 0.13, GOLD, roughness=0.25, metallic=0.7)
        rod((x, y + 0.12, middle + tall / 2 + 0.05), 0.05, 0.24, TIMBER)
    box((0, y, middle), (wide + 0.3, 0.14, tall + 0.3), CREAM, bevel=0.06, roughness=0.3)
    # Airmail stripes all the way round: red and blue, slanted.
    step = 0.27
    for edge in (middle + tall / 2 + 0.065, middle - tall / 2 - 0.065):
        for i in range(int((wide + 0.1) / step)):
            stripe = box(
                (-wide / 2 + 0.11 + i * step, y - 0.075, edge), (0.12, 0.012, 0.15), RED if i % 2 else BLUE, bevel=0
            )
            stripe.rotation_euler.y = math.radians(30)
    for x in (-wide / 2 - 0.065, wide / 2 + 0.065):
        for i in range(int(tall / step)):
            stripe = box(
                (x, y - 0.075, middle - tall / 2 + 0.17 + i * step),
                (0.12, 0.012, 0.12),
                RED if i % 2 else BLUE,
                bevel=0,
            )
            stripe.rotation_euler.y = math.radians(30)
    box((0, y - 0.05, middle), (wide, 0.1, tall), RED, bevel=0.03, roughness=0.25)
    letters(words.upper(), face, size, (0.02, y - 0.14, middle - 0.02), CREAM, roughness=0.35, glow=0.12)
    for z in (middle + 0.43, middle - 0.43):
        box((0, y - 0.105, z), (wide - 0.3, 0.02, 0.028), GOLD, bevel=0, roughness=0.25, metallic=0.7)
    # A round postmark hung on the top edge, with an envelope on it.
    top = middle + tall / 2 + 0.22
    rod((0, y - 0.08, top), 0.36, 0.1, GOLD, along_y=True, roughness=0.25, metallic=0.7)
    rod((0, y - 0.13, top), 0.3, 0.04, RED, along_y=True, roughness=0.25)
    if post:
        envelope((0, y - 0.17, top), 0.4, 0, 0)
    else:
        ball((0, y - 0.17, top), 0.17, GOLD, roughness=0.2, metallic=0.8)


def chain(at, links: int = 9) -> None:
    """Brass links going up from `at`, every other one turned edge on."""
    x, y, z = at
    for i in range(links):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.09, minor_radius=0.024, location=(x, y, z + 0.13 * i))
        link = bpy.context.object
        link.rotation_euler = (math.radians(90), 0, math.radians(90) if i % 2 else 0)
        link.data.materials.append(material(GOLD, roughness=0.3, metallic=0.8))


def board(words: str, font: Path, out: Path, samples: int) -> None:
    """The hanging sign alone on nothing, seen from the front, to lay over a picture taken in the game."""
    sign(words, font, 0, 0.6 if len(words) > 11 else 0.7, post=False, hang=True)
    world = bpy.data.worlds.new("soft")
    bpy.context.scene.world = world
    world.use_nodes = True
    back = world.node_tree.nodes["Background"]
    back.inputs["Color"].default_value = (1.0, 0.86, 0.68, 1.0)
    back.inputs["Strength"].default_value = 0.55
    sun(2.6, (1.0, 0.85, 0.65), 50, -35, 4)
    eye = camera((0, -10, 2.1), (0, 0, 2.1), 50)
    eye.data.type, eye.data.ortho_scale = "ORTHO", 5.8
    shot = bpy.context.scene
    shot.render.engine, shot.cycles.samples, shot.cycles.use_denoising = "CYCLES", samples, True
    shot.render.resolution_x, shot.render.resolution_y = 1200, 460
    shot.render.film_transparent = True
    shot.render.image_settings.file_format, shot.render.image_settings.color_mode = "PNG", "RGBA"
    shot.render.filepath = str(out.resolve())
    bpy.ops.render.render(write_still=True)


def postbox(at) -> None:
    """A red pillar box of our own: no crest or lettering of any real post office."""
    x, y, z = at
    rod((x, y, z + 0.05), 0.2, 0.1, "#23242a", roughness=0.4)
    rod((x, y, z + 0.42), 0.17, 0.66, RED, roughness=0.2)
    rod((x, y, z + 0.78), 0.21, 0.08, RED, roughness=0.2)
    top = ball((x, y, z + 0.81), 0.19, RED, roughness=0.2)
    top.scale.z = 0.5
    box((x, y - 0.165, z + 0.6), (0.19, 0.03, 0.035), "#151515", bevel=0.005)
    box((x, y - 0.172, z + 0.4), (0.13, 0.02, 0.16), CREAM, bevel=0.005)


def scene(etch: Etch, font: Path, rows: list[str]) -> list[Move]:
    """Everything in the picture that is a thing: the island with its models, the sign, the pillar box and the post."""
    moves = island(etch, rows)
    sign("Post Island", font, (len(rows) + 1) / 2)
    postbox((len(rows[0]) / 2 - 0.55, (len(rows) + 1) / 2 - 0.45, 0))
    for at, size, roll, yaw in (
        ((-3.35, 0.2, 2.0), 0.55, -18, 20),
        ((3.4, 0.6, 1.75), 0.5, 16, -22),
        ((3.05, -0.4, 2.75), 0.36, -10, -12),
    ):
        moves.append(bobbing(envelope(at, size, roll, yaw), 0.12, 0.25, phase=at[0] / 7))
    return moves


def maze(font: Path) -> list[Move]:
    """The Treasure Maze: one of its mazes in clipped hedges, the hero at its start and the chest open at the end."""
    levels = json.loads((ROOT / "web/src/games/treasure-maze/levels.json").read_text())
    level = next(level for level in levels if level["id"] == "find-2")
    grid, side = level["grid"], len(level["grid"])
    cell = 0.62

    def at(x: int, y: int) -> tuple[float, float]:
        return (x - (side - 1) / 2) * cell, ((side - 1) / 2 - y) * cell

    box((0, 0.45, -0.62), (side * cell + 0.1, side * cell + 1.0, 0.9), "#c9925a", bevel=0.12)
    box((0, 0.45, -0.1), (side * cell + 0.1, side * cell + 1.0, 0.2), "#8ccb5e", bevel=0.05)
    dice = random.Random(3)  # noqa: S311
    for y, row in enumerate(grid):
        for x, mark in enumerate(row):
            px, py = at(x, y)
            if mark != "#":
                continue
            green = "#2e7d32" if (x + y) % 2 else "#33691e"
            box((px, py, 0.14), (cell, cell, 0.28), green, bevel=0.08)
            for _ in range(14):  # leaves standing out of the clipped top and sides
                where = (px + dice.uniform(-0.45, 0.45) * cell, py + dice.uniform(-0.45, 0.45) * cell, 0.27)
                ball(where, dice.uniform(0.04, 0.08), dice.choice(["#43a047", "#388e3c", "#66bb6a", green]))
    px, py = at(level["treasure"]["x"], level["treasure"]["y"])
    box((px, py, 0.13), (0.38, 0.28, 0.24), TIMBER, bevel=0.03)
    lid = box((px, py + 0.19, 0.34), (0.4, 0.06, 0.27), "#a0672f", bevel=0.02)
    lid.rotation_euler.x = math.radians(-20)
    box((px, py - 0.145, 0.19), (0.08, 0.02, 0.1), GOLD, bevel=0.005, metallic=0.8, roughness=0.25)
    for _ in range(16):
        where = (px + dice.uniform(-0.14, 0.14), py + dice.uniform(-0.09, 0.09), 0.27 + dice.uniform(0, 0.05))
        ball(where, 0.045, GOLD, metallic=0.8, roughness=0.2, glow=0.25)
    coins = [thing for thing in bpy.data.objects if thing.location.z > 0.26 and thing.location.z < 0.33]
    coins = [thing for thing in coins if abs(thing.location.x - px) < 0.2 and abs(thing.location.y - py) < 0.2]
    lamp = bpy.data.lights.new("gold", "POINT")
    lamp.energy, lamp.color, lamp.shadow_soft_size = 8, (1.0, 0.75, 0.25), 0.2
    shine = bpy.data.objects.new("gold", lamp)
    shine.location = (px, py, 0.75)
    bpy.context.collection.objects.link(shine)
    chest_top = lamp
    px, py = at(level["start"]["x"], level["start"]["y"])
    hero = bpy.data.objects.new("hero", None)
    bpy.context.collection.objects.link(hero)
    before = set(bpy.data.objects)
    rod((px, py, 0.2), 0.17, 0.4, "#e53935", roughness=0.35)
    ball((px, py, 0.55), 0.18, "#ffcc80", roughness=0.5)
    for dx in (-0.065, 0.065):
        ball((px + dx, py - 0.165, 0.58), 0.028, "#23242a", roughness=0.2)
    ball((px, py - 0.18, 0.52), 0.04, "#ff8a65")
    for thing in set(bpy.data.objects) - before:
        thing.parent = hero
        thing.location.x -= px
        thing.location.y -= py
    hero.location = (px, py, 0)
    way = [at(x, y) for x, y in route(grid, (level["start"]["x"], level["start"]["y"]), level["treasure"])]
    back = side * cell / 2 + 0.5
    sign("Treasure Maze", font, back, 0.6, post=False)
    box((0, -3, -1.3), (60, 24, 0.3), "#4f9a3c", bevel=0, roughness=0.9)  # the lawn all round
    rest = [coin.location.z for coin in coins]

    def walk(t: float) -> None:  # there, a hop by the treasure, and home
        there = min(1.0, t / 0.4) if t < 0.6 else max(0.0, 1 - (t - 0.6) / 0.4)
        step = there * (len(way) - 1.6)  # stops short of the chest
        i = min(int(step), len(way) - 2)
        share = step - i
        (ax, ay), (bx, by) = way[i], way[i + 1]
        cheering = 0.4 <= t < 0.6
        lift = 0.22 * abs(math.sin(math.tau * (t - 0.4) * 5)) if cheering else 0.04 * abs(math.sin(step * math.pi * 2))
        hero.location = (ax + (bx - ax) * share, ay + (by - ay) * share, lift)
        for i, (coin, z) in enumerate(zip(coins, rest, strict=True)):
            coin.location.z = z + (0.3 * abs(math.sin(math.tau * (t * 10 + i / 7))) if cheering else 0.0)
        chest_top.energy = 30 if cheering else 8

    return [walk]


def route(grid: list[str], start: tuple[int, int], goal: dict[str, int]) -> list[tuple[int, int]]:
    """The cells from the start to the treasure, both included."""
    paths = [[start]]
    seen = {start}
    for path in paths:
        x, y = path[-1]
        if (x, y) == (goal["x"], goal["y"]):
            return path
        for nx, ny in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
            if grid[ny][nx] != "#" and (nx, ny) not in seen:
                seen.add((nx, ny))
                paths.append([*path, (nx, ny)])
    raise ValueError("The treasure cannot be reached.")


def write_models(folder: Path, etch: Etch, font: Path, rows: list[str]) -> None:
    """The picture's own things as GLB files, each alone and all together, to be filed in Etch."""
    folder.mkdir(parents=True, exist_ok=True)
    pieces = {
        "sign": lambda: sign("Post Island", font, 0),
        "pillar-box": lambda: postbox((0, 0, 0)),
        "envelope": lambda: envelope((0, 0, 0.16), 0.5, 0, 0),
        "title-scene": lambda: scene(etch, font, rows),
    }
    for name, build in pieces.items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        build()
        for thing in list(bpy.data.objects):
            if thing.name == "sea" or thing.type == "LIGHT":  # the setting, not the things in it
                bpy.data.objects.remove(thing)
        # Lettering is a curve until it is made into a mesh, which is all a GLB holds.
        curves = [thing for thing in bpy.data.objects if thing.type == "FONT"]
        if curves:
            bpy.ops.object.select_all(action="DESELECT")
            for thing in curves:
                thing.select_set(True)
            bpy.context.view_layer.objects.active = curves[0]
            bpy.ops.object.convert(target="MESH")
        bpy.ops.export_scene.gltf(
            filepath=str((folder / f"{name}.glb").resolve()), export_format="GLB", export_apply=True
        )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--game", default="post-island", choices=["post-island", "treasure-maze"])
    parser.add_argument("--etch", default="http://127.0.0.1:8376")
    parser.add_argument("--font", type=Path, required=True)
    parser.add_argument("--out", type=Path, help="the picture to render")
    parser.add_argument("--models", type=Path, help="write the picture's things as GLB files into this folder instead")
    parser.add_argument("--board", help="render only a hanging sign with these words, as a transparent PNG at --out")
    parser.add_argument("--animate", action="store_true", help="render a short loop as an mp4 instead of a still")
    parser.add_argument("--frames", type=int, default=72)
    parser.add_argument("--fps", type=int, default=15)
    parser.add_argument("--samples", type=int, help="160 for a still, 32 for a loop")
    parser.add_argument("--width", type=int, help="1200 for a still, 720 for a loop")
    args = parser.parse_args()
    args.samples = args.samples or (32 if args.animate else 160)
    args.width = args.width or (720 if args.animate else 1200)
    levels = json.loads((ROOT / "web/src/games/post-island/levels.json").read_text())["levels"]
    rows = next(level["map"] for level in levels if level["id"] == LEVEL)

    if not args.out and not args.models:
        parser.error("give --out or --models")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if args.board and not args.out:
        parser.error("--board needs --out")
    if args.board:
        board(args.board, args.font, args.out, args.samples)
        return
    with tempfile.TemporaryDirectory() as folder:
        etch = Etch(args.etch, Path(folder))
        if args.models:
            write_models(args.models, etch, args.font, rows)
            return
        moves = maze(args.font) if args.game == "treasure-maze" else scene(etch, args.font, rows)
        sky()
        sun(3.6, (1.0, 0.74, 0.45), 55, -50, 2)  # low and warm from the left
        sun(1.6, (0.5, 0.65, 1.0), 60, 140, 8)  # cool rim from behind
        if args.game == "treasure-maze":  # higher, to see down between the hedges
            camera((0.8, -10.2, 7.0), (0, 0.4, 1.25), 44)
        else:
            camera((0.9, -10.1, 5.1), (0, 0.4, 1.0), 44)

        shot = bpy.context.scene
        shot.render.engine = "CYCLES"
        shot.cycles.samples = args.samples
        shot.cycles.use_denoising = True
        shot.render.resolution_x, shot.render.resolution_y = args.width, args.width * 630 // 1200 // 2 * 2
        shot.render.image_settings.file_format = "JPEG"
        shot.render.image_settings.quality = 90
        shot.view_settings.look = "AgX - Medium High Contrast"
        args.out.parent.mkdir(parents=True, exist_ok=True)
        if not args.animate:
            shot.render.filepath = str(args.out.resolve())
            bpy.ops.render.render(write_still=True)
            return
        shot.render.use_persistent_data = True
        shot.render.image_settings.file_format = "PNG"
        frames = Path(folder) / "frames"
        for frame in range(args.frames):
            for move in moves:
                move(frame / args.frames)
            shot.render.filepath = str(frames / f"{frame:04}.png")
            bpy.ops.render.render(write_still=True)
        encode = ["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(args.fps), "-i", str(frames / "%04d.png")]
        encode += ["-c:v", "libx264", "-preset", "slow", "-crf", "26", "-pix_fmt", "yuv420p"]
        encode += ["-movflags", "+faststart", str(args.out.resolve())]
        subprocess.run(encode, check=True)  # noqa: S603


if __name__ == "__main__":
    main()
