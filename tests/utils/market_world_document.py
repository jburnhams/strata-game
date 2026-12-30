"""Market World as a JSON-LD game world document, for strata-taxonomy to keep.

`uv run python tests/utils/market_world_document.py FILE` writes it from `strata_game.world`. It is the bridge from one
home to the other: once strata-game reads Market World from strata-taxonomy, `world.py`'s own copy goes and so does this.
The form is strata-taxonomy's (`docs/game-worlds.md` there), which also checks it and adds the JSON-LD context.

What is left out is not part of the world: cameras, where a player appears, streaming chunks and unlock levels."""

import json
import re
import sys
from pathlib import Path
from typing import Any

from strata_python.model3d.town import AssetRef

from strata_game import world

THING = "urn:strata:instance:"
TOWN = f"{THING}market-town"
WORLD = "urn:strata:world:market-town"
STREET_FURNITURE = {"lamp", "bench", "fountain", "postbox", "bollard"}
CONCEPTS = {"lamp": "street_lamp"}
CONTAINERS = {"cabinet", "oven"}
JOINTS = {"prismatic": "slide", "revolute": "hinge"}

type Node = dict[str, Any]


def iri(*parts: str) -> str:
    return THING + "-".join(re.sub(r"[^a-z0-9]+", "-", p.lower()).strip("-") for p in parts)


def n(value: float) -> float:
    return round(value, 4) + 0.0  # never -0.0


def pose(of: str | None, x: float, y: float, z: float, yaw: float = 0.0) -> Node:
    out: Node = {"of": of} if of else {}
    return out | {k: n(v) for k, v in (("x", x), ("y", y), ("z", z), ("yaw", yaw)) if n(v)}


def size(width: float, height: float | None, depth: float) -> Node:
    return {"width": n(width)} | ({"height": n(height)} if height else {}) | {"depth": n(depth)}


def drawn(asset: AssetRef | None, hint: world.WorldAssetHint | None) -> Node:
    """How Etch draws a thing. `complexity` is left out: it is how much detail a visitor asked for."""
    out: Node = {}
    if asset is not None:
        out["asset"] = asset.model_dump(exclude_defaults=True)
        params = {k: v for k, v in out["asset"].pop("params", {}).items() if k != "complexity"}
        if params:
            out["asset"]["params"] = params
    if hint is not None and (said := hint.model_dump(exclude_defaults=True)):
        out["hint"] = said
    return {"model": out} if out else {}


