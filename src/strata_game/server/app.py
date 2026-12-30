"""FastAPI server for `strata-game`: player profiles, game storage, scores, `/api/etch` and `/api/taxonomy` proxies, and web app."""

import os
import re
import urllib.parse
from collections.abc import Sequence
from pathlib import Path
from typing import Annotated, Literal

from fastapi import FastAPI, Query, Request, Response
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from strata_python import web
from strata_python.bundle import BUNDLE_MEDIA_TYPE, BundleRequest
from strata_python.db.web import DbSession, add_database
from strata_python.svg import strip_svg_background

from strata_game import (
    __version__,
    db,
    etch_proxy,
    market_world,
    profiles,
    runs,
    scores,
    settings,
    speech,
    storage,
    system,
    world,
)

HERE = os.path.dirname(os.path.abspath(__file__))
STATIC = os.path.join(HERE, "server", "static") if os.path.basename(HERE) != "server" else os.path.join(HERE, "static")
LANDING = os.path.join(HERE, "landing.html")
COMMIT = web.source_commit(__file__)


class ProfileCreateIn(BaseModel):
    name: str
    avatar: str = "fox"


class ProfileUpdateIn(BaseModel):
    name: str | None = None
    avatar: str | None = None


class ScoreCreateIn(BaseModel):
    profile_id: int
    game_slug: str
    mode: str
    pack: str
    score: int
    highest_tier: int = 0
    duration_s: int = 0


class RunStartIn(BaseModel):
    profile_id: int | None = None
    level: int | None = None
    seed: Annotated[int, Field(ge=0, lt=2**31)] | None = None
    player: Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{8,64}$")] | None = None
    chapter: Annotated[str, Field(max_length=60)] | None = None


class PuzzleReportIn(BaseModel):
    tries: int
    helped: bool = False
    done: bool


