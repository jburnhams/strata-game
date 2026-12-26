import base64

import pytest
from sqlalchemy.orm import Session

from strata_game import profiles, scores, storage


def test_profiles_crud_and_validation(db_session: Session):
    assert profiles.list_profiles(db_session) == []
    p1 = profiles.create_profile(db_session, " Fox ", "FOX")
    assert (p1.id, p1.name, p1.avatar) == (1, "Fox", "fox")
    assert profiles.get_profile(db_session, p1.id).name == "Fox"
    assert profiles.count(db_session) == 1

    updated = profiles.update_profile(db_session, p1.id, name="Otter", avatar="otter")
    assert (updated.name, updated.avatar) == ("Otter", "otter")
    assert profiles.update_profile(db_session, p1.id).name == "Otter"

    with pytest.raises(ValueError, match="Enter a nickname"):
        profiles.create_profile(db_session, "  ")
    with pytest.raises(ValueError, match="at most 40"):
        profiles.create_profile(db_session, "x" * 41)
    with pytest.raises(ValueError, match="lowercase letters"):
        profiles.create_profile(db_session, "Fox", "bad avatar!")
    with pytest.raises(KeyError, match="no profile 99"):
        profiles.get_profile(db_session, 99)
    with pytest.raises(KeyError, match="no profile 99"):
        profiles.update_profile(db_session, 99, name="Fox")
    with pytest.raises(KeyError, match="no profile 99"):
        profiles.delete_profile(db_session, 99)

    storage.set_value(
        db_session,
        p1.id,
        "boing-box",
        "saves",
        "slot-1",
        storage.StorageValueIn(kind="json", json_text='{"score":10}'),
    )
    scores.record_score(db_session, p1.id, "boing-box", "classic", "animals", 10, 3, 20)
    removed = profiles.delete_profile(db_session, p1.id)
    assert removed.id == p1.id
    assert profiles.list_profiles(db_session) == []
    assert storage.count(db_session) == 0
    assert scores.count(db_session) == 0


def test_storage_json_and_binary_roundtrip(db_session: Session):
    p = profiles.create_profile(db_session, "Owl", "owl")
    storage.set_value(
        db_session,
        p.id,
        "boing-box",
        "saves",
        "b",
        storage.StorageValueIn(kind="json", json_text='{"best":5}'),
    )
    b64 = base64.b64encode(b"\x00\x01\xff").decode("ascii")
    storage.set_value(
        db_session,
        p.id,
        "boing-box",
        "saves",
        "a",
        storage.StorageValueIn(kind="bytes", bytes_base64=b64),
    )
    assert storage.list_keys(db_session, p.id, "boing-box", "saves").keys == ["a", "b"]
    assert storage.list_keys(db_session, p.id, "boing-box", "saves", prefix="b").keys == ["b"]
    assert storage.get_value(db_session, p.id, "boing-box", "saves", "b").json_text == '{"best":5}'
    assert storage.get_value(db_session, p.id, "boing-box", "saves", "a").bytes_base64 == b64

    storage.set_value(
        db_session,
        p.id,
        "boing-box",
        "saves",
        "b",
        storage.StorageValueIn(kind="json", json_text='{"best":9}'),
    )
    assert storage.get_value(db_session, p.id, "boing-box", "saves", "b").json_text == '{"best":9}'

    with pytest.raises(ValueError, match="non-empty"):
        storage.set_value(
            db_session,
            p.id,
            "boing-box",
            "saves",
            "x",
            storage.StorageValueIn(kind="json", json_text=""),
        )
    with pytest.raises(ValueError, match="bytes_base64"):
        storage.set_value(db_session, p.id, "boing-box", "saves", "x", storage.StorageValueIn(kind="bytes"))
    with pytest.raises(ValueError, match="not valid base64"):
        storage.set_value(
            db_session,
            p.id,
            "boing-box",
            "saves",
            "x",
            storage.StorageValueIn(kind="bytes", bytes_base64="%%%"),
        )
    with pytest.raises(ValueError, match="Game slug"):
        storage.list_keys(db_session, p.id, "", "saves")
    with pytest.raises(ValueError, match="Storage namespace"):
        storage.list_keys(db_session, p.id, "boing-box", "")
    with pytest.raises(ValueError, match="Storage key"):
        storage.get_value(db_session, p.id, "boing-box", "saves", "")
    with pytest.raises(KeyError, match="No storage value"):
        storage.get_value(db_session, p.id, "boing-box", "saves", "missing")
    with pytest.raises(KeyError, match="no profile 99"):
        storage.list_keys(db_session, 99, "boing-box", "saves")

    storage.set_value(
        db_session,
        p.id,
        "boing-box",
        " saves ",
        "slot-spaced",
        storage.StorageValueIn(kind="json", json_text='{"spaced":true}'),
    )
    assert storage.list_keys(db_session, p.id, "boing-box", "saves").keys == ["a", "b"]
    assert storage.list_keys(db_session, p.id, "boing-box", " saves ").keys == ["slot-spaced"]
    storage.clear_namespace(db_session, p.id, "boing-box", " saves ")
    assert storage.list_keys(db_session, p.id, "boing-box", "saves").keys == ["a", "b"]

    storage.delete_value(db_session, p.id, "boing-box", "saves", "a")
    assert storage.list_keys(db_session, p.id, "boing-box", "saves").keys == ["b"]
    storage.clear_namespace(db_session, p.id, "boing-box", "saves")
    assert storage.list_keys(db_session, p.id, "boing-box", "saves").keys == []


