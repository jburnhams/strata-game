import json
from collections.abc import Callable
from pathlib import Path

from strata_python.testing import CliResult

from strata_game import settings

Cli = Callable[..., CliResult]


def test_doctor_profiles_scores_and_openapi(cli: Cli):
    assert "strata-game 0.1.0" in cli("doctor").stdout
    created = json.loads(cli("profiles", "--add", "Fox", "--avatar", "fox", "--json").stdout)
    assert created["name"] == "Fox"
    assert (Path(settings.SETTINGS.home()) / "game.db").is_file()
    assert cli("scores", "boing-box").code == 0
    assert cli("openapi", "--check").code == 0


def test_subprocess_cli(cli_subprocess: Cli):
    assert "strata-game 0.1.0" in cli_subprocess("doctor").stdout
