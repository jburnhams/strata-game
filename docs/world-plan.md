# Strata Taxonomy, Etch, and Market World

Living architecture and implementation plan, refined from the original *Strata Taxonomy and Etch* proposal (2026-12-27) using local findings from `imagineio/PhysicalAI-SimReady-Homes`, `nvidia/simready-assets`, and the existing `strata-taxonomy` / `strata-etch` / `strata-game` / `ignifx` codebases.

## Decision

Keep two core systems. **Taxonomy describes what exists, how things relate and what they can do. Etch supplies the assets, generators and adapters that make a particular world visible and interactive.** On 2026-12-29 the owner settled where a world itself is kept: its logical layout and exact dimensions are data in strata-taxonomy, apart from its facts about the real world; `strata-game` builds the OpenUSD world from them, asks strata-taxonomy the logical questions (driving directions, which drawer holds the fork) and holds what changes in play. Market World is read from there since 2026-12-30 (`src/strata_game/{world_source,world_things,market_world}.py`); `game world-usd FOLDER` (`world_usd.py`) builds the OpenUSD form of the same revision and checks it (Phase W5). There is no separate `strata-world` repo for now; if city-scale services outgrow Etch + `strata-python`, extract cleanly from the shared library later.

- **Master world state is immutable / versioned for now.** Mutability, savegame conflict resolution, and per-profile overlay branches are deferred.
- **Games reference read-only slices from the master world** and manage their own runtime state and gameplay on top.
- **Build `world` (*Market World*) directly in `strata-game`** as a playable Google-Earth → Street View → Enter Building explorer first, so the shared engine, slice contracts, coordinate transforms, and asset pipelines are proven on a real interactive world before attaching *Turn the Day*, *Potion Shop*, *The Ferry*, and *Bridge Builder*.
- Build our own generators for streets, buildings and floor plans. Keep *PhysicalAI SimReady Homes* strictly as a design reference (CC BY-NC 4.0 + proprietary companion assets) and trial *NVIDIA SimReady Assets* (CC BY 4.0) and *Scene Synthesizer* behind replaceable importers so no world depends on them.

The test of interchangeability remains whether another tool can read the layout, replace a cabinet and still answer **"which drawer contains my fork?"** after the scene is rebuilt.

## 1. Ownership

| Question | Taxonomy | Etch | `strata-game` (runtime) |
|---|---|---|---|
| What is a drawer? | Concept, parts, affordances, permissible states | Reusable visual and physical representations | Runtime control (kinematic slide or dynamic joint) |
| How does it open? | Action, preconditions, normalised openness `[0, 1]` and effects | Handle, local axis, joint limits and asset binding | Live openness state and animation |
| How heavy is it? | Units, material properties, typical ranges and specified mass | Geometry, measured/computed mass, CoM and inertia | Physics solver bodies (Havok / Rapier) |
| Where is it? | Building, room, cabinet, placement constraints and anchors | Resolved transforms, geometry and clearances | Streaming origin and active camera |
| What is inside? | Persistent master instance IDs and containment (or `unknown`) | Tray geometry, packing and contact surfaces | Ephemeral moves during a game/run |
| What has changed? | New immutable master revision (mutability deferred) | Regenerated asset/stage revision | Local game state & run overlays |

