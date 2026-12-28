import dataclasses

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from strata_game import profiles, runs
from strata_game.ladders import LADDERS
from strata_game.models import RunPuzzle
from strata_game.runs import Slot, compose, compose_chapter, next_level, owed, puzzle_score, run_score

GAME = "post-island"


@pytest.fixture(autouse=True)
def quick_maps(monkeypatch: pytest.MonkeyPatch):
    """Every level answers with a first-level map: these tests are about runs, and hard maps take seconds."""
    ladder = LADDERS[GAME]
    easy = dataclasses.replace(ladder, make=lambda _level, seed: ladder.make(1, seed % 5))
    monkeypatch.setitem(LADDERS, GAME, easy)


@pytest.fixture
def player(db_session: Session) -> int:
    return profiles.create_profile(db_session, "Fox").id


def play(s: Session, run: runs.RunOut, *goes: tuple[int, bool]) -> runs.RunOut:
    """The first puzzles of a run, each as how many tries it took and whether it was done."""
    for position, (tries, done) in enumerate(goes):
        run = runs.report(s, run.id, position, tries, helped=False, done=done)
    return run


def test_puzzle_score():
    assert [puzzle_score(tries, helped=False, done=True) for tries in (1, 2, 3, 9)] == [1.0, 0.8, 0.6, 0.6]
    assert puzzle_score(1, helped=True, done=True) == 0.4
    assert puzzle_score(3, helped=False, done=False) == 0.0
    assert puzzle_score(0, helped=False, done=False) is None


def test_a_run_scores_what_was_tried():
    assert run_score([1.0, 0.8, None]) == 0.9
    assert run_score([None]) is None


@pytest.mark.parametrize(
    ("played", "level"),
    [
        ([], 1),
        ([(1, 1.0)], 3),
        ([(1, 1.0), (3, 0.9)], 5),
        ([(1, 1.0), (3, 0.7)], 3),
        ([(3, 0.7), (3, 0.9)], 4),  # no longer by twos
        ([(4, 0.4)], 3),
        ([(1, 0.0)], 1),
        ([(12, 1.0)], 12),
    ],
)
def test_next_level(played: list[tuple[int, float]], level: int):
    assert next_level(played, 12) == level


def test_a_miss_comes_back_soon_then_later_until_it_goes_well_twice():
    miss, good, fine = (2, 0.0), (2, 1.0), (4, 1.0)
    assert owed([[miss]], 4) == [2]
    assert owed([[miss], [good]], 4) == []  # not in the very next run
    assert owed([[miss], [good], [fine]], 4) == [2]
    assert owed([[miss], [good], [fine], [good]], 4) == []
    assert owed([[miss], [good], [fine], [good], [fine], [fine]], 4) == []
    assert owed([[miss], [(2, 0.6)]], 4) == [2]  # neither a miss nor good: still due


def test_only_levels_below_come_back_longest_waiting_first():
    assert owed([[(3, 0.4)], [(2, 0.0), (5, 0.0)]], 5) == [3, 2]


def test_a_run_opens_at_its_level_and_ends_on_an_easier_one():
    assert [slot.level for slot in compose(4)] == [4, 4, 4, 4, 3]
    assert compose(1)[-1] == Slot(1)
    assert compose(6, [2, 3, 4]) == [Slot(6), Slot(2, back=True), Slot(6), Slot(3, back=True), Slot(5)]


def test_a_run_has_one_other_level_for_a_change_unless_something_comes_back():
    assert compose(6, mate=3) == [Slot(6), Slot(3), Slot(6), Slot(6), Slot(5)]
    assert compose(6, [2], mate=3) == [Slot(6), Slot(2, back=True), Slot(6), Slot(6), Slot(5)]


def test_chapters_say_where_a_level_is_and_what_goes_with_it():
    ladder = LADDERS[GAME]
    firsts = [first for _, first in ladder.chapters]
    assert (firsts[0], len(firsts)) == (1, 14)
    assert [ladder.chapter(level) for level in (1, firsts[1] - 1, firsts[1], len(ladder.levels))] == [0, 0, 1, 13]
    for chapter, first in enumerate(firsts):
        size = [ladder.chapter(level) for level in range(1, len(ladder.levels) + 1)].count(chapter)
        assert 4 <= size <= 10
        assert list(ladder.mates(first + 2)) == [first]  # from the same chapter
        assert set(ladder.mates(first)) == set(range(firsts[max(0, chapter - 1)], first - 1))  # or the last one
    plain = dataclasses.replace(ladder, chapters=())
    assert plain.chapter(1) is None
    assert not plain.mates(5)


def test_a_player_moves_up_and_a_missed_level_comes_back(db_session: Session, player: int):
    first = runs.start(db_session, GAME, player)
    assert (first.level, first.levels, first.name, first.score) == (1, 112, "Next door", None)
    done = play(db_session, first, (1, True), (1, True), (1, True))
    assert (done.score, done.next_level) == (1.0, 3)

    second = runs.start(db_session, GAME, player)
    assert second.level == 3
    play(db_session, second, (1, True), (1, True), (1, True), (4, False))
    assert runs.start(db_session, GAME, player).level == 3  # 0.75 stays
    harder = runs.start(db_session, GAME, player, level=6)
    assert [(p.level, p.back) for p in harder.puzzles] == [(6, False), (3, True), (6, False), (6, False), (5, False)]