def document() -> Node:
    slices = {tier: world.build_district_slice(complexity=tier, seed=0) for tier in (1, 2, 3, 4, 5)}
    full = slices[5]
    town = full.town
    things: list[Node] = [
        {"id": TOWN, "type": "town", "name": full.name, "inside": WORLD, "pose": {}, "size": size(112, None, 80)}
    ]
    add = things.append
    district_of: dict[str, str] = {}
    for d in full.districts:
        add({"id": iri(d.id), "type": "district", "name": d.name, "description": d.summary, "partOf": TOWN})
        district_of |= dict.fromkeys(d.building_ids, iri(d.id))

    node_ids = {node.id: iri("node", node.id.removeprefix("n_")) for node in town.network.nodes}
    for patch in town.grid.patches:
        kind = {"main_street": "road", "bridge": "bridge"}.get(patch.name, "ground-patch")
        node: Node = {"id": iri(patch.name), "type": kind, "inside": TOWN, "surface": patch.surface}
        if patch.name in ("main_street", "river"):
            node["name"] = patch.name.replace("_", " ").title()
        if patch.name == "river":
            flow = town.environment.river_flow_dir
            node["flow"] = {"x": flow[0], "z": flow[1]}
        node["pose"] = pose(None, patch.x, patch.y, patch.z)
        node["size"] = size(patch.width_m, None, patch.depth_m)
        add(node)
    for spot in town.network.nodes:
        kind = "junction" if spot.kind == "junction" else "network-node"
        add({"id": node_ids[spot.id], "type": kind, "inside": TOWN, "pose": pose(None, spot.x, spot.y, spot.z)})
    whole = {"road": iri("main_street"), "bridge": iri("bridge")}
    for link in town.network.links:
        road = link.kind == "road"
        add(
            ({"partOf": whole[link.kind]} if link.kind in whole else {"inside": TOWN})
            | {
                "id": iri("link", link.id.removeprefix("e_")),
                "type": "road-segment" if road else "network-link",
                "start": node_ids[link.start],
                "end": node_ids[link.end],
                "modes": ["walking", "driving"] if road else ["walking"],
                "size": size(link.width_m, None, _length(town, link.start, link.end)),
            }
        )

    for plot in town.plots:
        building = plot.id.removeprefix("plot_")
        add(
            {
                "id": iri(plot.id),
                "type": "plot",
                "partOf": district_of[building],
                "use": plot.zone,
                "pose": pose(None, plot.x, 0, plot.z, plot.yaw_deg),
                "size": size(plot.width_m, None, plot.depth_m),
            }
        )
    for b in town.buildings:
        meta = full.buildings_meta[b.id]
        roles = ["building", "named-place", *(["landmark"] if meta.kind == "landmark" else [])]
        node = {"id": meta.instance_id, "type": roles, "name": b.label, "description": meta.summary}
        if re.match(r"\d+ ", b.label):
            node["address"] = b.label
        node |= {"concept": meta.concept_id, "on": iri(str(b.plot_id))}
        node |= {"pose": pose(None, b.x, b.y, b.z, b.yaw_deg), "size": size(*b.size_m)}
        node |= {"contents": "known" if meta.contents_known else "unknown", "enterable": meta.enterable}
        if meta.game_slug:
            node["game"] = meta.game_slug
        node["colours"] = {"walls": meta.wall_colour, "roof": meta.roof_colour, "trim": meta.trim_colour}
        node["shape"] = meta.roof_style
        add(node | drawn(b.asset, meta.asset_hint))
        outside = node_ids[meta.approach_node_id]
        if meta.enterable:
            things.extend(_inside(world.get_building_interior(b.id), meta.instance_id, outside))
        else:
            add(
                {
                    "id": f"{meta.instance_id}-entrance",
                    "type": ["doorway", "entrance"],
                    "partOf": meta.instance_id,
                    "opensOnto": outside,
                    "pose": pose(None, *b.door_world, b.yaw_deg),
                }
            )
    first = {f.id: tier for tier in (5, 4, 3, 2, 1) for f in slices[tier].town.fixtures}
    for f in town.fixtures:
        kinds = ["fixture", "street-furniture"] if f.fixture_type in STREET_FURNITURE else "fixture"
        add(
            {
                "id": iri(f.id),
                "type": kinds,
                "name": f.label,
                "concept": f"urn:strata:concept:{CONCEPTS.get(f.fixture_type, f.fixture_type)}",
                "inside": TOWN,
                "pose": pose(None, f.x, f.y, f.z, f.yaw_deg),
                "size": size(*f.size_m),
                "detail": first[f.id],
            }
            | drawn(f.asset, full.fixture_hints[f.fixture_type])
        )
    return {
        "id": WORLD,
        "type": "world",
        "name": full.name,
        "description": "Market World's town: a square, a riverside park and the buildings the games happen in.",
        "size": size(full.width_m, None, full.depth_m),
        "things": things,
    }


def _length(town: Any, a: str, b: str) -> float:
    nodes = town.network.node_map()
    return ((nodes[a].x - nodes[b].x) ** 2 + (nodes[a].z - nodes[b].z) ** 2) ** 0.5


