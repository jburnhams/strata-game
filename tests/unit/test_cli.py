import json

import pytest

from strata_game import cli, db, scores


def test_cli_profiles_and_scores(db_env: str, capsys: pytest.CaptureFixture[str]):
    assert cli.main(["profiles"]) == 0
    assert "no profiles yet" in capsys.readouterr().out

    assert cli.main(["profiles", "--add", "Fox", "--avatar", "fox", "--json"]) == 0
    created = json.loads(capsys.readouterr().out)
    assert created["name"] == "Fox"

    assert cli.main(["profiles"]) == 0
    assert "Fox" in capsys.readouterr().out

    assert cli.main(["profiles", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)[0]["avatar"] == "fox"

    assert cli.main(["scores", "boing-box"]) == 0
    assert "no scores yet" in capsys.readouterr().out

    with db.session() as s:
        scores.record_score(s, created["id"], "boing-box", "classic", "animals", 42)
    assert cli.main(["scores", "boing-box"]) == 0
    assert "42" in capsys.readouterr().out

    assert cli.main(["scores", "boing-box", "--json"]) == 0
    assert json.loads(capsys.readouterr().out)[0]["score"] == 42

    with pytest.raises(ValueError, match="Enter a nickname"):
        cli.main(["profiles", "--add", ""])

    assert cli.create_app().title == "strata-game"
