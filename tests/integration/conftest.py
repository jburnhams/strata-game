"""Integration-suite fixtures: the CLI in this process and as a real `python -m strata_game` process
over the real settings file and the SQLite fallback database in the test's own home folder."""

from collections.abc import Callable
from pathlib import Path

import pytest
from strata_python.testing import CliResult, run_cli, run_module

SRC = str(Path(__file__).parents[2] / "src")

Cli = Callable[..., CliResult]


@pytest.fixture
def cli() -> Cli:
    from strata_game import cli as game_cli

    return lambda *args, check=True: run_cli(game_cli.main, *args, check=check)


@pytest.fixture
def cli_subprocess(isolated_env: Path) -> Cli:
    return lambda *args, check=True: run_module("strata_game", *args, src=SRC, check=check)
