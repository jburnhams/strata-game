import itertools
import random

import post_island_runs
import pytest

from strata_game import post_island
from strata_game.post_island import (
    DECKS,
    HEADINGS,
    LADDER,
    Goal,
    MapOut,
    Place,
    Recipe,
    deck_of,
    make,
    run,
    solve,
    step,
    trace,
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


def test_a_hazard_ends_the_go_unless_its_thing_was_fetched():
    for hazard, thing in post_island.ITEMS.items():
        assert row(f"S{hazard}G", "forward") == (1, "caught")
        assert row(f"S{thing}{hazard}G", *["forward"] * 3) == (3, "delivered")
        others = "".join(set("rfpm") - {thing})
        assert row(f"S{others}{hazard}G", *["forward"] * 4) == (4, "caught")
    assert row("SFG", "jump") == (2, "delivered")
    assert row("SRG", "jump") == (1, "caught")  # nobody jumps over a dragon
    assert row("SrRG", "forward", "jump") == (3, "delivered")
    assert row("SfRG", "jump") == (2, "caught")


def visits(cells: str, goal: Goal, *plan: post_island.Card) -> tuple[int, str, str]:
    at, end = run((cells,), Place(cells.index("S"), 0, 1), plan, goal)
    return at.x, end, at.got


def test_several_doors_each_get_a_parcel():
    both = Goal("BA")
    assert visits("ASB", both, "right", "left", "left") == (0, "delivered", "AB")
    assert visits("ASB", both, "left", "right", "right") == (2, "delivered", "AB")
    assert visits("ASB", both, "left", "right") == (1, "stopped short", "A")
    assert visits("SAB.", both, "right", "right", "right") == (3, "stopped short", "AB")  # past the last mat
    assert visits("SAB", both, "jump") == (2, "stopped short", "B")  # over a mat is not on it


def test_doors_in_order():
    blue_first = Goal("BA", in_order=True)
    assert visits("ASB", blue_first, "right", "left", "left") == (0, "delivered", "AB")
    assert visits("ASB", blue_first, "left", "right") == (0, "too soon", "")
    found = solve(("ASB",), Place(1, 0, 1), DECKS["point"], blue_first)
    assert found == (3, 1, ["right", "left", "left"])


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
        goal = post_island_runs.goal_of(made)
        assert (len(goal.stops) or 1, goal.in_order) == (recipe.doors, recipe.in_order)
        found = solve(grid, start, deck_of(recipe), goal, body=recipe.body)
        assert found
        length, routes, plan = found
        assert recipe.length[0] <= length <= recipe.length[1]
        assert routes <= recipe.routes
        assert run(grid, start, plan, goal, recipe.body)[1] == "delivered"
        assert sum("".join(grid).count(mark) for mark in post_island.MATS) == recipe.doors + recipe.others
        kind = "fix" if recipe.mend else "predict" if recipe.asks else "deliver"
        assert (made.kind, bool(made.given)) == (kind, kind != "deliver")
        assert made.asks == recipe.asks
        if recipe.asks:
            end = run(grid, start, made.given, goal, recipe.body)[1]
            if recipe.asks in ("door", "miss"):  # it works, and there is a door of every colour to choose from
                assert end == "delivered"
                assert set(post_island.COLOURS) <= set("".join(grid))
            if recipe.asks == "gap":  # one of the cards to choose from delivers, and it is the one that was taken out
                ends = {
                    card: run(
                        grid, start, [*made.given[: made.gap], card, *made.given[made.gap + 1 :]], goal, recipe.body
                    )[1]
                    for card in made.choices
                }
                assert [card for card, came in ends.items() if came == "delivered"] == [made.given[made.gap]]
                assert 1 < len(made.choices) <= post_island.CHOICES
            if recipe.asks == "card":
                assert end in ("bump", "splash", "caught")
            if recipe.asks == "miss":
                assert set(made.answer + made.stops) == set(post_island.COLOURS)
        if recipe.mend:
            assert len(made.given) == length
            at, end = run(grid, start, made.given, goal, recipe.body)
            assert end != "delivered"
            assert not recipe.others or post_island.tile(grid, at.x, at.y) in post_island.MATS
        assert made.squares == (length if recipe.squares else 0)
        if recipe.squares:
            assert post_island.longer_way(recipe, post_island.Draft(grid, start.heading, goal), plan)
        elif recipe.jump:
            assert solve(grid, start, DECKS[recipe.cards], goal) is None
        if recipe.jump:
            assert "jump" in plan
        if recipe.button:
            assert solve(tuple(r.replace("X", "T") for r in grid), start, deck_of(recipe)) is None
        if recipe.in_order:  # the shortest way round is the wrong way round
            anyhow = solve(grid, start, deck_of(recipe), Goal(goal.stops))
            assert anyhow
            assert anyhow[0] < length
        for kind in recipe.hazards + recipe.fetch:
            assert kind in "".join(grid)
        for kind in recipe.fetch:  # nothing that fits does without fetching it
            without = tuple(r.replace(post_island.ITEMS[kind], ".") for r in grid)
            assert solve(without, start, deck_of(recipe), goal, post_island.MANY_CARDS) is None
        if recipe.hazards:
            tame = tuple("".join("." if c in recipe.hazards else c for c in r) for r in grid)
            straight = solve(tame, start, deck_of(recipe), goal)
            assert straight
            assert straight[0] < length
        assert (made.compass, made.lacks) == (recipe.compass, recipe.lacks)
        if recipe.lacks:  # the turn there is no card for is made with three of the other
            assert recipe.lacks not in plan
            other = "turn_left" if recipe.lacks == "turn_right" else "turn_right"
            assert ",".join([other] * 3) in ",".join(plan)
        assert (bool(made.hand), made.use_all) == (recipe.hand != "" or recipe.stock, recipe.hand in ("order", "all"))
        if recipe.stock:
            assert not made.given
            assert len(made.hand) > length
            assert all(made.hand.count(card) >= plan.count(card) for card in plan)
        if recipe.hand:
            ways = list(post_island.plays(grid, start, made.hand, goal, made.use_all, recipe.body))
            assert ways
            assert all(run(grid, start, way, goal, recipe.body)[1] == "delivered" for way in ways)
            assert recipe.hand == "spare" or len(ways) <= recipe.plays
            assert len(made.hand) == length + (recipe.hand != "order") * 2
            if recipe.hand != "order":  # fewer would do, so the rest are to spare, or to be fitted in
                assert any(post_island.plays(grid, start, made.hand, goal, False, recipe.body))
        assert sum(card in post_island.BIG for card in plan) >= recipe.big
        assert sum(card in post_island.LOOPS for card in plan) == bool(recipe.loops)
        assert made.body == recipe.body
        assert plan.count("if_low") == recipe.choose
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


def test_a_map_far_from_its_recipe_scores_worse():
    recipe = Recipe("t", 3, 1, "turn", (2, 2), jump=True, clutter=0.3)
    unreachable = post_island.fault(recipe, post_island.Draft(("STG",), 1))
    easy = post_island.fault(recipe, post_island.Draft(("S.G",), 1))
    assert unreachable > easy > 0


def test_the_file_the_browser_is_held_to_has_every_level_and_nothing_else():
    levels = post_island_runs.written()
    assert len(levels) == len(LADDER)
    assert post_island_runs.FILE.read_text(encoding="utf-8") == post_island_runs.text(levels)


# A level at a time, so that the slow work of finding the shortest plans is shared out and one level's is all a test does.
@pytest.mark.parametrize("level", range(1, len(LADDER) + 1))
def test_the_game_in_the_browser_is_held_to_the_same_maps_and_answers(level: int):
    assert post_island_runs.written()[level - 1] == post_island_runs.lines(level), (
        "Run `uv run python tests/utils/post_island_runs.py`."
    )


def test_plans_to_read_end_in_many_ways_and_yes_and_no_are_as_likely():
    corner = post_island.Draft(("..G", "ST."), 1)
    works, end, card = (Recipe("t", 3, 2, "point", (3, 3), asks=asks) for asks in ("works", "end", "card"))
    plan: list[post_island.Card] = ["up", "right", "right"]
    right, wrong = post_island.readings(works, corner, plan)
    assert right == [plan]
    assert ["up", "up", "right"] in wrong
    ends = [
        {run(corner.grid, corner.start, way)[1] for way in ways} for ways in post_island.readings(end, corner, plan)
    ]
    assert all(len(one) == 1 for one in ends)
    assert ["up", "up", "right"] not in itertools.chain(
        *post_island.readings(end, corner, plan)
    )  # that is off the edge
    late = list(itertools.chain(*post_island.readings(card, corner, plan)))
    assert ["up", "right", "up"] in late
    assert ["down", "right", "right"] not in late  # the first card is no trouble to find


def test_a_jump_off_the_island_is_known_from_one_into_a_tree():
    for cells, last, edge in (
        ("S.", "jump", True),
        ("S.T", "jump", False),
        ("ST", "jump", False),
        ("S", "forward", True),
    ):
        found = post_island._off_the_edge((cells,), Place(0, 0, 1), last)  # pyright: ignore[reportPrivateUsage]
        assert found == edge


def test_plans_to_read_keep_their_loop_and_it_goes_somewhere():
    draft = post_island.Draft(("S...", "...G"), 1)
    recipe = Recipe("t", 4, 2, "point", (3, 3), loops=("until",), asks="works")
    for way in itertools.chain(*post_island.readings(recipe, draft, ["until", "right", "down"])):
        assert way.count("until") == 1
        assert way[-1] != "until"
    spins = post_island._read(["until", "turn_left"], 0, 2, 1)[0]  # pyright: ignore[reportPrivateUsage]
    assert not post_island._whole(spins, 1)  # pyright: ignore[reportPrivateUsage]


def test_a_gap_is_where_only_one_card_will_do_and_best_where_a_card_says_most():
    row = post_island.Draft(("S...G",), 1)
    counted = Recipe("t", 5, 1, "point", (2, 2), loops=("loop_2", "loop_3", "loop_4"), asks="gap")
    assert post_island.gaps(counted, row, ["loop_4", "right"]) == [(0, ["loop_2", "loop_3", "loop_4"])]
    ((at, choices),) = post_island.gaps(Recipe("t", 5, 1, "point", (3, 3), big=1), row, ["right_two", "right", "right"])
    assert at == 0
    assert {"right", "right_two"} <= set(choices)
    assert len(choices) == post_island.CHOICES
    # There is nothing like `until` to choose instead.
    until = Recipe("t", 5, 1, "point", (2, 2), loops=("until",), asks="gap")
    assert [at for at, _ in post_island.gaps(until, row, ["until", "right"])] == [1]


def test_a_gap_that_was_found_is_there_when_the_map_is_made():
    level = next(at for at, recipe in enumerate(LADDER, 1) if recipe.name == "Big step or small?")
    for seed in range(40):  # it has more cards than there are choices, so some are left out at random
        assert len(make(level, seed).choices) == post_island.CHOICES


def test_a_door_that_is_walked_over_is_not_left_out():
    goal = Goal("AB")
    assert post_island.left_out(post_island.Draft(("ASBC",), 1, goal), ["left", "right", "right"]) == "C"
    assert post_island.left_out(post_island.Draft(("ASCB",), 1, goal), ["left", "right", "right", "right"]) == ""


def test_mistakes_are_one_card_away_and_some_go_to_the_wrong_door():
    fork = post_island.Draft(("A.", "S.", "B."), 1, Goal(to="A"))
    assert post_island.mistakes(fork, DECKS["point"], ["up"]) == ([["down"]], [["right"], ["left"]])
    corner = post_island.Draft((".G", "S."), 1)
    astray, others = post_island.mistakes(corner, DECKS["point"], ["up", "right"])
    assert astray == []
    assert ["right", "up"] not in others  # the other way round is no mistake here


def longer(*grid: str, recipe: Recipe, goal: Goal = post_island.ONE_DOOR) -> bool:
    draft = post_island.Draft(grid, 1, goal)
    found = solve(grid, draft.start, deck_of(recipe), goal)
    assert found
    return post_island.longer_way(recipe, draft, found[2])


def test_counted_squares_need_a_longer_way_to_be_tempted_by():
    point = Recipe("t", 5, 3, "point", (1, 12), squares=True)
    assert longer("S..G", "....", recipe=point)
    assert not longer("S..G", "TTTT", recipe=point)  # no other way at all
    jump = Recipe("t", 5, 3, "turn", (1, 12), jump=True, squares=True)
    assert longer("SLG", "...", recipe=jump)
    assert not longer("SLG", "TTT", recipe=jump)
    assert longer("AS.B", recipe=point, goal=Goal("AB"))
    assert not longer("ASB", recipe=point, goal=Goal("AB"))  # either door first is as quick


def test_a_hand_is_laid_once_each_and_to_the_last_card_if_it_must_be():
    grid, start = (".....", "S..GH"), Place(0, 1, 1)
    all_of = [*("right",) * 3, "up", "down"]
    some = list(post_island.plays(grid, start, all_of, post_island.ONE_DOOR, False))
    every = list(post_island.plays(grid, start, all_of, post_island.ONE_DOOR, True))
    assert ["right"] * 3 in some
    assert {len(way) for way in every} == {5}
    assert not list(post_island.plays(grid, start, ["right", "right"], post_island.ONE_DOOR, False))


def test_cards_come_in_stacks_once_a_hand_has_been_dealt():
    last = post_island.STACKS
    assert LADDER[last - 1] == post_island.CHAPTERS["hand"][-1]
    assert [make(level, 1).stacks for level in (last, last + 1)] == [False, True]
    for seed in range(9):
        cards = post_island.stock(("up", "right", "down"), ("up", "right", "right"), random.Random(seed))  # noqa: S311
        assert all(cards.count(card) >= least for card, least in (("up", 1), ("right", 2), ("down", 1)))
        assert len(cards) > 3
    assert post_island.stock(("up",), ("up",), random.Random(1)).count("up") > 1  # noqa: S311


def does(*plan: post_island.Card, body: int = 1) -> list[post_island.Basic]:
    return trace(("." * 15,) * 15, Place(7, 7, 1), plan, body=body)[2]


def test_big_steps_and_loops():
    assert does("up_two", "right") == ["up", "up", "right"]
    assert does("loop_3", "right", "up") == ["right"] * 3 + ["up"]
    assert does("loop_2", "right", "up_two", "down", body=2) == ["right", "up", "up"] * 2 + ["down"]
    assert does("loop_2") == []  # nothing in it yet
    assert does("loop_2", "loop_3", "right", "up") == ["right"] * 6 + ["up"]  # one in another
    grid = ("S...G",)
    start = Place(0, 0, 1)
    assert run(grid, start, ["loop_4", "right"])[1] == "delivered"
    assert run(("S.~.G",), start, ["right_two", "right_two"]) == (Place(2, 0, 1), "splash")
    assert solve(grid, start, ("right", "right_two")) == (2, 1, ["right_two", "right_two"])
    assert solve(grid, start, ("right", "loop_4")) == (2, 1, ["loop_4", "right"])
    assert solve(("S....G",), start, ("right", "loop_4")) == (3, 2, ["right", "loop_4", "right"])
    ways = list(post_island.plays(("S....G",), start, ["right", "right", "loop_4"], post_island.ONE_DOOR, True))
    assert ways == [["right", "loop_4", "right"], ["loop_4", "right", "right"]]


@pytest.mark.parametrize(
    ("cells", "plan", "x", "end"),
    [
        ("S...T", ["until", "right"], 3, "stopped short"),
        ("S...", ["until", "right"], 3, "stopped short"),  # the edge is in the way too
        ("S..~", ["until", "right"], 3, "splash"),  # water is not
        ("S.GH", ["until", "right"], 2, "delivered"),
        ("S..", ["until"], 0, "stopped short"),
        ("S..", ["until", "turn_left"], 0, "stopped short"),  # round and round, but not for ever
        ("S..", ["until", "loop_2", "turn_left"], 0, "stopped short"),
        ("S.~.L.GH", ["until", "if_low", "jump", "forward"], 6, "delivered"),
        ("S~G", ["if_low", "jump", "forward"], 2, "delivered"),
        ("S.G", ["if_low", "jump"], 0, "stopped short"),  # the second card is not there yet
        ("S.G", ["until", "if_low", "jump"], 0, "stopped short"),
    ],
)
def test_until_and_if(cells: str, plan: list[post_island.Card], x: int, end: str):
    at, how = run((cells,), Place(0, 0, 1), plan)
    assert (at.x, how) == (x, end)


def test_a_way_with_no_room_for_a_lane_still_starts_somewhere():
    recipe = Recipe("Tight", 2, 2, "turn", (4, 4), jump=True, choose=True, loops=("until",))
    for seed in range(20):
        draft = post_island._scatter(recipe, random.Random(seed))  # noqa: S311  # pyright: ignore[reportPrivateUsage]
        assert "".join(draft.grid).count("S") == 1


def test_there_are_no_levels_past_the_last():
    with pytest.raises(ValueError, match="levels 1 to 141, not 142"):
        make(142, 0)