Keep **concepts**, **templates** and **instances** distinct inside Taxonomy. A drawer can contain cutlery; a kitchen template might request six forks; drawer `drawer-4201` in house 42 contains six forks in master revision `v1` (while `cottage_1` has `contents_known = false`, distinct from `house_43`'s known empty drawer).

Etch stays a **multi-format asset library** (SVG, WAV, GLB, OpenUSD — explicitly tagged per asset revision) with bidirectional adapters (`GLB ↔ USD`) and an on-demand stage slicer emitting lightweight browser slices (JSON manifest + referenced GLB URLs + companion physics/semantic bindings).

## 2. Canonical formats (one per domain)

| Domain | Canonical format | Boundary |
|---|---|---|
| Vocabularies & glossaries | Existing Markdown/CSV + SKOS/SSSOM | Unchanged from current `strata-taxonomy` |
| Concepts, templates & master world graph | **JSON-LD 1.1** with stable IRIs + SHACL | One graph exchange format over Postgres; no second `scene_graph.json` dialect |
| Household / physical task conditions | **BDDL** | Pinned domain and `oewn-*` synset grounding; report unsupported predicates |
| Composed master 3D world | **OpenUSD** (`UsdSemantics` + `UsdPhysics`) | Portable relative paths; payloads for building interiors and concealed containers |
| Browser delivery | **glTF 2.0 / GLB + companion JSON** | Derived slice for Babylon Lite / `ignifx`; preserves instance IDs, joint limits, and usable volumes |
| Geographic (`GeoJSON`) & BIM (`IFC 4.3`) | **Deferred** | Add only when exchanging real GIS site data or BIM models |

## 3. Coordinate frames (three frames, one transform layer)

External tools and our browser engine disagree on both up-axis and handedness:

1. **Strata canonical & OpenUSD default / glTF 2.0:** right-handed, **`Y-up`**, `+Z` front, metres (`kilogramsPerUnit = 1`).
2. **External robotics / CAD / SimReady / Scene Synthesizer / Blender / GIS ENU:** right-handed, **`Z-up`** (converted at adapter boundaries; never silently rewritten on disk).
3. **`ignifx` / Babylon Lite / Havok runtime:** **left-handed**, `Y-up`, `+Z` forward (`ADR-0011`; Babylon Lite places `scale(-1, 1, 1)` on `__root__`).

Every OpenUSD stage, asset binding, and slice manifest carries an explicit `CoordinateFrame`. One tested helper (`web/src/engine/frames.ts`, mirrored in `strata-python` when `[usd]` lands) converts positions, yaw, joint slide axes (`+X → -X`, `+Z → +Z`), and hinge rotation limits (`[lo, hi] → [-hi, -lo]`) cleanly. Store poses **parent-relative** so moving a building or swapping a cabinet never invalidates child coordinates and indoor physics runs around a building-local origin `(0, 0, 0)` free of float32 jitter.

## 4. Binding Taxonomy to OpenUSD & browser slices

Keep three identifiers distinct:

| Identifier | Example | Lifetime |
|---|---|---|
| Concept | `urn:strata:concept:fork` (linked to `oewn-*` / Wikidata Q-code) | Shared by every fork |
| Asset revision | `cutlery/stainless-fork/v3.usdc` (or Etch instance ID) | Shared by instances using that model |
| World instance | `urn:strata:instance:fork-7841` | Survives moves, asset swaps and prim renames |

Apply `SemanticsLabelsAPI:strata` (and optional `SemanticsLabelsAPI:wikidata_qcode` / `SemanticsLabelsAPI:material`) to the object root and store `strata:instanceId` on the placement wrapper outside the shared asset reference.

For articulated drawers, semantic openness in `[0, 1]` binds to the authored prismatic joint limits: with `[0, 0.35]` m (`house_42`), 40% open is `0.14` m; with `[0, 0.28]` m (`house_43`), 40% open is `0.112` m. Containment checks `(inside ?item ?container)` evaluate the item's local position against the container's `usable_volume` in the container's own frame.

## 5. Asset normalization pipeline (Etch / `strata-python`)

Raw desktop/robotics assets are far too heavy for browser worlds (`nvidia/simready-assets` ships `2048×2048` PNGs on a 16 cm fork and `110+ MB` of `4096×4096` tiling PNGs on a filing cabinet). Normalization splits into two passes while leaving the immutable master intact:

1. **Pass 1 — Generalize part materials first:** detect generic/tiling materials via `SemanticsLabelsAPI:material`, `*_tile_*` / repeat wrap flags, and image variance stats (near-uniform albedo, near-flat normals). Replace them with shared Strata material concepts (`MaterialLook` / `strata_python.colours.Part`) keeping mean colour/metallic/roughness defaults. This strips redundant multi-megabyte textures, improves GPU sharing, enables `?colour=`/`?material=` overrides and `lamplit` visual coherence, and unlocks `strata_python.model3d.detail` (`manifold3d`) LOD simplification.
2. **Pass 2 — Downsample & compress bespoke textures only:** for unique UV artwork (labels, book covers, clock faces), cap dimensions by physical size into `128 / 256 / 512 / 1024` tiers inside core glTF 2.0 (no `KHR_texture_basisu` yet): JPEG for opaque albedo, PNG for alpha albedo and non-flat normals, and scalar collapse for low-variance ORM maps.

## 6. Empirical SimReady findings (2026-12-27)

Evaluated locally outside all git repos using `usd-core 0.26.11` and `pyarrow`:

### `imagineio/PhysicalAI-SimReady-Homes` (study only — no asset reuse)
- **Licence:** scenes are CC BY-NC 4.0 (gated); companion `imagineio/PhysicalAI-SimReady-Assets` is **`imagineio-proprietary` (All Rights Reserved)** — zero direct reuse permitted.
- **Structure:** 1,000 scenes = exactly 4 floorplans (`scandinavian_1br/2br/3bed/4br`) × 250 seeds, `1.56 GB` total (mean `1.56 MB`/scene because 76–93 furniture/texture refs point to remote HTTPS URLs). Kitchens are only `l` (750) or `u` (250).
- **Worth adopting as design patterns:** 3-stage `layout_spec → floorplan (rooms + shared walls[] + openings[]) → scene_graph` JSON; explicit 5-box hollow drawer geometry + `BaseAnchor` + `RootFixedJoint`; multi-token `SemanticsLabelsAPI:class`; offline `validate_scene.py` rejecting leaked absolute paths; `metadata.json`'s `physics_index` companion; and resolving `.usdz` paths with `.resolve()` (Kit silently drops internal payload layers on relative `.usdz` paths).
- **Reality check on drawer contents:** `scandinavian_1br` had zero utensils; `scandinavian_3bed` placed a single sibling `cutlery_organizer_36_inch.usd` ref (not individual manipulable forks inside the drawer).

### `nvidia/simready-assets` (directly usable — CC BY 4.0)
- **Licence:** ungated, CC BY 4.0 (`com.nvidia.simready.packaging.json` + `.metadata/LICENSE.txt`).
- **Structure:** layered `base.usda` + `physics.usda` + per-engine `variantSets` (`MuJoCo`, `Newton`, `PhysX`) + `customLayerData` conformance checks + SHA-256 BOM manifest.
- **Semantics & materials:** `SemanticsLabelsAPI:wikidata_qcode` (`Q81881` fork, `Q2741056` cabinet) + `SemanticsLabelsAPI:material` (`steel`, `plastic`, `clear_glass`), plus dual `UsdPreviewSurface` (`Albedo` + `ORM` + `Normal`) alongside `OmniPBR` MDL — directly convertible to GLB without MDL compilation.
- **Key gotchas to handle in our importer:**
  1. `instanceable = true` hides meshes from plain `stage.Traverse()` — importers must pass `Usd.TraverseInstanceProxies()`.
  2. `cabinet_file_a01` uses `approx=sdf` colliders (6 prismatic drawers along `+X`, `0 → 0.294` m; 4 revolute doors around `Z`, `±90°`; `38,908` verts / `41,694` faces) — convert hollow drawers to 5-wall compound boxes for Havok.
  3. Mixed drawer slide axes across sources (`+Y` in Imagine.io, `+X` in NVIDIA) require normalization into the asset's canonical frame on import.
  4. Heavy 2K/4K tiling PNGs (`5.9 MB` fork, `110+ MB` cabinet) motivate Pass 1 material generalization above.

## 7. Phased roadmap & interoperability test

### Phase W1 — Market World explorer slice in `strata-game` (complete)
- [x] Immutable master world API (`GET /api/world/town`, `GET /api/world/buildings/{id}/interior`) serving `market-town` district slice + lazy building interiors (`house_42` with 6 forks inside drawer `drawer-4201`, `house_43` with known empty drawer `drawer-4301`, `potion_shop`, `bakery`, `cottage_1` with `contents_known = false`).
- [x] Reusable `web/src/engine/` primitives: `frames.ts` (RH `Y-up` ↔ `Z-up` ↔ `ignifx` LH `Y-up` + `isPointInsideVolume`), `world-stage.ts` (smooth camera glide, pure `daylightAt(minutes)` sun/sky cycle, ray-AABB picking), `WorldStage.tsx`.
- [x] Playable `world` (*Market World*) game: Bird's Eye → smooth zoom/drop to Street View (A* street graph + building/river collision with bridge crossing) → enter buildings lazily → interactive drawer openness slider & live BDDL/instance inspector.
- [x] Hermetic Python & web unit/integration tests (100% web coverage gate), Storybook stories, visual regression baselines, and `scripts/check`.

### Phase W2a — Shared `TownDocument`, `ComplexityTier`, live Etch GLBs & shared sky (complete)
- [x] Refactored `src/strata_game/world.py` onto `strata_python.model3d.town` (`TownDocument`, `TownGrid`, `TownNetwork`, `TownPlot`, `PlacedBuilding`, `PlacedFixture`, `TownPlace`, `TownEnvironment`, `AssetRef`) and `strata_python.model3d.params` (`ComplexityTier`, `parse_complexity`, `SeededRNG`), exposing `?complexity=` and `?seed=` on `GET /api/world/town` (tiers 1–5 gate streetscape prop density deterministically).
- [x] Upgraded Market World exteriors and interiors to full approved Etch GLBs (`buildings` pack, `deciduous tree`/`evergreen tree`/`bush` from Etch PR #118, `bench` `detailed`, plus `clock_tower` animated hands), with plain-shape `instead` fallbacks, fitted scales, and explicit `supports_lod` hints (textured Etch models return HTTP 400 on non-full `?detail=`).
- [x] Added shared `web/src/engine/lod.ts` (`chooseDetailLevel`, `createLodController`) and forwarded `detail=` on `/api/etch/v1/instances/{model_id}/model.glb` + `etchInstanceUrl`: renders `detail=full` up close (`medium` on a weak device, `lowSpec`) and always in interiors, swaps to Etch's coarser LODs (`medium` → `low` → `tiny` → `speck`) at distance with hysteresis, and falls back gracefully toward `full` on HTTP 422/400 before showing any plain stand-in.
- [x] Extracted shared `web/src/engine/scenery.ts` (`lamp`, `board`, `skyDome`, `panel`) from `room.ts`, replaced the duplicated sine-wave `daylightAt` with `web/src/town/`'s UK astronomical sky rig (`createSkyRig` + `dayAt` + `SKY_PRESETS`) and shared `findPath` A*, and added `Season` and `Town detail` controls in `WorldExplorerView`.

### Phase W2b — Live Etch + Taxonomy town & unified floorplans (complete)
- [x] Expanded Market Town symmetrically to `112 × 80 m` across 3 districts (`market_square`, `east_quarter`, `riverside_park`) using live Etch models (`market stall`, `theatre`, `terrace house`, `station`, `boathouse`, `bandstand`, `hedgerow`) with per-part `part_colours`/`part_materials` overrides and optional non-blocking Taxonomy concept summaries (`/api/taxonomy/v1/find`).
- [x] Added unified interior/exterior floorplan core (`strata_python.model3d.floorplan.FloorplanDocument` + `rectangular_floorplan`) driving all 6 enterable interiors (`house_42`, `house_43`, `bakery`, `potion_shop`, `cottage_1`, `theatre`) with wall piers/sills/lintels, opening glazing panes, door threshold strips, and doorways.
- [x] Added sparse district chunking (`TownDocument.chunks`/`slice_chunks`), chunk API endpoints (`GET /api/world/town?chunks=`, `GET /api/world/chunks/{cx}/{cz}`), district selector, chunk visibility toggling in Street View, and `createFloatingOrigin(48)` recentering.

### Phase W3 — `strata-python[usd]`, asset normalizer & Milestone 1 interoperability test (complete)
- [x] Added optional `strata-python[usd]` helpers (`strata-python` `v1.11.0`, PR #464, `strata_python.model3d.usd`): `GLB ↔ USD` adapters, `Usd.TraverseInstanceProxies()`, `sdf → 5-box` hollow drawer conversion, stage slicer, and offline `validate_scene` check (no absolute paths).
- [x] Implemented Pass 1 (generic material stripping / shared `MaterialLook`) and Pass 2 (bespoke texture downsampling/compression) in `strata_python.model3d.normalize` (`strata-python` `v1.11.0`), exposed live over HTTP and CLI in `strata-etch#141` (`?normalize=true`, `?max_texture=64..2048`), smoke-tested live (`townhouse` `texture=512&max_texture=256` capped all 9 baked JPEG/PNG images to `256×256` with `Cache-Control: public, max-age=300`), and wired into `strata-game`'s proxy and `WorldExplorerView`.
- [x] Shipped placement-request contracts and optional *Scene Synthesizer* adapter in `strata_python.model3d.placement` (`strata-python` `v1.11.0`) returning placements, asset refs, unresolved constraints, and shortfalls.
- [x] Passed Milestone 1 interoperability tests in `strata-python` `v1.11.0` (`test_model3d_usd.py`, `test_model3d_normalize.py`, `test_model3d_placement.py`):

| Test | Pass condition |
|---|---|
| Query without rendering | A database query finds the kitchen and reports whether drawer contents are known. |
| Independent USD reader | Stock OpenUSD opens the stage without Etch plugins and resolves all relative asset refs. |
| Semantic binding | Every interactive placement has a unique instance ID and resolvable concept; copies stay distinct. |
| Swap generator | In-house generator and Scene Synthesizer adapter satisfy the same placement request or report shortfalls. |
| Swap cabinet | Replacement preserves contents and normalised openness if feasible; undersized drawer reports a capacity error. |
| Persist a move | Moving one fork to house 43 via a delta/new revision leaves house 42 with five forks and zero duplicate IDs. |
| Runtime conversion | Units, axes, IDs, joint direction, closed/open limits and collision match after GLB conversion. |
| Task evaluation | Same BDDL `(inside ?fork ?drawer)` goal fails before placement and succeeds afterwards with either compatible cabinet. |

### Phase W4 — Attach individual games to Market World places (complete)
- [x] Linked Clock Tower to *Turn the Day* (`game_slug: turn-the-day`) and shared `createLodController` across *Turn the Day*'s plain props (`duck`, `oak`, `owl`, `ferry`).
- [x] Migrated *Turn the Day* (`web/src/town/layout.ts`, `TurnTheDayView.tsx`) from its static `TURN_THE_DAY_TOWN` constant onto a read-only Market World slice served at `GET /api/world/slices/turn-the-day` (backed by `strata_python.model3d.town.TownDocument`), keeping a synced snapshot (`web/src/town/turn-the-day-slice.json`) for offline fallback and the static Pages edition.
- [x] Linked all 7 arcade games to Market World buildings via `game_slug` (resolved from `GAMES` in `web/src/games/registry.ts`): `clock_tower → turn-the-day`, `bakery → cube-cakes`, `potion_shop → potion-shop`, `post_office → post-island`, `theatre → silly-theatre`, `freight_depot → freight-shift`, `bandstand → treasure-maze`, with `boathouse` reserved for *The Ferry*.
- [x] Kept every game playable standalone via read-only slices without loading the full city.

### Phase W5: the published world as OpenUSD (builder done, not yet drawn from)
- [x] `src/strata_game/world_usd.py` and `game world-usd FOLDER` (the `usd` extra) write Market Town revision 2: 290 things in 7 files, 47 rigid bodies and 2 joints, with every prim read back and checked against where it was published. OpenUSD's own validators find nothing wrong.
- [x] A thing's prim sits beside its holder, not in it, and says what holds it by relationship. A fork keeps its path when it moves, and no rigid body is inside another, which UsdPhysics does not allow.
- [x] Each building's inside is a payload; its `view` variant takes the outside away. A hollow holder is made of boards, so what is in it has room.
- [x] Etch's models: `--models` writes each under `models/` and references it as what is seen; the boxes stay as what is bumped into. The report lists models Etch lacks and models that are not the size published.
- [x] Buildings made to the published width, depth and wall height (Etch's `/api/v1/buildings/`). The clock tower, bandstand and market stall have fixed shapes and are still scaled. Houses side by side are asked for with `joined=true`, to keep between their side walls once Etch can make them so.
- [ ] Pictures on those models: only their average colour is written, until strata-python's `glb_to_usd` writes pictures.
- [ ] Draw Market World from this form, or from a slice of it, and compare the picture with today's.
