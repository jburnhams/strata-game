"""Command line for `strata-game`: `doctor`, `profiles`, `scores`, `set`, `serve` and `openapi`."""

import argparse
import json
from collections.abc import Sequence
from typing import TYPE_CHECKING

from strata_python import cli as shared

from strata_game import __version__, db, profiles, scores, settings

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
    shared.add_set(sub, settings.SETTINGS)
    shared.add_serve(sub, run_server, default_port=8381)
    shared.add_openapi(sub, create_app)
    a = p.parse_args(argv)
    return a.fn(a)
