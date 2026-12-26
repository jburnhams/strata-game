# Overview

`strata-game` hosts lazy-loaded internal browser games on top of the Strata stack:

- **Backend (`src/strata_game/`)**: FastAPI + SQLAlchemy (`strata-python[db]`, SQLite fallback or shared Postgres) serving:
  - `/api/profiles*` — privacy-safe nickname + Etch `child-vivid` avatar slots (no personal identifiers stored).
  - `/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}[/{key}]` — server-backed persistence for ignifx's `app.storage` (`createHttpStorageBackend` in `strata-react/game`).
  - `/api/scores` and `/api/games/{game_slug}/scores` — personal bests and family leaderboards.
  - `/api/etch/v1/*` — read-only reverse proxy to `strata-etch` pictures (including approved browse), 3D models (`meta`, `model.glb`, `still.png`), sounds, and sound actions; `instances/{id}/model.glb` and `sounds/{id}.wav` ask by number.
  - `/api/taxonomy/v1/*` — read-only reverse proxy to `strata-taxonomy` concepts, world facts, finds, and pronunciations.
- **Shared game plumbing (`strata-react/game`)**: `IgnifxStage` (WebGPU canvas host + fallback notice), `etchAssets` / `createEtchFetch` (Etch sprites and WAV sounds with WebAudio fallback), `createHttpStorageBackend`, and `HoldToConfirmButton` (child-proof exit control).
- **Our own engine (`web/src/engine/`)**: the one doorway between a new game and the engine underneath. New games import from here and never from `@ignifx/*` (a unit test holds the line), so pieces can move from ignifx to our own code without any game changing. It holds `EngineStage` (the canvas), `openBlockScene` (a 3D scene of plain shapes with shadows and a camera that fits the floor to the canvas) and `sequence` / `createPlayhead` (time that can be played, paused and rewound to any moment). It grows as games need it.
- **Frontend (`web/src/`)**: Shelf (`/`), full-bleed lazy-loaded game player (`/games/:slug`), System (`/system`), and Settings (`/settings`).
- **World-facts helper (`web/src/games/world.ts`)**: loads live `strata-taxonomy` concepts and world facts with curated fallback definitions, deriving safe Rapier 2D body specs and canonical sound actions.
- **Game #1 (`web/src/games/boing-box/`)**: **BoingBox** — 2D physics drop-bounce-merge using bare Etch `child-vivid` sprites, Taxonomy sound overlays, `@ignifx/2d`, `@ignifx/physics-2d` (Rapier, base64-inlined WASM), `@ignifx/particles-2d`, `@ignifx/audio`, and `@ignifx/input`.
- **Game #2 (`web/src/games/playground-2d/`)**: **Physics Playground 2D** — interactive Rapier 2D sandbox spawning Taxonomy concepts at toybox or real metric scale with Earth/Moon/Float gravity, hollow box/ramp/seesaw props, drag-and-fling, Etch sounds, live World Inspector, and spatial-relation sentences.
- **Game #3 (`web/src/games/post-island/`)**: **Post Island** — an early trial in plain blocks. Lay out cards to send a robot postie to the right door, press Go, and rewind to the card that went wrong. Ten maps, kept in `levels.json`; `rules.ts` works out a run with no graphics, `story.ts` turns it into poses and `scene.ts` draws it. Beyond the ten, `src/strata_game/post_island.py` makes a bag of five fresh maps for any of twelve levels (`LADDER`), each solved before it is served; a change to the rules goes in both `rules.ts` and `post_island.py`, then `uv run python tests/utils/post_island_runs.py`.