def _inside(place: world.WorldInteriorPayload, building: str, outside: str) -> list[Node]:
    out: list[Node] = []
    plan = place.floorplan
    assert plan is not None
    prefix = place.building_id
    rooms = {r.id: iri("room", prefix, r.id) for r in plan.rooms}
    contents = "known" if place.contents_known else "unknown"
    for r in plan.rooms:
        out.append(
            {
                "id": rooms[r.id],
                "type": "room",
                "name": r.name,
                "concept": r.concept_id,
                "inside": building,
                "pose": pose(building, r.x, 0, r.z),
                "size": size(r.width_m, plan.height_m, r.depth_m),
                "contents": contents,
                "colours": {"floor": r.floor_colour, "walls": r.wall_colour},
            }
        )
    boxes = {(o.wall_id, o.opening_id): o for o in plan.opening_boxes()}
    doorways = {(d.wall_id, d.opening_id): d for d in plan.doorways()}
    for w in plan.walls:
        wall = iri("wall", prefix, w.id.removeprefix("wall_"))
        dx, dz = w.end[0] - w.start[0], w.end[1] - w.start[1]
        # A wall's own x runs along it, so one that runs front to back is turned a quarter.
        turned = 0.0 if abs(dz) < 1e-6 else 90.0
        assert abs(dx) < 1e-6 or not turned, "no Market World wall stands at a slant"
        at = pose(building, (w.start[0] + w.end[0]) / 2, 0, (w.start[1] + w.end[1]) / 2, turned)
        node: Node = {"id": wall, "type": "wall", "partOf": building, "pose": at}
        node |= {"size": size(w.length_m(), w.height_m, w.thickness_m), "colours": {"walls": w.colour}}
        out.append(node)
        for op in w.openings:
            box = boxes[w.id, op.id]
            door = doorways.get((w.id, op.id))
            kinds: Any = "opening"
            if door is not None:
                kinds = ["doorway", "entrance"] if w.exterior else "doorway"
            node = {"id": iri("opening", prefix, w.id.removeprefix("wall_"), op.id), "type": kinds, "partOf": wall}
            if door is not None:
                # Half a metre either side of the doorway: the rooms it is really between, which its wall's list is not.
                x, _, z = door.local_pos
                sides = [plan.room_at(x + s * door.normal[0] / 2, z + s * door.normal[2] / 2) for s in (-1, 1)]
                node["joins"] = [rooms[r.id] for r in sides if r is not None]
                if w.exterior:
                    node["opensOnto"] = outside
            node["shape"] = op.kind
            node["pose"] = pose(building, box.x, op.sill_m, box.z, turned)
            node["size"] = size(op.width_m, op.height_m, w.thickness_m)
            out.append(node)

    tall: dict[str, float] = {}
    for f in place.fixtures:
        tall[f.instance_id] = f.height_m
        node = {
            "id": f.instance_id,
            "type": ["fixture", "container"] if f.kind in CONTAINERS else "fixture",
            "name": f.name,
            "concept": f.concept_id,
            "inside": rooms[f.room_id],
            "pose": pose(building, f.x, f.y - f.height_m / 2, f.z),
            "size": size(f.width_m, f.height_m, f.depth_m),
        }
        if f.kind in CONTAINERS:
            node["contents"] = "known" if f.contents_known else "unknown"
        if f.tiers:
            node["shelves"] = f.tiers
        node["colours"] = {"body": f.colour, "trim": f.trim_colour}
        node["shape"] = f.kind
        out.append(node | drawn(f.asset, f.asset_hint))
        if f.drawer_instance_id and f.joint and f.usable_volume:
            tall[f.drawer_instance_id] = f.height_m  # its frame is its cabinet's
            v, j = f.usable_volume, f.joint
            base = v.center[1] - v.size[1] / 2 + f.height_m / 2
            out.append(
                {
                    "id": f.drawer_instance_id,
                    "type": ["part", "container"],
                    "concept": f.drawer_concept_id,
                    "partOf": f.instance_id,
                    "pose": pose(f.instance_id, 0, 0, 0),
                    "joint": {
                        "kind": JOINTS[j.kind],
                        "axis": {k: a for k, a in zip("xyz", j.axis, strict=True) if a},
                        "lower": j.lower_limit,
                        "upper": j.upper_limit,
                        "openness": j.default_openness,
                    },
                    "usableVolume": {"x": n(v.center[0]), "y": n(base), "z": n(v.center[2])} | size(*v.size),
                    "contents": "known" if f.contents_known else "unknown",
                }
            )
    for item in place.items:
        parent = item.parent_instance_id
        x, y, z = item.local_pos
        node = {"id": item.instance_id, "type": "item", "name": item.name, "concept": item.concept_id}
        if parent is None:
            node |= {"inside": rooms[item.room_id], "pose": pose(building, x, y - item.size[1] / 2, z)}
        else:
            node["inside" if item.relation == "inside" else "on"] = parent
            node["pose"] = pose(parent, x, y + tall[parent] / 2 - item.size[1] / 2, z)
        node |= {"size": size(*item.size), "colours": {"body": item.colour}, "shape": item.shape}
        out.append(node | drawn(item.asset, item.asset_hint))
    return out


if __name__ == "__main__":
    Path(sys.argv[1]).write_text(json.dumps(document(), ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
