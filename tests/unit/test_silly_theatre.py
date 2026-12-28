import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from strata_game import silly_theatre
from strata_game.silly_theatre import BLANK

CHAPTERS = Path(__file__).parents[2] / "web" / "src" / "games" / "silly-theatre" / "chapters.json"


def test_make_all_levels_deterministic_blanks_hints_and_no_punctuation():
    asks = set(silly_theatre.all_asks())
    for level in range(1, len(silly_theatre.LADDER) + 1):
        first = silly_theatre.make(level, 42)
        assert silly_theatre.make(level, 42) == first
        expected_hints = "pictures" if level <= 4 else "mixed" if level <= 6 else "words"
        for seed in range(30):
            req = silly_theatre.make(level, seed)
            assert req.id == f"st-l{level}-s{seed}"
            assert req.ask in asks
            assert req.hints == expected_hints
            assert "." not in req.deck
            assert "!" not in req.deck
            assert "?" not in req.deck
            ans = silly_theatre.example_answer(req)
            if req.given:
                assert len(ans) == len(req.given)
                for expected, chosen in zip(req.given, ans, strict=True):
                    if expected == BLANK:
                        assert chosen in req.deck
                    else:
                        assert chosen == expected
            else:
                assert all(tok in req.deck for tok in ans)


@pytest.mark.parametrize("bad_level", [0, 11])
def test_make_rejects_out_of_range_levels(bad_level: int):
    with pytest.raises(ValueError, match="levels 1 to 10"):
        silly_theatre.make(bad_level, 1)


def test_each_chapter_has_its_words_and_its_little_show():
    chapters = json.loads(CHAPTERS.read_text(encoding="utf-8"))
    assert [chapter["id"] for chapter in chapters] == list(silly_theatre.CHAPTERS)
    for chapter in chapters:
        assert chapter["title"]
        assert chapter["hint"]
        assert chapter["plan"]


@pytest.mark.parametrize(("chapter", "levels"), [("curtain", {1, 2, 3}), ("two", {9})])
def test_fresh_requests_come_from_the_chapter_asked_for(client: TestClient, chapter: str, levels: set[int]):
    run = client.post("/api/games/silly-theatre/runs", json={"chapter": chapter, "seed": 3}).json()
    assert run["chapters"][run["chapter"]]["id"] == chapter
    assert {one["level"] for one in run["puzzles"]} == levels


def test_runs_api_serves_silly_theatre_ladder(client: TestClient):
    player = client.post("/api/profiles", json={"name": "Duck"}).json()["id"]
    run = client.post("/api/games/silly-theatre/runs", json={"profile_id": player, "level": 3, "seed": 7}).json()
    assert run["game_slug"] == "silly-theatre"
    assert (run["level"], run["levels"], len(run["puzzles"])) == (3, 10, 5)
    assert run["puzzles"][0]["puzzle"]["hints"] == "pictures"
    assert BLANK in run["puzzles"][0]["puzzle"]["given"]
    assert client.get(f"/api/runs/{run['id']}").json() == run
    again = client.post("/api/games/silly-theatre/runs", json={"level": 3, "seed": 7}).json()
    assert [p["puzzle"] for p in again["puzzles"]] == [p["puzzle"] for p in run["puzzles"]]
    reported = client.put(f"/api/runs/{run['id']}/puzzles/0", json={"tries": 1, "helped": False, "done": True}).json()
    assert reported["score"] == 1.0
    progress = client.get(f"/api/profiles/{player}/progress").json()
    assert any(p["game_slug"] == "silly-theatre" and p["runs"] == 1 for p in progress)
    refused = client.post("/api/games/silly-theatre/runs", json={"level": 11})
    assert (refused.status_code, refused.json()["detail"]) == (400, "This game has levels 1 to 10, not 11.")
