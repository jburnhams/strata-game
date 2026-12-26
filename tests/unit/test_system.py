from pathlib import Path

from strata_game import system


def test_folder_bytes_sums_files_and_skips_missing(tmp_path: Path):
    (tmp_path / "a.bin").write_bytes(b"12345")
    sub = tmp_path / "sub"
    sub.mkdir()
    (sub / "b.bin").write_bytes(b"67")
    assert system.folder_bytes(str(tmp_path)) == 7
    assert system.folder_bytes(str(tmp_path / "missing")) == 0