def test_a_run_left_early_does_not_move_the_level(db_session: Session, player: int):
    run = play(db_session, runs.start(db_session, GAME, player, level=5), (1, True), (1, True))
    assert (run.score, run.next_level) == (1.0, 5)


def test_a_miss_in_a_run_left_early_still_comes_back(db_session: Session, player: int):
    play(db_session, runs.start(db_session, GAME, player, level=2), (2, False))
    assert [p.level for p in runs.start(db_session, GAME, player, level=5).puzzles] == [5, 2, 5, 5, 4]


def test_a_puzzle_once_done_stays_as_it_was(db_session: Session):
    run = runs.start(db_session, GAME)
    runs.report(db_session, run.id, 0, 1, helped=True, done=False)
    runs.report(db_session, run.id, 0, 2, helped=False, done=True)
    after = runs.report(db_session, run.id, 0, 7, helped=False, done=False)
    assert (after.puzzles[0].tries, after.puzzles[0].done, after.puzzles[0].score) == (2, True, 0.4)


def test_progress_and_removing_a_player(db_session: Session, player: int):
    assert runs.progress(db_session, player) == []
    play(db_session, runs.start(db_session, GAME, player), (1, True), (2, True), (1, True))
    runs.start(db_session, GAME, player, level=2)
    (at,) = runs.progress(db_session, player)
    assert (at.game_slug, at.level, at.name, at.runs, at.last_score) == (GAME, 2, "Will she get there?", 2, 0.93)
    profiles.delete_profile(db_session, player)
    assert runs.count(db_session) == 0
    assert db_session.scalar(select(func.count()).select_from(RunPuzzle)) == 0
    with pytest.raises(KeyError):
        runs.progress(db_session, player)


def test_a_player_from_another_app_has_runs_of_their_own(db_session: Session, player: int):
    play(db_session, runs.start(db_session, GAME, level=2, player="made-up-id"), (2, False))
    assert [p.level for p in runs.start(db_session, GAME, level=5, player="made-up-id").puzzles] == [5, 2, 5, 5, 4]
    for other in ({"player": "someone-else"}, {"profile_id": player}, {}):
        assert [p.back for p in runs.start(db_session, GAME, level=5, **other).puzzles] == [False] * 5
    with pytest.raises(ValueError, match="not both"):
        runs.start(db_session, GAME, profile_id=player, player="made-up-id")


def test_the_api(client: TestClient):
    run = client.post(f"/api/games/{GAME}/runs", json={"level": 2, "seed": 7}).json()
    assert client.get(f"/api/runs/{run['id']}").json() == run
    again = client.post(f"/api/games/{GAME}/runs", json={"level": 2, "seed": 7}).json()
    assert [p["puzzle"] for p in again["puzzles"]] == [p["puzzle"] for p in run["puzzles"]]
    url = f"/api/runs/{run['id']}/puzzles"
    assert client.put(f"{url}/0", json={"tries": 2, "done": True}).json()["score"] == 0.8
    assert client.put(f"{url}/9", json={"tries": 1, "done": True}).status_code == 404
    assert client.put(f"{url}/1", json={"tries": 0, "done": True}).status_code == 400
    ladder = client.get(f"/api/games/{GAME}/ladder").json()
    assert (ladder["version"], len(ladder["levels"])) == (run["ladder_version"], run["levels"])
    assert client.get("/api/games/boing-box/ladder").status_code == 404
    assert client.post(f"/api/games/{GAME}/runs", json={"player": "no spaces"}).status_code == 422
    assert client.get("/api/runs/999").status_code == 404
    assert client.post("/api/games/boing-box/runs", json={}).status_code == 404
    assert client.post(f"/api/games/{GAME}/runs", json={"profile_id": 999}).status_code == 404
    refused = client.post(f"/api/games/{GAME}/runs", json={"level": 113})
    assert (refused.status_code, refused.json()["detail"]) == (400, "This game has levels 1 to 112, not 113.")
    player = client.post("/api/profiles", json={"name": "Fox"}).json()["id"]
    client.post(f"/api/games/{GAME}/runs", json={"profile_id": player})
    assert client.get(f"/api/profiles/{player}/progress").json()[0]["runs"] == 1


def test_a_bag_of_one_chapter_has_all_kinds_of_its_levels_and_what_was_missed_there():
    bag = compose_chapter(range(12, 18), [3, 14], seed=1)
    levels = [slot.level for slot in bag]
    assert levels == sorted(set(levels))
    assert set(levels) <= set(range(12, 18))
    assert [slot.level for slot in bag if slot.back] == [14]
    assert bag != compose_chapter(range(12, 18), [3, 14], seed=2)
    assert [slot.level for slot in compose_chapter(range(4, 6), [], seed=1)].count(4) in (2, 3)
    assert {slot.level for slot in compose_chapter(range(4, 5), [4], seed=1)} == {4}


def test_a_run_of_a_chapter(client: TestClient):
    url = f"/api/games/{GAME}/runs"
    run = client.post(url, json={"chapter": "hand", "seed": 3}).json()
    assert run["chapters"][run["chapter"]]["id"] == "hand"
    assert {p["level"] for p in run["puzzles"]} <= set(range(18, 27))
    assert client.post(url, json={"chapter": "tour"}).status_code == 200
    assert client.post(url, json={"chapter": "nowhere"}).status_code == 400
    assert client.post(url, json={"chapter": "hand", "level": 2}).status_code == 400
