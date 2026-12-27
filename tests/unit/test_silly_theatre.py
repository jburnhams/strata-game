import pytest
from fastapi.testclient import TestClient

from strata_game import silly_theatre


def test_make_all_levels_deterministic_and_within_deck():
    asks = set(silly_theatre.all_asks())
    for level in range(1, len(silly_theatre.LADDER) + 1):
        first = silly_theatre.make(level, 42)
        assert silly_theatre.make(level, 42) == first
        for seed in range(25):
            req = silly_theatre.make(level, seed)
            assert req.id == f"st-l{level}-s{seed}"
            assert req.ask in asks
            assert all(tok in req.deck for tok in req.given)
            ans = silly_theatre.example_answer(req)
            assert ans[: len(req.given)] == req.given
            assert all(tok in req.deck for tok in ans)


@pytest.mark.parametrize("bad_level", [0, 11])
def test_make_rejects_out_of_range_levels(bad_level: int):
    with pytest.raises(ValueError, match="levels 1 to 10"):
        silly_theatre.make(bad_level, 1)


def test_runs_api_serves_silly_theatre_ladder(client: TestClient):
    player = client.post("/api/profiles", json={"name": "Duck"}).json()["id"]
    run = client.post("/api/games/silly-theatre/runs", json={"profile_id": player, "level": 3, "seed": 7}).json()
    assert run["game_slug"] == "silly-theatre"
    assert (run["level"], run["levels"], len(run["puzzles"])) == (3, 10, 5)
    assert client.get(f"/api/runs/{run['id']}").json() == run
    again = client.post("/api/games/silly-theatre/runs", json={"level": 3, "seed": 7}).json()
    assert [p["puzzle"] for p in again["puzzles"]] == [p["puzzle"] for p in run["puzzles"]]
    reported = client.put(f"/api/runs/{run['id']}/puzzles/0", json={"tries": 1, "helped": False, "done": True}).json()
    assert reported["score"] == 1.0
    progress = client.get(f"/api/profiles/{player}/progress").json()
    assert any(p["game_slug"] == "silly-theatre" and p["runs"] == 1 for p in progress)
    refused = client.post("/api/games/silly-theatre/runs", json={"level": 11})
    assert (refused.status_code, refused.json()["detail"]) == (400, "This game has levels 1 to 10, not 11.")
