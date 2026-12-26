# Overview

`strata-game` hosts lazy-loaded internal browser games on top of the Strata stack:

- **Backend (`src/strata_game/`)**: FastAPI + SQLAlchemy (`strata-python[db]`, SQLite fallback or shared Postgres) serving:
  - `/api/profiles*` — privacy-safe nickname + Etch `child-vivid` avatar slots (no personal identifiers stored).
  - `/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}[/{key}]` — server-backed persistence for ignifx's `app.storage` (`createHttpStorageBackend` in `strata-react/game`).
  - `/api/scores` and `/api/games/{game_slug}/scores` — personal bests and family leaderboards.
  - `/api/etch/v1/*` — read-only reverse proxy to `strata-etch` pictures (including approved browse), 3D models (`meta`, `model.glb`, `still.png`), sounds, and sound actions.
  - `/api/taxonomy/v1/*` — read-only reverse proxy to `strata-taxonomy` concepts, world facts, finds, and pronunciations.
- **Shared game plumbing (`strata-react/game`)**: `IgnifxStage` (WebGPU canvas host + fallback notice), `etchAssets` / `createEtchFetch` (Etch sprites and WAV sounds with WebAudio fallback), `createHttpStorageBackend`, and `HoldToConfirmButton` (child-proof exit control).
- **Frontend (`web/src/`)**: Shelf (`/`), full-bleed lazy-loaded game player (`/games/:slug`), System (`/system`), and Settings (`/settings`).
- **World-facts helper (`web/src/games/world.ts`)**: loads live `strata-taxonomy` concepts and world facts with curated fallback definitions, deriving safe Rapier 2D body specs and canonical sound actions.
- **Game #1 (`web/src/games/boing-box/`)**: **BoingBox** — 2D physics drop-bounce-merge using bare Etch `child-vivid` sprites, Taxonomy sound overlays, `@ignifx/2d`, `@ignifx/physics-2d` (Rapier, base64-inlined WASM), `@ignifx/particles-2d`, `@ignifx/audio`, and `@ignifx/input`.
- **Game #2 (`web/src/games/playground-2d/`)**: **Physics Playground 2D** — interactive Rapier 2D sandbox spawning Taxonomy concepts at toybox or real metric scale with Earth/Moon/Float gravity, hollow box/ramp/seesaw props, drag-and-fling, Etch sounds, live World Inspector, and spatial-relation sentences.
