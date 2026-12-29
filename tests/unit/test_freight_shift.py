import json

import freight_shift_levels
import freight_shift_runs
import pytest

from strata_game import freight_shift
from strata_game.freight_shift import LADDER, Job, Pose, blocked, fits, layouts, make, piece, solve, squares

SEEDS = range(20)


@pytest.mark.parametrize("level", range(1, len(LADDER) + 1))
def test_every_job_can_be_done_and_its_order_matters(level: int):
    recipe = LADDER[level - 1]
    for seed in SEEDS:
        job = make(level, seed)
        assert job == make(level, seed)
        assert solve(job), job
        assert len(job.stops) == recipe.stops
        if recipe.stops:
            assert any(blocked(job, packed) for packed in layouts(job))
            assert {one.stop for one in job.pieces} == set(range(1, recipe.stops + 1))


@pytest.mark.parametrize("level", [0, len(LADDER) + 1])
def test_a_level_that_is_not_there_is_refused(level: int):
    with pytest.raises(ValueError, match="Freight Shift has levels"):
        make(level, 1)


def test_a_piece_turns_about_its_dot_and_is_never_flipped():
    seat = piece("s", "corner-seat")
    assert squares(seat, Pose(x=1, z=1, turn=0)) == [(1, 1), (2, 1), (1, 2)]
    assert squares(seat, Pose(x=1, z=1, turn=1)) == [(1, 1), (1, 0), (2, 1)]
    mirrored = {(0, 0), (1, 0), (1, 1)}  # the same three squares as turning gives, never the other hand's order
    assert squares(seat, Pose(x=0, z=0, turn=4)) == squares(seat, Pose(x=0, z=0, turn=0))
    assert mirrored != set(squares(seat, Pose(x=0, z=0, turn=0)))


def test_a_load_that_fits_can_still_be_in_the_way():
    job = freight_shift_levels.job("", (3, 1), ("crate", 0, 2), ("harp", 0, 1), stops="school theatre")
    front, back = Pose(x=0, z=0, turn=0), Pose(x=2, z=0, turn=0)
    assert blocked(job, {"p0": back, "p1": front}) == (1, "p1", "p0")
    assert blocked(job, {"p0": front, "p1": back}) is None
    assert not fits(job, job.pieces[0], front, {(0, 0)})


def test_a_load_too_big_for_the_van_has_no_answer():
    job = Job(id="", name="", columns=2, rows=1, pieces=[piece("p", "long-bench")], stops=[])
    assert solve(job) is None


def test_the_levels_made_by_hand_can_all_be_done_and_are_the_ones_the_game_has():
    levels = freight_shift_levels.levels()
    for level in levels:
        job = Job.model_validate({key: level[key] for key in Job.model_fields})
        assert solve(job), level
    assert json.loads(freight_shift_levels.LEVELS.read_text()) == levels
    assert list(freight_shift_levels.CHAPTERS) == list(freight_shift.CHAPTERS)


def test_the_game_is_held_to_these_answers():
    assert json.loads(freight_shift_runs.FILE.read_text()) == json.loads(json.dumps(freight_shift_runs.fixtures()))