def create_app() -> FastAPI:
    app = web.base_app("strata-game", __version__, settings.SETTINGS, commit=COMMIT)
    web.add_error_handlers(app)
    records = add_database(app, db.PROJECT, default=db.default_url)
    spoken = speech.Speech(lambda: Path(settings.SETTINGS.home()) / "speech")

    def numbers() -> system.AppNumbers:
        with Session(records.engine()) as s:
            return system.AppNumbers(
                profiles=profiles.count(s),
                scores=scores.count(s),
                runs=runs.count(s),
                storage_entries=storage.count(s),
                home_bytes=system.folder_bytes(settings.SETTINGS.home()),
            )

    web.add_system(app, __version__, commit=COMMIT, folders={"home": settings.SETTINGS.home}, extra=numbers)

    @app.get("/api/profiles")
    def get_profiles(s: DbSession) -> list[profiles.ProfileOut]:
        return profiles.list_profiles(s)

    @app.post("/api/profiles")
    def post_profile(b: ProfileCreateIn, s: DbSession) -> profiles.ProfileOut:
        return profiles.create_profile(s, b.name, b.avatar)

    @app.get("/api/profiles/{profile_id}")
    def get_profile(profile_id: int, s: DbSession) -> profiles.ProfileOut:
        return profiles.get_profile(s, profile_id)

    @app.put("/api/profiles/{profile_id}")
    def put_profile(profile_id: int, b: ProfileUpdateIn, s: DbSession) -> profiles.ProfileOut:
        return profiles.update_profile(s, profile_id, b.name, b.avatar)

    @app.delete("/api/profiles/{profile_id}")
    def delete_profile(profile_id: int, s: DbSession) -> profiles.ProfileOut:
        return profiles.delete_profile(s, profile_id)

    @app.get("/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}")
    def get_storage_keys(
        profile_id: int,
        game_slug: str,
        namespace: str,
        s: DbSession,
        prefix: str | None = None,
    ) -> storage.StorageKeysOut:
        return storage.list_keys(s, profile_id, game_slug, storage.decode_segment(namespace), prefix)

    @app.delete("/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}", status_code=204)
    def delete_storage_namespace(profile_id: int, game_slug: str, namespace: str, s: DbSession) -> Response:
        storage.clear_namespace(s, profile_id, game_slug, storage.decode_segment(namespace))
        return Response(status_code=204)

    @app.get("/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}/{key:path}")
    def get_storage_value(
        profile_id: int,
        game_slug: str,
        namespace: str,
        key: str,
        s: DbSession,
    ) -> storage.StorageValueOut:
        return storage.get_value(
            s, profile_id, game_slug, storage.decode_segment(namespace), storage.decode_segment(key)
        )

    @app.put("/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}/{key:path}", status_code=204)
    def put_storage_value(
        profile_id: int,
        game_slug: str,
        namespace: str,
        key: str,
        b: storage.StorageValueIn,
        s: DbSession,
    ) -> Response:
        storage.set_value(s, profile_id, game_slug, storage.decode_segment(namespace), storage.decode_segment(key), b)
        return Response(status_code=204)

    @app.delete("/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}/{key:path}", status_code=204)
    def delete_storage_value(profile_id: int, game_slug: str, namespace: str, key: str, s: DbSession) -> Response:
        storage.delete_value(s, profile_id, game_slug, storage.decode_segment(namespace), storage.decode_segment(key))
        return Response(status_code=204)

    @app.post("/api/scores")
    def post_score(b: ScoreCreateIn, s: DbSession) -> scores.ScoreOut:
        return scores.record_score(
            s,
            b.profile_id,
            b.game_slug,
            b.mode,
            b.pack,
            b.score,
            b.highest_tier,
            b.duration_s,
        )

    @app.get("/api/games/{game_slug}/scores")
    def get_game_scores(
        game_slug: str,
        s: DbSession,
        mode: str = "",
        pack: str = "",
        profile_id: int | None = None,
        limit: Annotated[int, Query(ge=1, le=100)] = 20,
    ) -> list[scores.ScoreOut]:
        return scores.list_scores(s, game_slug, mode=mode, pack=pack, profile_id=profile_id, limit=limit)

    @app.post("/api/games/{game_slug}/runs")
    def post_run(game_slug: str, b: RunStartIn, s: DbSession) -> runs.RunOut:
        return runs.start(s, game_slug, b.profile_id, b.level, b.seed, b.player, b.chapter)

    @app.get("/api/games/{game_slug}/ladder")
    def get_ladder(game_slug: str) -> runs.LadderOut:
        return runs.ladder(game_slug)

    @app.get("/api/runs/{run_id}")
    def get_run(run_id: int, s: DbSession) -> runs.RunOut:
        return runs.get(s, run_id)

    @app.put("/api/runs/{run_id}/puzzles/{position}")
    def put_run_puzzle(run_id: int, position: int, b: PuzzleReportIn, s: DbSession) -> runs.RunOut:
        return runs.report(s, run_id, position, b.tries, b.helped, b.done)

    @app.get("/api/profiles/{profile_id}/progress")
    def get_progress(profile_id: int, s: DbSession) -> list[runs.ProgressOut]:
        return runs.progress(s, profile_id)

    @app.post("/api/speech")
    def post_speech(b: speech.SpeechIn) -> speech.SpeechOut:
        return spoken.clips(b.lines, b.parts)

    @app.get(
        "/api/speech/{clip}.wav",
        response_class=FileResponse,
        responses={200: {"content": {"audio/wav": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def get_speech_clip(clip: str) -> FileResponse:
        return FileResponse(
            spoken.path_of(clip), media_type="audio/wav", headers={"Cache-Control": "public, max-age=86400"}
        )

    def card(slug: str, suffix: str, media_type: str) -> FileResponse:
        # The same pictures and loops that `game export` takes. Kept beside the app, as no asset is in the repository.
        file = Path(settings.SETTINGS.home()) / "cards" / f"{slug}.{suffix}"
        if not re.fullmatch(r"[a-z0-9-]{1,60}", slug) or not file.is_file():
            raise KeyError(f"There is no card {suffix} for {slug}.")
        return FileResponse(file, media_type=media_type, headers={"Cache-Control": "public, max-age=3600"})

    @app.get(
        "/api/cards/{slug}.jpg",
        response_class=FileResponse,
        responses={200: {"content": {"image/jpeg": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def get_card(slug: str) -> FileResponse:
        return card(slug, "jpg", "image/jpeg")

    @app.get(
        "/api/cards/{slug}.mp4",
        response_class=FileResponse,
        responses={200: {"content": {"video/mp4": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def get_card_video(slug: str) -> FileResponse:
        return card(slug, "mp4", "video/mp4")

    @app.get(
        "/api/etch/v1/canopy.png",
        response_class=Response,
        responses={200: {"content": {"image/png": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_canopy(
        leaf: Annotated[list[str], Query(min_length=1, max_length=8)],
        normals: bool = False,
        light: Annotated[float, Query(ge=0.25, le=4)] = 1.0,
    ) -> Response:
        """A foliage texture Etch heaps from leaf models; the first one asked for takes it some seconds."""
        params = [("leaf", etch_proxy.validate_segment(each, "leaf name")) for each in leaf]
        params += [("normals", str(normals).lower()), ("light", str(light))]
        return etch_proxy.fetch_upstream("/api/v1/canopy.png", params, timeout_s=60.0)

    @app.get("/api/etch/v1/pictures/{name}/meta")
    def proxy_etch_picture_meta(
        name: str,
        look: str | None = None,
        tag: str = "",
    ) -> Response:
        clean = etch_proxy.validate_segment(name.removesuffix(".png"), "picture name")
        params = [("look", look or settings.default_look())]
        if tag:
            params.append(("tag", tag))
        return etch_proxy.fetch_upstream(f"/api/v1/pictures/{urllib.parse.quote(clean, safe='')}/meta", params)

    @app.get("/api/etch/v1/pictures/{name}")
    def proxy_etch_picture(
        name: str,
        look: str | None = None,
        format: Literal["png", "svg"] = "png",
        size: Annotated[int, Query(ge=16, le=1024)] = 256,
        background: Literal["white", "transparent"] = "transparent",
        tag: str = "",
        colour: str = "",
    ) -> Response:
        # Strip optional legacy `.png` suffix so older `strata-react/game` callers still resolve cleanly.
        clean = etch_proxy.validate_segment(name.removesuffix(".png"), "picture name")
        params = [("look", look or settings.default_look()), ("format", format), ("background", background)]
        if format == "png":
            params.append(("size", str(size)))
        if tag:
            params.append(("tag", tag))
        if colour:
            params.append(("colour", colour))
        resp = etch_proxy.fetch_upstream(f"/api/v1/pictures/{urllib.parse.quote(clean, safe='')}", params)
        if (
            format == "svg"
            and background == "transparent"
            and resp.status_code == 200
            and "svg" in (resp.media_type or "").lower()
        ):
            raw = bytes(resp.body).decode("utf-8", errors="replace")
            stripped = strip_svg_background(raw)
            headers = {k: v for k, v in resp.headers.items() if k.lower() not in {"content-length", "content-type"}}
            return Response(
                content=stripped.encode("utf-8"),
                status_code=resp.status_code,
                media_type=resp.media_type,
                headers=headers,
            )
        return resp

    @app.get("/api/etch/v1/sounds/best.wav")
    def proxy_etch_best_sound(
        name: str,
        action: str = "",
        asset_id: int | None = None,
        clip: str = "",
        tag: Annotated[list[str], Query()] = [],  # noqa: B006
    ) -> Response:
        params = [("name", name)]
        if action:
            params.append(("action", action))
        if asset_id is not None:
            params.append(("asset_id", str(asset_id)))
        if clip:
            params.append(("clip", clip))
        for item in tag:
            params.append(("tag", item))
        return etch_proxy.fetch_upstream("/api/v1/sounds/best.wav", params)

    @app.get(
        "/api/etch/v1/sounds/{sound_id}.wav",
        responses={200: {"content": {"audio/wav": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_sound(sound_id: int) -> Response:
        return etch_proxy.fetch_upstream(f"/api/v1/sounds/{sound_id}.wav", [])

    @app.get("/api/etch/v1/sounds")
    def proxy_etch_sounds(
        name: str,
        action: str = "",
        asset_id: int | None = None,
        clip: str = "",
        tag: Annotated[list[str], Query()] = [],  # noqa: B006
    ) -> Response:
        params = [("name", name)]
        if action:
            params.append(("action", action))
        if asset_id is not None:
            params.append(("asset_id", str(asset_id)))
        if clip:
            params.append(("clip", clip))
        for item in tag:
            params.append(("tag", item))
        return etch_proxy.fetch_upstream("/api/v1/sounds", params)

    @app.get("/api/etch/v1/sound-actions")
    def proxy_etch_sound_actions(family: str = "") -> Response:
        params = [("family", family)] if family else []
        return etch_proxy.fetch_upstream("/api/v1/sound-actions", params)

    @app.post(
        "/api/etch/v1/bundle",
        response_class=Response,
        responses={200: {"content": {BUNDLE_MEDIA_TYPE: {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_bundle(body: BundleRequest) -> Response:
        return etch_proxy.post_upstream_bundle(body.paths)

    @app.get("/api/etch/v1/pictures")
    def proxy_etch_pictures(
        q: str = "",
        category: str = "",
        look: str = "",
        after: int | None = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 60,
    ) -> Response:
        params: list[tuple[str, str]] = [("status", "approved"), ("limit", str(limit))]
        if q:
            params.append(("q", q))
        if category:
            params.append(("category", category))
        if look:
            params.append(("look", look))
        if after is not None:
            params.append(("after", str(after)))
        return etch_proxy.fetch_upstream("/api/pictures", params)

    @app.get("/api/etch/v1/models")
    def proxy_etch_models(
        q: str = "",
        category: str = "",
        pack: str = "",
        after: int | None = None,
        limit: Annotated[int, Query(ge=1, le=200)] = 60,
    ) -> Response:
        params: list[tuple[str, str]] = [("status", "approved"), ("limit", str(limit))]
        if q:
            params.append(("q", q))
        if category:
            params.append(("category", category))
        if pack:
            params.append(("pack", pack))
        if after is not None:
            params.append(("after", str(after)))
        return etch_proxy.fetch_upstream("/api/models", params)

    @app.get("/api/etch/v1/models/{name}/meta")
    def proxy_etch_model_meta(name: str, variant: str = "") -> Response:
        clean = etch_proxy.validate_segment(name, "model name")
        params = [("variant", variant)] if variant else []
        return etch_proxy.fetch_upstream(f"/api/v1/models/{urllib.parse.quote(clean, safe='')}/meta", params)

    def _colour_params(http: Request, colour: str | None) -> list[tuple[str, str]]:
        out: list[tuple[str, str]] = []
        if colour:
            out.append(("colour", colour))
        for key, value in http.query_params.items():
            if (key == "material" or key.startswith(("colour.", "material."))) and value:
                out.append((key, value))
        return out

    @app.get(
        "/api/etch/v1/models/{name}/model.glb",
        responses={200: {"content": {"model/gltf-binary": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_model_glb(
        name: str,
        http: Request,
        variant: str = "",
        detail: str = "",
        colour: str | None = None,
        normalize: bool = False,
        max_texture: Annotated[int | None, Query(ge=64, le=2048)] = None,
    ) -> Response:
        clean = etch_proxy.validate_segment(name, "model name")
        params: list[tuple[str, str]] = []
        if variant:
            params.append(("variant", variant))
        if detail:
            params.append(("detail", detail))
        params.extend(_colour_params(http, colour))
        if normalize:
            params.append(("normalize", "true"))
        if max_texture is not None:
            params.append(("max_texture", str(max_texture)))
        return etch_proxy.fetch_upstream(f"/api/v1/models/{urllib.parse.quote(clean, safe='')}/model.glb", params)

    # By number: the same bytes for good, so a finished game keeps the look it was tested with.
    @app.get(
        "/api/etch/v1/instances/{model_id}/model.glb",
        responses={200: {"content": {"model/gltf-binary": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_instance_glb(
        model_id: int,
        http: Request,
        detail: str = "",
        colour: str | None = None,
        normalize: bool = False,
        max_texture: Annotated[int | None, Query(ge=64, le=2048)] = None,
    ) -> Response:
        params: list[tuple[str, str]] = [("detail", detail)] if detail else []
        params.extend(_colour_params(http, colour))
        if normalize:
            params.append(("normalize", "true"))
        if max_texture is not None:
            params.append(("max_texture", str(max_texture)))
        return etch_proxy.fetch_upstream(f"/api/v1/instances/{model_id}/model.glb", params)

    @app.get(
        "/api/etch/v1/models/{name}/still.png",
        responses={200: {"content": {"image/png": {"schema": {"type": "string", "format": "binary"}}}}},
    )
    def proxy_etch_model_still(
        name: str,
        variant: str = "",
        look: str = "standard",
        size: Annotated[int | None, Query(ge=16, le=1024)] = None,
        detail: str = "full",
    ) -> Response:
        clean = etch_proxy.validate_segment(name, "model name")
        params: list[tuple[str, str]] = [("look", look), ("detail", detail)]
        if variant:
            params.append(("variant", variant))
        if size is not None:
            params.append(("size", str(size)))
        return etch_proxy.fetch_upstream(f"/api/v1/models/{urllib.parse.quote(clean, safe='')}/still.png", params)

    def _taxonomy(path: str, params: Sequence[tuple[str, str]] = ()) -> Response:
        return etch_proxy.fetch_upstream(
            path,
            params,
            base_url=settings.taxonomy_url(),
            pass_headers=("Cache-Control",),
            service_name="Taxonomy",
        )

    @app.get("/api/taxonomy/v1/concepts")
    def proxy_taxonomy_concepts() -> Response:
        return _taxonomy("/api/v1/concepts")

    @app.get("/api/taxonomy/v1/concepts/version")
    def proxy_taxonomy_concepts_version() -> Response:
        return _taxonomy("/api/v1/concepts/version")

    @app.get("/api/taxonomy/v1/concepts/{concept_id}")
    def proxy_taxonomy_concept(concept_id: int) -> Response:
        return _taxonomy(f"/api/v1/concepts/{concept_id}")

    @app.get("/api/taxonomy/v1/colouring")
    def proxy_taxonomy_colouring(concept: Annotated[list[int], Query()] = []) -> Response:  # noqa: B006
        params = [("concept", str(cid)) for cid in concept]
        return _taxonomy("/api/v1/colouring", params)

    @app.get("/api/taxonomy/v1/colours")
    def proxy_taxonomy_colours() -> Response:
        return _taxonomy("/api/v1/colours")

    @app.get("/api/taxonomy/v1/materials")
    def proxy_taxonomy_materials(family: Annotated[str, Query(max_length=40)] = "") -> Response:
        params = [("family", family)] if family else ()
        return _taxonomy("/api/v1/materials", params)

    @app.get("/api/taxonomy/v1/concepts/{concept_id}/materials")
    def proxy_taxonomy_concept_materials(concept_id: int) -> Response:
        return _taxonomy(f"/api/v1/concepts/{concept_id}/materials")

    @app.get("/api/taxonomy/v1/world/gaps")
    def proxy_taxonomy_world_gaps(
        word_list: Annotated[str | None, Query(alias="list", max_length=100)] = None,
        require: Annotated[list[str], Query()] = [],  # noqa: B006
    ) -> Response:
        params: list[tuple[str, str]] = []
        if word_list:
            params.append(("list", word_list))
        for field_name in require:
            params.append(("require", field_name))
        return _taxonomy("/api/v1/world/gaps", params)

    @app.get("/api/taxonomy/v1/find")
    def proxy_taxonomy_find(name: Annotated[str, Query(min_length=1, max_length=200)]) -> Response:
        return _taxonomy("/api/v1/find", [("name", name)])

    @app.get("/api/taxonomy/v1/pronunciations")
    def proxy_taxonomy_pronunciations(
        text: Annotated[str, Query(min_length=1, max_length=200)],
        meaning: Annotated[str, Query(max_length=40)] = "",
    ) -> Response:
        params = [("text", text)]
        if meaning:
            params.append(("meaning", meaning))
        return _taxonomy("/api/v1/pronunciations", params)

    @app.get("/api/world/town")
    def get_world_town(
        complexity: str = "3",
        chunks: str | None = None,
    ) -> world.WorldDistrictSlice:
        parsed = world.parse_chunk_coords(chunks) if chunks is not None else None
        return market_world.get_district_slice(complexity=complexity, chunks=parsed)

    @app.get("/api/world/chunks/{chunk_x}/{chunk_z}")
    def get_world_chunk(
        chunk_x: int,
        chunk_z: int,
        complexity: str = "3",
    ) -> world.WorldDistrictSlice:
        return market_world.get_district_slice(complexity=complexity, chunks=[(chunk_x, chunk_z)])

    @app.get("/api/world/buildings/{building_id}/interior")
    def get_world_interior(building_id: str) -> world.WorldInteriorPayload:
        return market_world.get_building_interior(building_id)

    @app.get("/api/world/slices/turn-the-day")
    def get_world_turn_the_day_slice() -> world.WorldTurnTheDaySlice:
        return world.get_turn_the_day_slice()

    web.add_web(app, STATIC, LANDING)
    return app


def main(argv: Sequence[str] | None = None) -> None:
    web.serve(create_app(), argv, default_port=8381, banner=f"settings and records: {settings.SETTINGS.home()}")
