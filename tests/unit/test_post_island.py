import post_island_runs
import pytest
from fastapi.testclient import TestClient

from strata_game import post_island
from strata_game.post_island import (
    DECKS,
    HEADINGS,
    LADDER,
    MapOut,
    Place,
    Recipe,
    deck_of,
    make,
    make_run,
    run,
    solve,
    step,
)

LEVELS = range(1, len(LADDER) + 1)


def start_of(made: MapOut) -> Place:
    return Place(*post_island.find(tuple(made.map), "S"), HEADINGS.index(made.facing))


def row(cells: str, *plan: post_island.Card) -> tuple[int, str]:
    at, end = run((cells,), Place(cells.index("S"), 0, 1), plan)
    return at.x, end


def test_rules_of_each_square():
    assert row("S.G", "forward", "forward") == (2, "delivered")
    assert row("S.G", "forward") == (1, "stopped short")
    assert row("SLG", "forward") == (0, "bump")
    assert row("SLG", "jump") == (2, "delivered")
    assert row("S~G", "forward") == (1, "splash")
    assert row("S~G", "jump") == (2, "delivered")
    assert row("S.~G", "jump") == (2, "splash")
    assert row("STG", "jump") == (0, "bump")
    assert row("S.LG", "jump") == (0, "bump")
    assert row("GS", "jump") == (1, "bump")


def test_a_button_opens_every_gate_for_good():
    assert row("SXG", "forward") == (0, "bump")
    assert row("SXG", "jump") == (0, "bump")
    assert row("So.XG", *["forward"] * 4) == (4, "delivered")
    assert row("So.XG", "jump", "forward") == (2, "bump")  # over the button is not on it
    at, _ = step(("So.X",), Place(0, 0, 1), "forward")
    assert at == Place(1, 0, 1, open=True)


def test_solve_counts_every_shortest_plan():
    assert solve(("S.", ".G"), Place(0, 0, 0), DECKS["point"]) == (2, 2, ["right", "down"])
    assert solve(("STG",), Place(0, 0, 1), DECKS["turn"]) is None


@pytest.mark.parametrize("level", LEVELS)
def test_every_map_fits_its_recipe(level: int):
    recipe = LADDER[level - 1]
    for seed in range(3):
        made = make(level, seed)
        grid, start = tuple(made.map), start_of(made)
        assert (len(grid[0]), len(grid)) == (recipe.width, recipe.height)
        found = solve(grid, start, deck_of(recipe))
        assert found
        length, routes, plan = found
        assert recipe.length[0] <= length <= recipe.length[1]
        assert routes <= recipe.routes
        assert run(grid, start, plan)[1] == "delivered"
        if recipe.jump:
            assert solve(grid, start, DECKS[recipe.cards]) is None
            assert "jump" in plan
        if recipe.button:
            assert solve(tuple(r.replace("X", "T") for r in grid), start, deck_of(recipe)) is None
        if recipe.facing_up:
            assert made.facing == "up"


def test_maps_are_fresh_and_can_be_made_again():
    maps = {tuple(make(3, seed).map) for seed in range(8)}
    assert len(maps) == 8
    first = make(3, 0)
    make.cache_clear()
    assert make(3, 0) == first


def test_gives_up_on_a_level_that_cannot_be_made(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(post_island, "LADDER", (Recipe("Too far", 2, 2, "point", (8, 8)),))
    monkeypatch.setattr(post_island, "WALKS", 1)
    with pytest.raises(RuntimeError, match="No map for Too far, seed 99, in 1 searches"):
        make(1, 99)


def test_a_run_ends_with_an_easier_map():
    bag = make_run(8, 4)
    assert [m.name for m in bag.maps] == ["Over the log"] * 4 + ["Two turns"]
    assert len({m.id for m in bag.maps}) == 5
    assert {m.name for m in make_run(1, 0).maps} == {"Next door"}


def test_a_map_far_from_its_recipe_scores_worse():
    recipe = Recipe("t", 3, 1, "turn", (2, 2), jump=True, clutter=0.3)
    unreachable = post_island.fault(recipe, post_island.Draft(("STG",), 1))
    easy = post_island.fault(recipe, post_island.Draft(("S.G",), 1))
    assert unreachable > easy > 0


def test_the_game_in_the_browser_is_held_to_the_same_maps_and_answers():
    assert post_island_runs.FILE.read_text(encoding="utf-8") == post_island_runs.text(), (
        "Run `uv run python tests/utils/post_island_runs.py`."
    )


def test_run_endpoint(client: TestClient):
    got = client.get("/api/post-island/runs/2", params={"seed": 7})
    assert got.status_code == 200
    assert got.json() == make_run(2, 7).model_dump(mode="json")
    refused = client.get("/api/post-island/runs/13")
    assert refused.status_code == 400
    assert refused.json()["detail"] == "Post Island has levels 1 to 12, not 13."
    assert client.get("/api/post-island/runs/2", params={"seed": -1}).status_code in (400, 422)
