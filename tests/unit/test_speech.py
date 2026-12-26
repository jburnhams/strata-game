import threading
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from strata_python.clients import models

from strata_game import speech
from strata_game.speech import Speech


def test_a_line_is_made_once_and_served(client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    asked: list[tuple[str, dict[str, object]]] = []
    made = threading.Event()

    def role(text: str, app: str, **params: object) -> dict[str, str]:
        asked.append((text, params))
        wav = tmp_path / "made.wav"
        wav.write_bytes(b"RIFF" + text.encode())
        made.set()
        return {"path": str(wav)}

    monkeypatch.setattr(models, "speak", role)
    first = client.post("/api/speech", json={"lines": ["Delivered!", "Delivered!"]}).json()
    assert first == {"clips": {}, "making": 1}
    assert made.wait(10)
    while not (again := client.post("/api/speech", json={"lines": ["Delivered!"]}).json())["clips"]:
        pass
    assert again["making"] == 0
    clip = client.get(again["clips"]["Delivered!"])
    assert clip.content == b"RIFFDelivered!"
    assert clip.headers["content-type"] == "audio/wav"
    assert asked == [("Delivered!", {"voice": "bf_emma", "language": "en-gb", "seed": 0})]


def test_only_its_own_clips_are_served_and_long_lines_refused(client: TestClient):
    for name in ("0123456789abcdef", "settings", "..%2Fsettings"):
        assert client.get(f"/api/speech/{name}.wav").status_code == 404
    assert client.post("/api/speech", json={"lines": ["x" * 201]}).status_code == 422
    assert client.post("/api/speech", json={"lines": [""]}).status_code == 422


def test_one_line_failing_does_not_lose_the_rest(tmp_path: Path):
    def speak(line: str) -> bytes:
        if line == "bad":
            raise RuntimeError("refused")
        return line.encode()

    said = Speech(lambda: tmp_path / "speech", speak)
    assert said.clips(["bad", "good"]).making == 2
    said.wait(10)
    assert list(said.clips(["good"]).clips) == ["good"]


def test_with_no_service_it_stops_and_tries_again_when_asked(tmp_path: Path):
    tried: list[str] = []
    go = threading.Event()

    def speak(line: str) -> bytes:
        go.wait(10)
        tried.append(line)
        raise models.Unavailable("no strata-models")

    said = Speech(lambda: tmp_path, speak)
    said.clips(["a", "b", "c"])
    go.set()
    said.wait(10)
    assert tried == ["a"]
    said.clips(["b"])
    said.wait(10)
    assert tried == ["a", "b"]


def test_a_full_folder_makes_no_more(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr(speech, "MAX_CLIPS", 1)
    said = Speech(lambda: tmp_path, str.encode)
    said.clips(["a", "b"])
    said.wait(10)
    assert len(list(tmp_path.glob("*.wav"))) == 1
