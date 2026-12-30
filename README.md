# strata-game

Host app and arcade for internal Strata games built on [ignifx](https://github.com/astrum-forge/ignifx) (WebGPU), [strata-etch](https://github.com/jburnhams/strata-etch), [strata-taxonomy](https://github.com/jburnhams/strata-taxonomy), [strata-python](https://github.com/jburnhams/strata-python), and [strata-react](https://github.com/jburnhams/strata-react) (`strata-react/game`).

## Current games

- **Post Island** (`post-island`) — an early 3D trial in plain blocks: lay out cards to send a robot postie (Tuppence) to the right door, press Go, and rewind along the strip to see what happened.
- **Potion Shop** (`potion-shop`) — a 3D shop at night: pour what an animal customer asks for up to the right mark on the jug, warm it if it says so, pull the lever, and see what it does to them. A hundred and seventy orders made by hand in thirty-four chapters (marked halves, quarters, thirds and fifths first, then one-figure amounts, two figures and hundreds) on the shared chapter map, surprise orders from the server, and free mixing.
- **Cube Cakes** (`cube-cakes`) — a 3D bakery: a party of mice orders a cake of one cube each, the player sets how long (and how many rows) the tin is with levers, pulls the handle, and a cube of the cake goes to hover over each mouse in the queue. Thirty cakes made by hand in six chapters, two of them with a box for the cake to fit, on the shared chapter map, each with a bonus one, surprise orders from the server, and Pip's first cake.
- **Freight Shift** (`freight-shift`) — a removal depot in 3D: fit the load on the van's squares, turning pieces as needed, then press Dispatch to see whether it all goes in and can get out again at each stop. Twenty-one vans made by hand in five chapters on the shared chapter map, each with a bonus one, surprise jobs from the server, and Marlow the pangolin to help. The depot is the first of its three places; Pip guides a first van; the docks and airfield are not built.
- **The Silly Theatre** (`silly-theatre`) — a quick 3D puppet theatre: twenty requests made by hand in five chapters on the shared chapter map, each chapter with a bonus one, fresh requests from the server, and a free stage. Build a sentence from word tiles, raise the curtain, and watch actors obey words, punctuation, and real `strata-taxonomy` / `strata-etch` facts literally.
- **The Treasure Maze** (`treasure-maze`): find the treasure in a hedge maze, 28 mazes made by hand in seven chapters on the shared chapter map, each with a bonus maze, and surprise mazes from the server; later chapters add a locked gate and its key, bring the view down into the maze (with the hero's own eyes as a choice), time the first look and ration looks from above.
- **Turn the Day** (`turn-the-day`) — set the town's clock for every bell (six chapters with days made by hand, a bonus one and surprise ones: AM/PM, chained clues, digital tickets), pull the lever, and watch the whole day unfold across Clock Tower Square.
- **Market World** (`world`) — zoom from a bird's-eye view of the 3-district, `112 × 80 m` Market Town, read from `strata-taxonomy`, into Street View and step inside six unified-floorplan buildings (including `theatre`, articulated drawers, and live BDDL instance state), using `strata-python`'s `TownDocument`, `FloorplanDocument`, chunk slicing, and `ComplexityTier`, live Etch per-part material/colour overrides, distance-based coarse LODs, optional Taxonomy concept notes, floating-origin chunking, and links to all seven arcade games (`turn-the-day`, `cube-cakes`, `potion-shop`, `post-island`, `silly-theatre`, `freight-shift`, `treasure-maze`).

## Shared modules

- `web/src/engine/` — the one doorway between games and `@ignifx/*` (`EngineStage`, `openBlockScene` with `surface` and instanced `scatter` for scenery, `readGlb`, `createScenery`, `createLodController`/`chooseDetailLevel`, `RoomStage`/`openRoom` for a lit room with physics, `frames.ts` coordinate conversions, `WorldStage`/`openWorldScene`, `openPuffs`, `sequence`/`createPlayhead`, `useSounds`).
- `web/src/bakery/` with `src/strata_game/bakery.json` — the one Corner Bakery that Cube Cakes, Turn the Day and Market World all draw.
- `web/src/town/` — shared 3D town kit (`astronomy.ts` UK ephemeris for Sun/Moon/stars, `dayAt(minutes, location)` physically grounded lighting with zero phantom shadows on moonless nights, `sky.ts` equirectangular sky dome & phased Moon billboard, `bakery.ts` the shared bakery at 7am with Batch the baker and bread-carrying customers, 6-layer `TownDocument` + A* `findPath()` + `TURN_THE_DAY_TOWN`, and `openTown()` loading Etch models with plain-shape fallbacks and animated clock hands).
- `web/src/games/world.ts` — live `strata-taxonomy` world-facts client via `strata-react/taxonomy` (`createTaxonomyApi`), propagating errors to callers with no built-in fallback catalogue (`computeBodySpec`, `soundActionFor`, `formatMass`, `formatSize`).
- `web/src/games/shapes-atlas.ts` — padded procedural 2D shapes atlas (`512×256`, `96×96` frames with `32px` gaps and extruded `solid`), `wrapShapesFetch`, theme helpers, and `setSpriteColor`.

## Quick start

```bash
uv sync
./game doctor
./game profiles --add Fox --avatar fox
./game serve                      # http://127.0.0.1:8381
```

```bash
cd web
npm install
npm run dev                       # Vite dev server proxying /api to :8381
npm run build                     # writes into src/strata_game/server/static/
```

## Static edition

Post Island is also published as plain files, with no server: see [docs/publishing.md](docs/publishing.md).

## Checks

The tests of `game export` run `ffmpeg`, so install it first.

```bash
./scripts/check
uv run strata-db check
uv run pytest tests/unit --pg -n auto
uv run pytest tests/integration -n auto
cd web && npm run lint && npm run typecheck && npm run api-types:check && npm run test:coverage:gate && npm run test:visual
```
