"""Freight Shift's levels made by hand.

`uv run python tests/utils/freight_shift_levels.py` writes them for the game after a change here.
"""

import json
from pathlib import Path

from strata_game.freight_shift import Job, Piece, piece

LEVELS = Path(__file__).parents[2] / "web" / "src" / "games" / "freight-shift" / "levels.json"


def job(name: str, floor: tuple[int, int], *pieces: tuple[str, int] | tuple[str, int, int], stops: str = "") -> Job:
    """Each piece is its model, the quarters it starts turned by, and in a job with stops the one it is for."""
    made: list[Piece] = [piece(f"p{n}", one[0], one[1], one[2] if len(one) > 2 else 0) for n, one in enumerate(pieces)]
    return Job(id="", name=name, columns=floor[0], rows=floor[1], pieces=made, stops=stops.split())


# Each chapter: its levels in order, the last one a bonus.
CHAPTERS: dict[str, tuple[Job, ...]] = {
    "both_in": (
        job("The crate and the sofa", (3, 2), ("crate", 0), ("sofa", 0)),
        job("The piano and the bench", (4, 2), ("piano", 0), ("bench", 0)),
        job("Room to spare", (4, 2), ("long-bench", 0), ("wardrobe", 0)),
        job("The big piano", (4, 2), ("piano", 0), ("sofa", 0)),
    ),
    "fuller": (
        job("A sofa too", (3, 2), ("sofa", 0), ("long-bench", 0), ("crate", 0)),
        job("Around the piano", (3, 2), ("piano", 1), ("crate", 0), ("tea-chest", 0)),
        job("Rug and sofa", (4, 2), ("rolled-rug", 0), ("sofa", 0), ("bench", 0)),
        job("The full van", (3, 2), ("sofa", 0), ("bench", 0), ("wardrobe", 1)),
    ),
    "turn": (
        job("The long bench", (3, 2), ("long-bench", 1), ("bench", 0)),
        job("The sofa goes the other way", (3, 2), ("long-bench", 0), ("sofa", 1)),
        job("The canoe", (4, 2), ("canoe", 1), ("long-bench", 0)),
        job("Rug and sofa end to end", (4, 2), ("rolled-rug", 1), ("sofa", 0)),
    ),
    "busy": (
        job("Bench and crate", (3, 2), ("long-bench", 1), ("bench", 0), ("crate", 0)),
        job("Four to load", (4, 2), ("rolled-rug", 1), ("sofa", 0), ("wardrobe", 0), ("crate", 0)),
        job("Three long things", (4, 2), ("long-bench", 1), ("wardrobe", 0), ("bench", 0)),
        job("The canoe and the harp", (4, 2), ("canoe", 1), ("long-bench", 0), ("harp", 0)),
    ),
    "spins": (
        job("Both benches", (3, 2), ("long-bench", 1), ("bench", 1), ("crate", 0)),
        job("Rug, sofa and wardrobe", (4, 2), ("rolled-rug", 1), ("sofa", 1), ("wardrobe", 1), ("crate", 0)),
        job("Both of them", (3, 2), ("long-bench", 1), ("sofa", 1)),
        job("The canoe the wrong way", (4, 2), ("canoe", 1), ("long-bench", 1), ("harp", 0)),
    ),
    "corners": (
        job("Two corner seats", (3, 2), ("corner-seat", 0), ("corner-seat-b", 2)),
        job("Facing the same way", (3, 2), ("corner-seat", 0), ("corner-seat-b", 0)),
        job("The corner desk", (3, 3), ("corner-seat", 1), ("corner-desk", 1), ("long-bench", 1)),
        job("Three corners of the van", (4, 2), ("corner-seat", 3), ("long-bench", 1), ("crate", 0), ("harp", 0)),
    ),
    "shapes": (
        job("Round the piano", (3, 3), ("piano", 0), ("corner-desk", 0), ("crate", 0)),
        job("The flying machine", (3, 3), ("stage-plane", 1), ("corner-desk", 0), ("bench", 0)),
        job("Back to back", (4, 2), ("curly-seat", 1), ("sofa", 0), ("crate", 0)),
        job("The baker's counter", (3, 3), ("corner-counter", 1), ("bench", 1), ("sofa", 1)),
        job("Left and right", (4, 3), ("piano", 0), ("chaise-sofa", 1), ("corner-desk", 2), ("crate", 0)),
    ),
    "stops": (
        job(
            "Costumes first",
            (3, 1),
            ("trunk-drum", 0, 2),
            ("trunk-mask", 0, 1),
            ("trunk-crown", 0, 2),
            stops="school theatre",
        ),
        job("Bread before beds", (4, 1), ("bench", 0, 2), ("crate", 0, 1), ("harp", 0, 2), stops="bakery theatre"),
        job(
            "Three calls",
            (3, 2),
            ("bench", 1, 3),
            ("sofa", 0, 2),
            ("crate", 0, 1),
            ("tea-chest", 0, 1),
            stops="bakery school theatre",
        ),
        job(
            "The whole tour",
            (4, 2),
            ("corner-seat", 2, 3),
            ("bread-trolley", 1, 1),
            ("harp", 0, 2),
            ("crate", 0, 1),
            stops="bakery school theatre",
        ),
    ),
}


# Chapters whose levels were made again. Their ids are new, so that what a player had done does not count for these.
REMADE = ("both_in", "turn")


def levels() -> list[dict[str, object]]:
    out: list[dict[str, object]] = []
    for chapter, jobs in CHAPTERS.items():
        for at, one in enumerate(jobs):
            bonus = at == len(jobs) - 1
            key = f"{chapter}-{'bonus' if bonus else at + 1}{'-v2' if chapter in REMADE else ''}"
            out.append(
                {
                    **one.model_dump(mode="json"),
                    "id": key,
                    "chapter": chapter,
                    **({"bonus": True} if bonus else {}),
                }
            )
    return out


if __name__ == "__main__":
    LEVELS.write_text("[\n" + ",\n".join(json.dumps(level) for level in levels()) + "\n]\n")
