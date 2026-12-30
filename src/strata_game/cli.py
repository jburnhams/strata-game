"""Command line for `strata-game`: `doctor`, `profiles`, `scores`, `set`, `serve`, `openapi`, `export` and `world-usd`."""

import argparse
import json
from collections.abc import Sequence
from pathlib import Path
from typing import TYPE_CHECKING

from strata_python import cli as shared

from strata_game import __version__, db, profiles, publish, scores, settings, speech

if TYPE_CHECKING:
    from fastapi import FastAPI


def run_server(host: str, port: int) -> None:
    from strata_game.server import app as server_app

    server_app.main(["--host", host, "--port", str(port)])


def create_app() -> "FastAPI":
    from strata_game.server.app import create_app as create

    return create()


def cmd_profiles(args: argparse.Namespace) -> int:
    with db.session() as s:
        if args.add is not None:
            rec = profiles.create_profile(s, args.add, args.avatar)
            print(
                json.dumps(rec.model_dump(mode="json")) if args.json else f"created #{rec.id} {rec.name} ({rec.avatar})"
            )
            return 0
        items = profiles.list_profiles(s)
    if args.json:
        print(json.dumps([p.model_dump(mode="json") for p in items], indent=1))
    elif not items:
        print("  (no profiles yet: ./game profiles --add Fox)")
    for p in [] if args.json else items:
        print(f"  #{p.id:<4} {p.name:20} ({p.avatar})")
    return 0


def cmd_scores(args: argparse.Namespace) -> int:
    with db.session() as s:
        items = scores.list_scores(s, args.game, mode=args.mode, pack=args.pack, limit=args.limit)
    if args.json:
        print(json.dumps([item.model_dump(mode="json") for item in items], indent=1))
    elif not items:
        print(f"  (no scores yet for {args.game})")
    for item in [] if args.json else items:
        print(f"  {item.score:<6} {item.profile_name:16} {item.mode}/{item.pack}")
    return 0


def cmd_export(args: argparse.Namespace) -> int:
    home = Path(settings.SETTINGS.home())
    built = publish.build(
        publish.read_manifest(Path(args.manifest)),
        etch=settings.etch_url(),
        taxonomy=settings.taxonomy_url(),
        spoken=speech.Speech(lambda: home / "speech"),
        cards=Path(args.cards) if args.cards else home / "cards",
        out=Path(args.out),
    )
    print(f"{built.path}: {built.files} files, {built.bytes / 1e6:.1f} MB, sha256 {built.sha256}")
    if args.release:
        print(f"released as {publish.release(built, Path(args.pin))}; commit {args.pin}")
    return 0


def cmd_world_usd(args: argparse.Namespace) -> int:
    from strata_game import market_world, world_models, world_things, world_usd

    if args.document:
        world = world_things.World(json.loads(Path(args.document).read_text(encoding="utf-8")))
    else:
        world = market_world.SOURCE.current()
    try:
        models = world_models.Models(Path(args.folder)) if args.models else None
        made = world_usd.write(world, Path(args.folder), models)
    except ValueError as e:
        print(e)
        return 1
    print(f"{made.root}: revision {world.revision}, {made.things} things in {len(made.files)} files,", end=" ")
    print(f"{made.bodies} that move, {made.joints} joints")
    if args.models:
        print(f"{made.models} drawn as strata-etch's models")
        for said, which in (
            ("Etch does not have", made.missing),
            ("painted the average of its pictures:", made.averaged),
            ("not the size published:", made.misfits),
        ):
            for one in which:
                print(f"  {said} {one}")
    for problem in made.problems:
        print(f"  {problem}")
    return 1 if made.problems else 0


def main(argv: Sequence[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="game")
    sub = p.add_subparsers(dest="cmd", required=True)
    shared.add_doctor(
        sub, "strata-game", __version__, ("fastapi", "uvicorn", "pydantic", "sqlalchemy", "strata_python")
    )
    prof = sub.add_parser("profiles", help="list or add player profiles")
    prof.add_argument("--add", help="create a player profile with this nickname")
    prof.add_argument("--avatar", default="fox", help="Etch avatar slug (default: fox)")
    prof.add_argument("--json", action="store_true")
    prof.set_defaults(fn=cmd_profiles)
    sc = sub.add_parser("scores", help="list leaderboard scores for a game")
    sc.add_argument("game", nargs="?", default="boing-box")
    sc.add_argument("--mode", default="")
    sc.add_argument("--pack", default="")
    sc.add_argument("--limit", type=int, default=20)
    sc.add_argument("--json", action="store_true")
    sc.set_defaults(fn=cmd_scores)
    ex = sub.add_parser("export", help="bundle the assets of the static edition, from a checkout of this repository")
    ex.add_argument("--manifest", default="web/publish.json")
    ex.add_argument("--cards", default="", help="folder of <slug>.jpg pictures (default: cards in the settings home)")
    ex.add_argument("--out", default="out/pages-assets.tar.gz")
    ex.add_argument("--release", action="store_true", help="upload it as a GitHub release and pin it")
    ex.add_argument("--pin", default="deploy/pages.json")
    ex.set_defaults(fn=cmd_export)
    wu = sub.add_parser("world-usd", help="write Market World as OpenUSD and check it (needs the usd extra)")
    wu.add_argument("folder", help="where the files go, such as out/market-town")
    wu.add_argument("--document", default="", help="a world document to build, instead of the published town")
    wu.add_argument("--models", action="store_true", help="fetch strata-etch's models and draw things as them")
    wu.set_defaults(fn=cmd_world_usd)
    shared.add_set(sub, settings.SETTINGS)
    shared.add_serve(sub, run_server, default_port=8381)
    shared.add_openapi(sub, create_app)
    a = p.parse_args(argv)
    return a.fn(a)
