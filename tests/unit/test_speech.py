import json
import threading
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from strata_python.clients import models

from strata_game import speech
from strata_game.speech import Speech, SpeechIn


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


def test_a_line_finished_while_it_was_being_asked_for_is_not_made_again(tmp_path: Path):
    made: list[str] = []
    ready = Speech(lambda: tmp_path / "ready", speak=lambda line: line.encode())
    while not ready.clips(["Delivered!"]).clips:
        pass
    looks = iter([tmp_path / "before"])  # the first look finds no clip, and by the next there is one

    def speak(line: str) -> bytes:
        made.append(line)
        return b""

    spoken = Speech(lambda: next(looks, tmp_path / "ready"), speak=speak)
    assert spoken.clips(["Delivered!"]).making == 1
    worker = next((t for t in threading.enumerate() if t.name == "speech"), None)
    if worker is not None:
        worker.join(10)
    assert made == []
    assert spoken.clips(["Delivered!"]).making == 0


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


def test_parts_use_tight_edge_and_distinct_hashes(client: TestClient, monkeypatch: pytest.MonkeyPatch, tmp_path: Path):
    asked: list[tuple[str, dict[str, object]]] = []

    def role(text: str, app: str, **params: object) -> dict[str, str]:
        asked.append((text, params))
        wav = tmp_path / f"{len(asked)}.wav"
        wav.write_bytes(b"RIFF" + text.encode())
        return {"path": str(wav)}

    monkeypatch.setattr(models, "speak", role)
    said = Speech(lambda: tmp_path / "speech")
    first = said.clips(["the bear"], ["the bear", "jumps"])
    assert first.making == 2
    said.wait(10)
    again = said.clips(["the bear"], ["the bear", "jumps"])
    assert again.making == 0
    assert set(again.clips) == {"the bear", "jumps"}
    assert asked == [
        ("the bear", {"voice": "bf_emma", "language": "en-gb", "seed": 0}),
        ("jumps", {"voice": "bf_emma", "language": "en-gb", "seed": 0, "edge": speech.PART_EDGE}),
    ]
    # A part with the same text stored under PART_EDGE gets a distinct file from the whole line.
    assert said._file("the bear", None) != said._file("the bear", speech.PART_EDGE)

    # HTTP route forwards parts as well.
    res = client.post("/api/speech", json={"lines": ["Hi!"], "parts": ["blue hat"]})
    assert res.status_code == 200
    assert res.json()["making"] == 2
    # Both are made before the test ends, or the background thread would go on into the next one.
    deadline = time.monotonic() + 10
    while client.post("/api/speech", json={"lines": ["Hi!"], "parts": ["blue hat"]}).json()["making"]:
        assert time.monotonic() < deadline, "the lines were never made"
        time.sleep(0.01)
    assert client.post("/api/speech", json={"parts": ["x" * 201]}).status_code == 422

    # Custom single-arg speak still handles parts without calling models.speak.
    custom = Speech(lambda: tmp_path / "custom", str.encode)
    assert custom.clips([], ["frog"]).making == 1
    custom.wait(10)
    assert list(custom.clips([], ["frog"]).clips) == ["frog"]


def test_every_published_line_can_be_said():
    """One line that is too long and the whole list is refused, so the game has no voice at all."""
    published = json.loads((Path(__file__).parents[2] / "web" / "publish.json").read_text(encoding="utf-8"))
    for game in published["games"]:
        SpeechIn(lines=game["lines"])