def test_storage_set_value_handles_concurrent_first_write(db_session: Session):
    p = profiles.create_profile(db_session, "Fox", "fox")
    bind = db_session.get_bind()
    orig_scalar = db_session.scalar
    inserted = False

    def racing_scalar(stmt, *args, **kwargs):
        nonlocal inserted
        result = orig_scalar(stmt, *args, **kwargs)
        if not inserted and result is None and "game_storage" in str(stmt):
            inserted = True
            with Session(bind) as other:
                storage.set_value(
                    other,
                    p.id,
                    "boing-box",
                    "saves",
                    "race-key",
                    storage.StorageValueIn(kind="json", json_text='{"winner":1}'),
                )
        return result

    db_session.scalar = racing_scalar  # type: ignore[method-assign]
    storage.set_value(
        db_session,
        p.id,
        "boing-box",
        "saves",
        "race-key",
        storage.StorageValueIn(kind="json", json_text='{"winner":2}'),
    )
    db_session.scalar = orig_scalar  # type: ignore[method-assign]
    assert storage.get_value(db_session, p.id, "boing-box", "saves", "race-key").json_text == '{"winner":2}'


def test_storage_decode_segment():
    assert storage.decode_segment("~.") == "."
    assert storage.decode_segment("~..") == ".."
    assert storage.decode_segment("~~tilde") == "~tilde"
    assert storage.decode_segment("~~") == "~"
    assert storage.decode_segment("slot-a") == "slot-a"
    assert storage.decode_segment("~single") == "~single"


def test_scores_ordering_filters_and_validation(db_session: Session):
    p1 = profiles.create_profile(db_session, "Fox", "fox")
    p2 = profiles.create_profile(db_session, "Duck", "duck")
    scores.record_score(db_session, p1.id, "boing-box", "classic", "animals", 50, 4, 30)
    scores.record_score(db_session, p2.id, "boing-box", "classic", "animals", 120, 6, 45)
    scores.record_score(db_session, p1.id, "boing-box", "bouncy", "fruit", 90, 5, 25)

    all_scores = scores.list_scores(db_session, "boing-box")
    assert [(s.profile_name, s.score) for s in all_scores] == [("Duck", 120), ("Fox", 90), ("Fox", 50)]
    filtered = scores.list_scores(db_session, "boing-box", mode="classic", pack="animals", profile_id=p1.id)
    assert [(s.profile_name, s.score) for s in filtered] == [("Fox", 50)]

    with pytest.raises(KeyError, match="no profile 99"):
        scores.record_score(db_session, 99, "boing-box", "classic", "animals", 10)
    with pytest.raises(ValueError, match="zero or greater"):
        scores.record_score(db_session, p1.id, "boing-box", "classic", "animals", -1)
    with pytest.raises(ValueError, match="Game slug"):
        scores.record_score(db_session, p1.id, "", "classic", "animals", 10)
