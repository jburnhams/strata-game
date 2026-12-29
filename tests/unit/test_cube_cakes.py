import json

import cube_cakes_levels
import cube_cakes_runs
import pytest

from strata_game import cube_cakes
from strata_game.cube_cakes import LADDER, CakeOrder, cubes, judge, make, ways

SEEDS = range(200)


@pytest.mark.parametrize("level", range(1, len(LADDER) + 1))
def test_every_order_can_be_baked_and_fits_its_recipe(level: int):
    recipe = LADDER[level - 1]
    for seed in SEEDS:
        order = make(level, seed)
        assert order == make(level, seed)
        assert order.mice in recipe.mice or (order.box_wide, order.box_deep) in recipe.boxes
        if recipe.sides:
            assert (order.kind, order.box_deep) == ("side", 0)
            assert order.box_wide in recipe.sides
            assert cube_cakes.widths(order) == [order.most_wide] == [order.box_wide]
        assert ways(order), order
        if order.kind == "finish":
            assert order.begun >= 1
            assert all(rows >= 1 for _, rows in ways(order))  # there is always something to add
        else:
            assert order.wide == order.begun == 0
        if order.kind == "box":
            assert ways(order) == [(order.box_wide, order.box_deep)]


def test_a_cake_of_the_right_number_but_the_wrong_shape_will_not_go_in_its_box():
    order = cube_cakes_levels.box("", 2, 4)
    assert (judge(order, 4, 2), judge(order, 2, 4), judge(order, 2, 3)) == ("wont fit", None, "short")


def test_one_more_row_leaves_one_and_more_rows_leaves_what_is_left():
    level = next(n for n, recipe in enumerate(LADDER, 1) if recipe.name == "One more row")
    assert {ways(make(level, seed))[0][1] for seed in SEEDS} == {1}


@pytest.mark.parametrize("level", [0, len(LADDER) + 1])
def test_a_level_that_is_not_there_is_refused(level: int):
    with pytest.raises(ValueError, match="Cube Cakes has levels"):
        make(level, 1)


def test_how_far_out_the_cake_is():
    order = cube_cakes_levels.bake("", 6, 5, 5)
    assert [judge(order, wide, deep) for wide, deep in ((3, 2), (1, 3), (5, 1), (4, 2), (4, 3))] == [
        None,
        "far short",
        "short",
        "over",
        "far over",
    ]
    begun = cube_cakes_levels.finish("", 9, 3, 2)
    assert (cubes(begun, 1, 1), judge(begun, 1, 0), judge(begun, 1, 1)) == (9, "short", None)


def test_the_levels_made_by_hand_can_all_be_baked_and_are_the_ones_the_game_has():
    levels = cube_cakes_levels.levels()
    for level in levels:
        order = CakeOrder.model_validate({key: level[key] for key in CakeOrder.model_fields})
        assert ways(order), level
    assert json.loads(cube_cakes_levels.LEVELS.read_text()) == levels
    assert list(cube_cakes_levels.CHAPTERS) == list(cube_cakes.CHAPTERS)


def test_the_game_is_held_to_these_answers():
    assert json.loads(cube_cakes_runs.FILE.read_text()) == cube_cakes_runs.fixtures()
