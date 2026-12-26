# Overview

`strata-game` hosts lazy-loaded internal browser games on top of the Strata stack:

- **Backend (`src/strata_game/`)**: FastAPI + SQLAlchemy (`strata-python[db]`, SQLite fallback or shared Postgres) serving:
  - `/api/profiles*` — privacy-safe nickname + Etch `child-vivid` avatar slots (no personal identifiers stored).
  - `/api/profiles/{profile_id}/games/{game_slug}/storage/{namespace}[/{key}]` — server-backed persistence for ignifx's `app.storage` (`createHttpStorageBackend` in `strata-react/game`).
  - `/api/scores` and `/api/games/{game_slug}/scores` — personal bests and family leaderboards.
  - `/api/etch/v1/*` — read-only reverse proxy to `strata-etch` pictures, sounds, and sound actions.
- **Shared game plumbing (`strata-react/game`)**: `IgnifxStage` (WebGPU canvas host + fallback notice), `etchAssets` / `createEtchFetch` (Etch sprites and WAV sounds with WebAudio fallback), `createHttpStorageBackend`, and `HoldToConfirmButton` (child-proof exit control).
- **Frontend (`web/src/`)**: Shelf (`/`), full-bleed lazy-loaded game player (`/games/:slug`), System (`/system`), and Settings (`/settings`).
- **Game #1 (`web/src/games/boing-box/`)**: **BoingBox** — 2D physics drop-bounce-merge using bare Etch `child-vivid` sprites, `@ignifx/2d`, `@ignifx/physics-2d` (Rapier, base64-inlined WASM), `@ignifx/particles-2d`, `@ignifx/audio`, and `@ignifx/input`.
