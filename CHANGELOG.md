# Changelog

Newest first, grouped by day. One entry per change, in the same commit or PR as the change.

## 2026-12-31 (Two more of the plan's decisions)

**Asked:** the owner answered decisions 4 and 12.

- `docs/implementation-plan.md`: the shelf rule (4) and StrataVille as a new world with Market Town as its first district (12) are both yes. Phase 3 and item 6.1 no longer wait on them. Decisions 7 and 10 stay open.

## 2026-12-31 (The plan's first decisions)

**Asked:** the owner answered the plan's main questions.

- `docs/implementation-plan.md`: decisions 1, 2, 3, 5, 6, 8, 9 and 13 are yes and 11 is no, each recorded in a new Answer column. Phases 0, 1 and 4 no longer wait on them. StrataVille needs no proof first, so item 4.9 is the first walk and not a test of whether to go on, and the district layout (6.1) can start beside phase 4.

## 2026-12-31 (A plan of work)

**Asked:** put the way forward for the games into a clear phased plan ready for work.

- `docs/implementation-plan.md` is now the plan of work: seven phases with numbered items, each with its repository, a test that says it is done and what it needs first, then the decisions it waits on and the risks. It replaces the template's milestone list.
- `docs/progress.md`, the template's log, is gone. This changelog is the log.
- `AGENTS.md` says so. `NOTICE` now states where the template's material came from itself, since the log that said so is gone.

## 2026-12-31 (Live lens blur in Potion Shop)

**Asked:** put the live blur on Potion Shop too, keeping the jug's thick glass.

- **new** `web/src/engine/glass.ts`: the glass as a last step of the lens. Inside the jug's outline, what is further off than its back pane is magnified in the middle and squeezed at the sides, as before. The marks, the liquid and anything in front are told apart by distance and left alone. It bends moving things too, which the photograph could not.
- `web/src/engine/lens.ts`: draws through the glass in place of copying, while a room has a pane up.
- `web/src/engine/room.ts`: with a lens, `pane` works out each frame where the glass falls on the picture.
- `web/src/games/potion-shop/shop.ts`: `lens: true`. No room takes the photographed backdrop now; `backdrop.ts` and `blur.ts` are left for a later change to remove.
- Tests: **new** `web/tests/unit/glass.test.ts`, and additions to `lens.test.ts` and `room-lens.test.ts`.

## 2026-12-31 (The game rooms in Market World)

**Asked:** have Market World use the warehouse, bakery and potion shop from their games.

- The warehouse is now `web/src/warehouse/`, drawn by Freight Shift and by the town.
- The Freight Depot can be walked into: Market Town revision 3 gives it a Loading Bay. It has the brick walls, windows, yard, crates and old machines of the game.
- The potion shop has its game's walls, lanterns and Bramble, and the bakery its game's walls and Batch.

## 2026-12-31 (live blur in the Treasure Maze)

**The live lens in the Treasure Maze.** The owner asked for the blur in the other games.

- `web/src/games/treasure-maze/TreasureMazeView.tsx`: sharp where the camera looks when it is near or behind the hero, so hedges in the foreground go soft; all sharp from high over the maze, where the whole of it is the puzzle.
- `web/src/games/treasure-maze/camera.ts`: `focusFor` goes by where the camera is, so the blur comes and goes once the view has glided mostly there.
- Post Island was tried and left alone: its island is all about one distance from the camera, so the blur barely showed.

## 2026-12-31 (old machinery in the warehouse)

**Machines along the far wall, crates by the door.** Asked: old machines and cranes along the right-hand wall, the crates on the left.

- `web/src/games/freight-shift/depot.ts`, `assets.ts`: a boiler, jib crane, lathe, pillar drill and cogs (strata-etch's `freight` pack, `works-*`), with plain shapes until they are approved; the crates stand on the door's side. `web/publish.json` asks for them.
- `warehouse.ts`: the yard outside is setts, a kerb, a road with worn dashes and grass, in place of flat colours.

## 2026-12-31 (Freight Shift in a brick warehouse)

**The depot is a warehouse by day.** Asked: indoors with a great door to the yard that the van drives out of, big windows with sun, shadows and dust; then rustic brick, a stained concrete floor, and the loading grid as worn painted lines.

- **new** `web/src/games/freight-shift/warehouse.ts`: walls, windows, doorway and yard, shafts of light and dust, and the loading bay as a concrete dock with its squares painted on. It replaces the dusk yard and its lamps.
- **new** `web/src/games/freight-shift/textures/`: CC0 brick and concrete from strata-etch's scans, the floor stained and painted here (`CREDITS.md`).
- `depot.ts`: daylight from the windows' side, a lower camera. The `apron-tile` models are no longer drawn (`assets.ts`, `web/publish.json`).
- `web/src/engine/block-scene.ts`: a skin, and each of its pictures, is held once however many surfaces wear it.
- `web/tests/integration/freight-shift-room.test.ts`: the warehouse with and without its pictures.

## 2026-12-30 (live blur in the painted rooms)

**The live lens in Cube Cakes, Freight Shift and Turn the Day.** The owner tried it on Silly Theatre and asked for it in the other games.

- `web/src/engine/lens.ts`: its passes now go before the engine's last step and copy the result back into the picture, so a painted finish and its glow are done to the blurred picture. `focus(null)` takes them out of the frame.
- `web/src/engine/room.ts`: a `lens` option, sharp as far off as the view looks. Cube Cakes (`shop.ts`), Freight Shift (`depot.ts`) and Turn the Day (`TurnTheDayView.tsx`) ask for it.
- Potion Shop keeps the photographed backdrop, which its thick glass jug bends; Post Island and Treasure Maze are still to do.
- `web/tests/unit/lens.test.ts`: the new passes.

## 2026-12-30 (a live lens blur on Silly Theatre)

**Depth of field that is worked out every frame, tried on Silly Theatre.** The owner found the still-photo blur too limiting and asked for a proper lens effect.

- **New** `web/src/engine/lens.ts` (`openLens`): adds a distance pass and Babylon Lite's depth of field beneath the engine. It covers the whole picture, so it cannot yet be used with a `PostProcessStack` finish.
- `web/src/engine/EngineStage.tsx`: a `postProcessing` prop, and `onOpen` also gets the app. `web/src/engine/index.ts` exports the lens.
- `web/src/games/silly-theatre/TheatreStage3D.tsx`: sharp at the curtain, then where the actors stand.
- **New** `web/vite-lite-skinning.ts`, used by `web/vite.config.ts`: fixes a fault already there, where Babylon Lite composed a skinned model without bone shading when the first models loaded had no bones. That was a graphics error on about half of loads, and a blank picture once the depth pass drew the same model.
- **New** `web/tests/unit/lens.test.ts`, `web/tests/unit/lite-skinning.test.ts`.
- Not measured: what the blur costs on a real graphics card (screenshots are from a software renderer).

## 2026-12-30 (depth of field for any scene)

**The blur behind what is near is now its own piece.** Asked: move it into shared code first, so games on the plain block
scene can have it too. Rooms look and behave as before.

- **new** `web/src/engine/backdrop.ts`: `createBackdrop(app, scene)` with `tick`, `changed`, `clear` and `pane`, taken out of
  `room.ts`, which now uses it. `engine/index.ts` exports it.
- `web/tests/integration/room.test.ts`: it works over a block scene. `docs/overview.md`: where it is.

## 2026-12-30 (Bulk Etch asset loading)

**Coalesces concurrent read-only Etch asset requests into batched binary `POST /api/etch/v1/bundle` calls.** Cold scene
loads previously blasted dozens of individual model/sound GETs at once, risking Etch DB pool exhaustion.

- `pyproject.toml`, `uv.lock`, `web/package.json`, `web/package-lock.json`: bumped `strata-python[db]>=1.15.1,<2` and
  `strata-react@^3.25.1` (allowing `%23` hex colour query params in bundles and honoring `Cache-Control` / `no-store`
  on misses).
- `src/strata_game/etch_proxy.py`, `src/strata_game/server/app.py`: added `validate_bundle_paths` (including a strict
  `/api/v1/canopy.png` query allowlist), `post_upstream_bundle` (validating all upstream 200 bundles, mapping alias
  expansion overflow to 502, normalizing legacy `.png` picture suffixes and default `look`/`format`/`background` with
  path remapping only when rewritten), and `POST /api/etch/v1/bundle`.
- `web/src/api.ts`, `web/src/engine/etch-fetch.ts` (**new**), `web/tests/utils/setup.ts`: exported shared `etchFetch`
  (`createBulkEtchFetch` when not static, kept out of `api.ts` so test setup never imports `@ignifx/core` eagerly) and
  `resetEtchFetch()` (called in `afterEach`).
- `web/src/engine/{RoomStage,EngineStage,WorldStage,PhysicsStage3D}.tsx`, `web/src/engine/sounds.ts`: wired bulk Etch
  loading across all stages and sound preloading.
- `web/src/mocks/handlers.ts`, `web/tests/integration/PotionShop.test.tsx`, `web/tests/unit/etch-fetch.test.ts`,
  `web/tests/unit/post-island.test.ts`, `tests/unit/test_bundle_proxy.py`: added bundle MSW mock, unit tests (including
  hex-colour query params, canopy allowlist, unchanged corrupt bundle, alias overflow, and real `_read_bounded`
  transport errors), deterministic `!lowSpec()` fallback coverage, and updated loading-bar interception; regenerated
  `web/openapi.json` and `web/src/api.generated.ts`.

## 2026-12-30 (Turn the Day Bandstand and Station stages)

**Rolled out the `PlaceStage` kit to Bandstand (Percy & Kip) and Station (Cinder).** Both places now act out all six
clock modes plus idle states with their signature `variant=shopper` animals, props, live train motion, and sound cues.

- **new** `web/src/town/bandstand.ts`: Percy (`penguin:shopper`) conducting Barnaby (`bear:shopper` + `drum`) and Velvet
  (`cat:shopper` + `trumpet`) on the raised deck for Duck and Hedgehog, with Kip (`frog:shopper`) kicking a spinning
  `soccer ball` through the brass band on `clash`.
- **new** `web/src/town/station.ts`: Cinder (`dragon:shopper`), two-sided `ALL ABOARD`/`WAITING` hanging sign, platform
  `bench:town`, Rusty (`fox:shopper` + `suitcase`), Captain Edd (`otter:shopper` + `luggage`), and the live puffing
  `steam train` gliding along the track (`idle` restores it home).
- `web/src/town/{scene,index}.ts`, `web/src/games/turn-the-day/{assets,story,words,TurnTheDayView}.*`: add open-sided
  bandstand fallback geometry, unlock-gated registration (`bandstand` level 7, `station` level 5), `penguinCheer`,
  `frogGiggle`, `dragonCheer`, `dragonYawn`, sign-independent `wrong_half` handling, and swap Free Day bell 5 to
  `The train goes` at `840`.
- `web/tests/unit/turn-the-day.test.ts`, `web/tests/integration/TurnTheDay.test.tsx`, `web/publish.json`: cover all
  modes, rewind puff clearing, unlock gating, and Free Day playback, and regenerate `publish.json`.

## 2026-12-30 (Turn the Day Clock Tower Square and Market Stall stages)

**Rolled out the `PlaceStage` kit to Clock Tower Square (Wick) and Market Stall (Gideon).** Both places now act out all
six clock modes plus idle states with their signature `variant=shopper` animals, props, and sound cues.

- `src/strata_game/world.py`, `web/src/town/turn-the-day-slice.json`: frame Clock Tower Square
  (`(0, 5.2, 20.5)` looking at `(0, 2.2, 2.5)`) and Market Stall (`(-5.2, 3.0, 6.6)` looking at `(-5.2, 1.4, -2.0)`) so Wick,
  Gideon, the crates, and the street lamps read cleanly above the playback bar.
- `web/src/town/stage.ts`: add optional `openText`/`closedText` to `HangingSignOptions` and export `TownLamp`.
- **new** `web/src/town/square.ts`: Wick (`rabbit:shopper`) with a lit carrying `lantern`, Vesper (`owl:shopper`), and
  Clover (`cow:shopper`); sequential dusk ignition, golden sparks, daytime/night idle, wrong-half midday glare, and
  strobing clash lamps.
- **new** `web/src/town/market.ts`: Gideon (`goat:shopper`), two-sided `OPEN`/`CLOSED` sign, stall lamp, four Etch
  produce crates (`carrot`, `tomato`, `cheese`, `potato`), and three returning shoppers (`cow`, `bear`, `duck`) carrying
  baskets and produce on `carry.two`.
- `web/src/town/{scene,index}.ts`, `web/src/games/turn-the-day/{assets,story,words,TurnTheDayView}.*`: wire `square` and
  `market_stall` into `placeStages`, `STAGED_PLACES`, `townUrls`, `soundUrls` (`rabbitCheer`, `rabbitYawn`, `goatCheer`,
  `goatYawn`), and Free Day.
- `web/tests/unit/turn-the-day.test.ts`, `web/tests/integration/TurnTheDay.test.tsx`, `web/publish.json`: cover all
  modes and Free Day playback, and regenerate `publish.json`.

## 2026-12-30 (Freight Shift at dusk)

**The Freight Shift depot is now a yard at dusk under electric light, drawn sharp.** Asked: the painted look was too
stylised and fuzzy; make it a moody warehouse, at dusk with electric lighting if outside.

- **new** `engine/dusk.post.wgsl`: a finish that keeps every dot, sharpens a little, cools the shade and warms what is lit.
- `quality.ts`, `RoomStage.tsx`: a `dusk` room draws up to two dots a pixel.
- `depot.ts`: blue sky light, a low orange sun, lamps on the wall and on two posts, painted yard lines, stacked crates and a
  yard that reaches the edges of the picture.

## 2026-12-30 (Freight Shift starts much more gently)

**Freight Shift now has eight chapters that get harder a step at a time.** Asked: the first chapter always has spare room
and at most two things; the second is fuller with about three; the third is two things with one to turn; the fourth has
more things and still only one to turn; the fifth has several.

- `freight_shift.py`: `turns_needed` counts the fewest things that must be turned, and each recipe says how many it allows,
  so surprise jobs keep to their chapter. New chapters `fuller`, `busy` and `spins`; `both_in` and `turn` are new.
- `levels.json`, `chapters.json`: levels by hand to match. Corners, funny shapes and stops follow as before.
- `lesson.ts`: Pip still shows turning in a first van with room to spare.
- `ladders.py`: freight-shift ladder version 4.

## 2026-12-30 (Freight Shift reacts)

**Subtler, graded depth of field, and a thicker glass jug.** Asked: the blur far more subtle and realistic; picked "blur grows with distance" from samples; thicker walls and slightly more distorting glass for the jug.

- `web/src/engine/blur.ts`: **new** `graded` (blur by depth band) and `bent` (thick glass); `blurred` looks its curves up, which makes it far quicker.
- `web/src/engine/room.ts`: three photos of one moment at 480x270 in place of one at 384x216, each lens starting further back; **new** `pane`.
- `web/src/games/potion-shop/shop.ts`: the jug has thick walls with a bright edge and a rim, and bends what is behind it.
- `web/tests/`: updated and new tests for the above. `docs/overview.md`: how the blur works.

**One big green Dispatch; bad drops bounce, roll or crash; the van drives off or Marlow complains.** Asked: only the one button, an animation for success or failure, funny physics by weight for what is dropped on another thing or the cab, and Marlow always in view to react and help.

- `FreightShiftView.tsx`: Turn, To the apron and Undo are gone (double press, a press on the apron, and `r`, `a` for keys). A clash or the cab throws the thing off; Dispatch with something left brings Marlow over to complain.
- `depot.ts`: `fling`, `drive`, `stride`; Marlow stands further off, where nothing is put down.
- `weights.ts`: how a thing takes a fall. `words.ts`: what Marlow says. `lesson.ts`: Pip teaches the double press.

## 2026-12-30 (Freight Shift is handled by pointing)

**A thing is picked up by pressing anywhere on it, follows the pointer and is put down with a press.** Asked: a lot easier to click, carried higher with where it would land lit, a drop animation, anywhere on the apron, double click to turn.

- **new** `web/src/games/freight-shift/handling.ts`: what is under the pointer, where a held piece would land, and where it finds room on the apron.
- `FreightShiftView.tsx`: the picture takes the pointer; the buttons over cargo and floor stay for keys and screen readers.
- `depot.ts`: held higher, follows the pointer, falls all the way when let go of, and waits where it was put down.
- `engine/room.ts`: `sight`, the line into the room from a point of the picture.

## 2026-12-30 (No more black picture after a window changes size)

**strata-react 3.24.8: the game canvas is sized by the engine alone.** Reported: black screens, with "Invalid CommandBuffer" in the console. A resize while a frame was held back left buffers of two sizes.

- `web/package.json`, `web/package-lock.json`.

## 2026-12-30 (Houses in a row)

**The OpenUSD files ask Etch for neighbouring houses whose roofs do not run into each other.** Etch cannot make them yet, so
they still look as they did; its half is a change of its own. Each house has eaves about 40 cm past its side
walls, and numbers 42 and 43 stand wall to wall.

- `src/strata_game/world_things.py`: `World.in_a_row`, a building with another within its eaves' reach of its left or right.
- `src/strata_game/world_models.py`, `world_usd.py`: such a building is asked for with `joined=true`, which Etch makes with
  nothing past its side walls. An Etch that does not know the word yet makes it as before.
- `tests/unit/test_world_models.py`, `docs/world-plan.md`.

## 2026-12-30 (Buildings at their published size)

**The town's buildings are as wide, deep and high in the OpenUSD files as the world says.** A trial with the real models found
House 42 5.3 m wide around rooms made for 6.4 m, because a finished model was scaled whole.

- `src/strata_game/world_models.py`: `measured_address`, Etch's `/api/v1/buildings/{name}/model.glb` with the published width,
  depth and wall height. A shape Etch has fixed (clock tower, bandstand, market stall) is a 400, and comes as before.
- `src/strata_game/world_usd.py`: a building made to size is not scaled, nor listed as the wrong size for its eaves and steps.
- `tests/unit/test_world_models.py`, `docs/world-plan.md`: to match.

## 2026-12-30 (Etch's models in the OpenUSD world)

**`game world-usd FOLDER --models` puts strata-etch's models in the files.** Asked: go from Market World's data to its
OpenUSD form, with Etch supplying what is seen.

- **new** `src/strata_game/world_models.py`: each model is fetched once in each colour and material the town uses, written
  under `models/` and referenced. A picture on a model becomes its average colour, as strata-python's `glb_to_usd` writes no
  pictures. Etch being away stops the command; a model it does not have leaves the thing its boxes, and is listed.
- `src/strata_game/world_usd.py`: the model is the thing's `render` shape and its boxes the `proxy`, still what is bumped
  into. A model is fitted as the web app fits it, and one that is not within 15% (or 5 cm) of the size published is listed. A
  building is published to the top of its walls, so a roof above them is no difference.
  A cabinet with a drawer keeps its boards, as in the web app.
- `src/strata_game/cli.py`: `--models`. **new** `tests/unit/test_world_models.py`. `AGENTS.md`, `docs/world-plan.md`.
- Tried against the real Etch: 98 things drawn as 67 models in 25 seconds, none missing, 10 MB. Three models have pictures.
  Trees, loaves and some buildings are not the size published: House 42's model is 5.3 m wide and the house 6.4 m.

## 2026-12-30 (Market World as OpenUSD)

**The published town can be written as OpenUSD, and is checked when it is.** Asked: start on the OpenUSD form of Market
World once its JSON-LD was agreed.

- **new** `src/strata_game/world_usd.py`: one prim per thing in its building's frame, what holds it as a relationship, each
  building's inside a payload, drawers and doors as UsdPhysics joints, items as rigid bodies, hollow holders made of boards.
  The files are read back: a thing missing or out of place, a relationship to nothing, one rigid body in another or an item
  that sticks out of what holds it is reported, and so is a holder the document names but does not have.
- `src/strata_game/cli.py`: `game world-usd FOLDER [--document FILE]`; it exits 1 on a problem.
- `src/strata_game/market_world.py`: `wall_boxes`, a building's walls with their holes left out.
- `pyproject.toml`, `uv.lock`: the optional `usd` extra (usd-core), which the server does not need and the tests do.
- **new** `tests/unit/test_world_usd.py`. `AGENTS.md`, `docs/world-plan.md` follow.
- Not done: nothing is drawn from it yet, and Etch's models are named on their prims, not referenced.

## 2026-12-30 (Market World is read from strata-taxonomy)

**The town is no longer written down here.** The owner decided on 2026-12-29 that a made-up world's layout and exact sizes
are data in strata-taxonomy, and that this app builds what it draws from them. The server now plays the newest revision
published there; the 1,650 lines that held the town, its rooms and what is in them are gone.

- **new** `src/strata_game/world_things.py`: a published world's things, what holds each, and where each is in any frame.
- **new** `src/strata_game/world_source.py`: which revision is played: strata-taxonomy's newest, looked for once a minute;
  else the one last read, kept in the settings home; else the copy that ships with the app. A revision this version cannot
  build is refused, and the one before is played on.
- **new** `src/strata_game/market_world.py`: the town and its insides, built from the things.
- **new** `src/strata_game/worlds/market-town.json`: revision 2 as published, never edited here.
- `src/strata_game/world.py`: keeps the payload models and Turn the Day's slice only. `WorldDistrictSlice.seed` and
  `WorldBuildingMeta.kind` are gone: nothing drew from either, and a published town is the same for everybody.
- `src/strata_game/server/app.py`: `/api/world/town` and `/api/world/chunks/*` take no `seed`.
- What a player can see: the Potion Shop's room is 7.0 m wide, as its building is (it was 7.4 m), and a visitor steps in
  0.1 m nearer the door there and in the cottage. Everything else is where it was. A fixture's id now comes from its thing
  (`potion_counter` is `counter_potion_1`).
- The full games still draw their own rooms from `bakery.json` and `potion_shop.json`, so those two shops are described in
  two places until the games read the town too.
- **new** `tests/unit/test_market_world.py`, `tests/unit/test_world_source.py`; `tests/unit/test_world.py` keeps Turn the
  Day's. `tests/utils/market_world_document.py` and its test, which wrote the town for the first import, are gone.
- `pyproject.toml`, `uv.lock`: strata-python 1.11.3, for the client's `game_worlds`.
- `web/openapi.json`, `web/src/api.generated.ts`, `web/src/mocks/{handlers.ts,worldFixtures.json}`,
  `web/tests/integration/WorldExplorer.test.tsx`: follow. `README.md`, `AGENTS.md`, `docs/{overview,world-plan}.md` say
  where the town is kept.
- After review: whoever asks when a look is due waits for it and nobody else does; an answer that makes no sense, an older
  revision, or a copy that cannot be saved never stops the town being served. `fixture_hints` is by the fixture's id, so two
  things of a type can differ. A `WorldFixture` has its own `yaw_deg` and the browser turns it with what it holds
  (`scene-builder.ts`); nothing indoors is turned yet, so nothing moved. `tests/conftest.py` gives every test the shipped town.
- Eight Market World baselines change by the label "v1" becoming "v2" (4 to 7 pixels each).

## 2026-12-30 (Turn the Day reusable PlaceStage kit and polished Bakery & Potion Shop stages)

**Added the reusable `PlaceStage` kit and brought Turn the Day's Corner Bakery and Bramble's Potion Shop stages up to the
same polish bar.** Both places now act out all six clock modes plus idle states with hanging two-sided `OPEN`/`CLOSED` signs,
shutters, warm pre-dawn lighting, swaying lanterns, sparkles, and upgraded `variant=shopper` cast members.

- `src/strata_game/world.py`, `web/src/town/turn-the-day-slice.json`: add `"The potion shop opens"` to
  `places.potion_shop.jobs` and regenerate the slice.
- **new** `web/src/town/stage.ts`: shared `StageMode`, `PlaceStage`, `createHangingSign`, `createShutter` (with optional
  partial-open `amount`), `createShopper`, `clamp01`, and `lerp`.
- `web/src/town/{bakery,potion-shop,scene,index}.ts`: convert Bakery (`baker.md`) and Potion Shop (`bramble.md`) to
  `PlaceStage`, raise the Bakery `OPEN`/`CLOSED` sign clear of the awning and lower its pre-dawn shutter to `0.42`, switch
  the town walker to `etchModelUrl('fox', 'shopper')`, generalize `TownBeat.stage` over a `placeStages` map, and hide
  camera-blocking street lamps in `clearFor`.
- `web/src/games/turn-the-day/{story,words,assets,TurnTheDayView}.*`: support generic `STAGED_PLACES`, add friendly
  `too_early` Batch cues and Potion Shop headlines/sounds, include `"The potion shop opens"` in Free Day, and fix keyboard
  digit `6` handling (`/^[1-5]$/` → `/^[1-6]$/`).
- `web/tests/unit/turn-the-day.test.ts`, `web/tests/integration/TurnTheDay.test.tsx`, `web/publish.json`: cover all
  `PlaceStage` modes and Free Day bell `6`, and regenerate `publish.json`.

## 2026-12-30 (Polished shared Corner Bakery and Bramble's Potion Shop)

**Upgraded shared animal rigs, props, and sound cues across Corner Bakery and Bramble's Potion Shop.** Every game sharing
the two rooms (Cube Cakes, standalone Potion Shop, Turn the Day, and Market World) picks up the upgraded `variant=shopper`
36-move cast, richer Bakery furnishings, and counter props.

- `src/strata_game/bakery.json`, `web/src/bakery/index.ts`: add Etch `cube cakes:bread-shelf` to `bakery_shelf`, stock all
  three tiers (`0.60`, `1.14`, `1.62`) including `shortcake` and `walnut cake`, add `flour sack`, `cooling rack`, and counter
  `bell`, switch Batch to `etchModelUrl('badger', 'shopper')`, and add warm wainscoting/baseboard trim and a framed back
  window (returning `{ windowPane }` for Turn the Day's pre-dawn glow).
- `src/strata_game/potion_shop.json`, `web/src/potion-shop/index.ts`: add `jar` and `ladle` counter props (`kind: "prop"`),
  switch `customerUrl(who)` to `etchModelUrl(who, 'shopper')`, and return hanging `lanterns` from `furnish()`.
- `src/strata_game/world.py`, `web/src/mocks/worldFixtures.json`, `tests/unit/test_world.py`: only forward `colour` hints for
  recolourable Potion Shop wares (`kind in {"bottle", "book"}`) so Bakery Etch models return HTTP 200 instead of HTTP 400 in
  Market World; regenerate `worldFixtures.json` using the agreed `world` glossary names.
- `web/src/games/cube-cakes/{assets.ts,CubeCakesView.tsx}`: switch `GOAT`/`HEDGEHOG`/`PENGUIN` to `variant=shopper`, wire
  Batch's `knead`/`count_rows`/`nudge`/`cheer` moves and `bakery:bell`/`badger:giggle` sounds.
- `web/src/games/potion-shop/{assets.ts,shop.ts,PotionShopView.tsx}`: skip `kind === 'prop'` in `stock()` so standalone
  interactive jars/ladle are not duplicated, wire Bramble's `wave`/`stir` moves and `potion shop:stir`/`toad:giggle` cues.
- `web/publish.json`, `web/tests/integration/TurnTheDay.test.tsx`: regenerate `publish.json` and update Turn the Day's
  shopper URL spies for `variant=shopper`.

## 2026-12-29 (The agreed world words in the code)

**Market World and Turn the Day use the `world` glossary's names.** Asked: "use the new names". Only names change: the world served is the same thing for thing, checked by renaming the old web fixtures and comparing.

- `src/strata_game/world.py`, `tests/unit/test_world.py`: plot (was lot), network link (edge), ground patch (terrain patch), fixture (prop outdoors, furniture indoors) and doorway (portal), following strata-python 1.11.2. The two ends of the stone bridge are now `junction` and not `crossing`, which means a place to walk over a road. The seed name `rng.fork("props")` stays, or every tree would move.
- `web/openapi.json`, `web/src/api.generated.ts`, `web/src/mocks/worldFixtures.json`, `web/src/town/turn-the-day-slice.json`: written again from the server.
- `web/src/api.ts`, `web/src/town/{layout,index,scene}.ts`, `web/src/engine/world-stage.ts`, `web/src/games/world-explorer/`, `web/src/mocks/handlers.ts` and their tests: the same names. The drawer slider is read out as "How far the ... drawer is open".
- `pyproject.toml`, `uv.lock`: strata-python with the new names. `docs/world-plan.md`, `docs/overview.md`: the names they list.
- **new** `tests/utils/market_world_document.py`, `tests/unit/test_market_world_document.py`: writes Market World's town as the JSON-LD document strata-taxonomy keeps. It goes when strata-game reads the town from there.
- Left alone: `street_prop`, which is Etch's own name for a generator, and instance IDs, which never change. Turn the Day's ducks, owl, ferry and train are still in the list of fixtures; the glossary calls them beings and vehicles, and they are for that slice's own data to say.

## 2026-12-29 (The home shelf looks like the public one)

**The games page at home has the public site's picture cards, which grow and play the game under a mouse.** Asked: "share more of the public site with local one so can have similar landing page with nice images and mouseover animations for each game?"

- **new** `web/src/screens/Shelf.tsx` (the card and grid, moved out of `web/src/static/ShelfCard.tsx`); `web/src/static/routes.tsx` and `web/src/screens/ShelfScreen.tsx` both draw with it.
- `ShelfScreen.tsx` takes the public shelf's order, words and drafts from `static/shelf.ts`, then Physics Playground 3D and Market World under "Only at home". Players and family bests stay below.
- `src/strata_game/server/app.py`: **new** `/api/cards/{slug}.mp4` beside the `.jpg`; `web/src/api.ts`, `web/src/mocks/handlers.ts`, `web/openapi.json`, `web/src/api.generated.ts`, `tests/unit/test_server.py`.

## 2026-12-29 (Words for a game world)

**The world's words are agreed, and the plan says where a world is kept.** Asked: "get the world terms right first", with the layout and dimensions in strata-taxonomy and OpenUSD built here.

- `AGENTS.md`: use the `world` glossary's words, with the lookup script pinned to a reviewed revision. `docs/world-plan.md`: who keeps a world's data. No code changes.

## 2026-12-29 (Market World: Etch texture budget and normalization wiring)

**Forwards Etch's on-demand `?normalize=` and `?max_texture=` parameters through `strata-game` and wires texture budgets into Market World.**

- `src/strata_game/server/app.py`, `web/openapi.json`, `web/src/api.generated.ts`: add optional `normalize: bool = False` and `max_texture: int | None` (`64..2048`) to `/api/etch/v1/models/{name}/model.glb` and `/api/etch/v1/instances/{model_id}/model.glb`, forwarding them only when requested so Etch's untransformed fast path stays intact.
- `web/src/api.ts`: add optional `EtchGlbOptions` (`normalize`, `maxTexture`) to `etchModelUrl` and `etchInstanceUrl` (leaving static-edition instance URLs unchanged).
- `web/src/games/world-explorer/scene-builder.ts`, `web/src/games/world-explorer/WorldExplorerView.tsx`: add `etchGlbBudget(complexity, level, isLowSpec, scope)` and apply it to exterior buildings/props and interior furniture/items by town detail tier, LOD level, and `lowSpec()`, without changing UI controls or visual baselines.
- `tests/unit/test_server.py`, `web/tests/unit/world-explorer.test.ts`: cover proxy forwarding, `422` bounds, omitted-param fast path, every `etchGlbBudget` branch, URL builders, and tier 1/3/4 exterior and interior requests.

## 2026-12-29 (Market World W4: Turn the Day read-only slice)

**Moves *Turn the Day* off its hardcoded town constant onto a read-only Market World slice.**

- `src/strata_game/world.py`, `src/strata_game/server/app.py`: add `WorldTurnTheDaySlice` (canonical RH Y-up `TownDocument`, 12 buildings, 15 places incl. Bramble's Potion Shop, 4 lamps + 9 scene props) and `GET /api/world/slices/turn-the-day`.
- `tests/utils/turn_the_day_slice.py`, `web/src/town/turn-the-day-slice.json`: synced single-line snapshot for offline fallback and the static Pages edition, verified in `tests/unit/test_world.py`.
- `web/src/town/layout.ts`, `web/src/town/index.ts`, `web/src/games/turn-the-day/TurnTheDayView.tsx`: replace the static `TURN_THE_DAY_TOWN` literal with `sliceToTownDocument` (normalising `-0`), `loadTurnTheDayTown` (4 s abort deadline), and a latched `townDoc` in `TurnTheDayView` with snapshot fallback on error and input gated while loading.
- `web/openapi.json`, `web/src/api.generated.ts`, `web/src/api.ts`, `web/src/mocks/handlers.ts`, `docs/world-plan.md`, tests: regenerated schema/types, added MSW handler and unit/integration/static tests, and marked Phase W4 complete.

## 2026-12-29 (Picture settings on the public games)

**The static games have a Picture settings page, linked under the shelf.** Asked: "add to public games site - ie perhaps it gets a reduced settings screen?"

- **new** `web/src/screens/PictureSettings.tsx` (moved out of `SettingsScreen.tsx`); `web/src/static/routes.tsx`, `web/tests/integration/Static.test.tsx`.

## 2026-12-29 (Going back plays every level from there)

**After going back to an earlier chapter or level, play runs through everything that follows, played before or not.** Asked: "if you back to a previous chapter or level then it should play all from there, not skip any already played". Opening the game still goes on from the first level not done in the chapter it opens at.

- **new** `web/src/runs/after.ts`: the one rule for which puzzle comes next, used by `Round.tsx` and `chapters/useBookPlay.ts`, so every game with chapters has it; `runs/index.ts` exports it. Someone catching up on what was left (on opening the game, or after the last level) is still shown only what is not done.
- `chapters/{useBook.ts,useBookPlay.ts,Book.tsx}`: only the page the game opens on resumes at the first level not done.
- **new** `web/tests/integration/Round.test.tsx`; `{PotionShop,PostIsland}.test.tsx`, `docs/overview.md`: follow.

## 2026-12-29 (Choose how much a game draws)

**Settings has a Picture tab: the tallest picture to draw, and the most pictures a second.** Asked: "add a max resolution setting in all games - ie render at that? Could also allow max fps". Kept per browser.

- **new** `web/src/engine/picture-choice.ts`; `engine/quality.ts`, `engine/pace.ts`, `engine/physics-3d.ts`, `screens/SettingsScreen.tsx`.
- **new** `web/tests/unit/picture-choice.test.ts`.

## 2026-12-29 (A black picture is reported)

**WebGPU faults now reach the site's client log, with a rough window size (the collector strips digits).** Asked: a black screen in Post Island with nothing in the log. The cause is not known.

- **new** `web/src/engine/gpu-report.ts`, `web/src/main.tsx`: a device refused, its first three uncaptured errors, and a device lost other than on purpose.
- **new** `web/tests/unit/gpu-report.test.ts`.

## 2026-12-29 (One Potion Shop and two-sided bakery sign)

**Bramble's Potion Shop shares one layout and model set across Potion Shop, Market World, and Turn the Day, and the Bakery's `OPEN`/`CLOSED` sign reads properly from both sides.**

- **new** `src/strata_game/potion_shop.json`, **new** `web/src/potion-shop/index.ts`: canonical RH Y-up shop plan (room, counter, shelf tiers, lanterns, Bramble, and all 27 bottles/books/cactuses with colours, materials, and scales) plus shared `shell`, `furnish`, `bramble`, `placed`, `yawOf`, and `potionShopUrls` helpers mirroring `bakery.json` / `web/src/bakery/`.
- `web/src/games/potion-shop/{assets.ts,shop.ts}`: read `stock()`, room shell, counter, hanging lanterns, and Bramble from the shared module.
- `src/strata_game/world.py`, `web/src/games/world-explorer/scene-builder.ts`, `web/openapi.json`, `web/src/api.generated.ts`, `web/src/mocks/worldFixtures.json`: drive `potion_shop` interior from `potion_shop.json` (shared `_shop_furniture`/`_shop_items` helpers), add `colour`/`material` to `WorldAssetHint` and `tiers` to `WorldFurniture`, forward recolour/material hints to `etchModelUrl`, render shelf planks and unparented floor items cleanly.
- `web/src/town/{bakery.ts,potion-shop.ts,layout.ts,scene.ts,index.ts}`, `web/src/games/turn-the-day/{TurnTheDayView.tsx,words.ts}`, `web/src/static/games.ts`, `web/publish.json`: give the Bakery a two-sided wooden signboard (fixes mirrored `NEPO`/`DESOLC` from the overview camera), place Bramble's Potion Shop on east High Street with a `Potion Shop` camera preset, glowing lanterns, sparkles, visiting shopper, and two-sided signboard.

## 2026-12-29 (Freight Shift varies its colours)

**The cargo and the vans come in different colours and woods from job to job.** Asked: the player shouldn't choose, but the game uses it to add variety.

- **new** `web/src/games/freight-shift/finishes.ts`: up to two other finishes for each thing and two other van liveries, picked from the job and piece so a job always looks the same. What is called by its colour (the red sofa, the corner seats) keeps it.
- `assets.ts`, `depot.ts`: draw them with Etch's `colour.<part>`, which keeps the grain of woods.
- `web/publish.json`: the new looks, for the public site.

## 2026-12-29: browser faults are logged

- Takes strata-react 3.24.6 and starts its client log in the web app's `main.tsx`, so errors and slow or failed requests reach the site's collector.

## 2026-12-29 (One copy of what the games repeated)

**The games' between-level pages, server-fault notices and keyboard listening are each written once.** Asked: abstract out common code from all, to prevent duplication.

- **new** `web/src/chapters/BookPages.tsx`: the map of chapters or the next splash screen, for Cube Cakes, Potion Shop, Freight Shift and Turn the Day.
- **new** `web/src/chapters/PlayNotices.tsx`: the levels did not come, surprises did not arrive, a result was not saved. Turn the Day's two buttons are now the usual size.
- **new** `web/src/screens/keys.ts`: `useKeys` for the six games that each added the same listener, `doKey` and `forButton`.

## 2026-12-29 (Turn the Day: luminous look and automatic AM/PM)

**A dedicated lighting-focused look and smooth clock wrapping.** Asked: give Turn the Day its own more artistic look suited to sunlight and sunsets (picked `luminous`), and switch AM/PM automatically when incrementing or dragging clock hands past 12.

- `web/src/engine/luminous.post.wgsl`, `web/src/engine/room.ts`, `web/src/engine/index.ts`: **new** `luminous` finish (smooth edge-aware brushwork, sun halo and 28-step radial light rays driven by `room.finishLight`, filmic rolloff, cool indigo shadows, subtle canvas weave, bloom kernel 88).
- `web/src/town/scene.ts`, `web/src/town/sky.ts`: wire `finishLightOf` into sky/camera updates and sharpen the midday horizon gradient (`#b8dcf6`).
- `web/src/games/turn-the-day/TurnTheDayView.tsx`: enable `finish: 'luminous'`.
- `web/src/games/turn-the-day/ClockDial.tsx`, `web/src/games/turn-the-day/rules.ts`: wrap `stepTime` and `jumpHour` over the full 24-hour day, track continuous pointer drag angles across all step sizes (including `30m` and `60m`) so crossing 12 flips AM/PM automatically without jumping backwards, and pick the shortest path across 12 on numeral/dial clicks.

## 2026-12-28 (hedge foliage texture)

**The solid body under the hedge is now leaves and lumps.** Asked: you can see the underlying solid hedge; make a
texture from our own leaf models that blends into them, and make the solid shape uneven.

- The public site has the texture too: the maze's `asks` names both canopy pictures, and `publish.py` publishes them
  with their leaves' licences.
- `web/src/games/treasure-maze/hedge.ts`, `hedge-shape.ts`: the body takes Etch's foliage texture and normal map once
  they arrive (plain dark green until then, or without them); it is lumpy, bulges in and out, and the sprigs follow it.
- `web/src/engine/`: `MeshData.uvs`, `surface(...).dress(mesh, skin)`, **new** `picture.ts`.
- `web/src/api.ts`, `src/strata_game/server/app.py`: `/api/etch/v1/canopy.png`, proxied to Etch (needs an Etch with
  `generators/canopy.py`).
- `web/openapi.json`, `web/src/api.generated.ts`, tests; `docs/screenshots/hedge-texture*.png`.
- Not in the static edition, which does not publish the maze's Etch hedge models either.

## 2026-12-29 (Freight Shift: Pip guides the first van)

**A first-time player is shown how to load a van, doing each step themselves.** Asked: the tutorial first.

- **new** `web/src/games/freight-shift/lesson.ts`: Pip's lines and steps for a job of two things.
- `FreightShiftView.tsx`, `voice.ts`: the lesson runs until Dispatch or Skip, and only what Pip asks for works.
- `web/tests/integration/FreightShift.test.tsx`, `README.md`, `docs/overview.md`: to match.

## 2026-12-29 (Market World W2b & W4: districts, unified floorplans, chunking, and game links)

**Market Town grows to three districts (`112 × 80 m`) with unified floorplans, sparse chunking, per-part Etch overrides, and all seven arcade games linked.**

- `pyproject.toml`, `uv.lock`: bump `strata-python[db]>=1.10.0,<2` for `model3d.floorplan` and `TownDocument` chunking.
- `src/strata_game/world.py`, `src/strata_game/server/app.py`: expand Market Town symmetrically across `market_square`, `east_quarter`, and `riverside_park` (16 buildings incl. `market_stall`, enterable `theatre`, `house_44`/`house_45`, `freight_depot`, `boathouse`, `bandstand`, plus `hedgerow` props) with per-part `part_colours`/`part_materials`; migrate all 6 enterable interiors onto `rectangular_floorplan` (emitting `is_lintel`/`is_sill`, `openings`, `portals`); link all 7 arcade games via `game_slug`; add `?chunks=` and `GET /api/world/chunks/{cx}/{cz}`.
- `web/src/engine/frames.ts`, `web/src/engine/index.ts`: add `createFloatingOrigin(thresholdM = 48)`.
- `web/src/engine/lod.ts`: handle synchronous `onLoad` callbacks during model creation without throwing on uninitialized state.
- `web/src/api.ts`: add optional `partMaterials` on `etchModelUrl` and export `WorldDistrictSummary`.
- `web/src/town/scene.ts`: share `createLodController` in *Turn the Day* for plain props (`duck`, `oak`, `owl`, `ferry`), keep buildings and non-LOD props unqualified, and update `townUrls` + `web/publish.json` to match.
- `web/src/games/world-explorer/{navigation.ts,scene-builder.ts,WorldExplorerView.tsx}`: widen Bird's Eye bounds (`84 m`), add district focus/filtering, chunk group visibility + pick-target filtering + floating-origin recentering, glazing panes & door threshold strips from `openings`, non-blocking `/api/taxonomy/v1/find` concept notes, `format.integer` chunk readout, and dynamic `Play ${game.title}` links from `GAMES`.
- `web/openapi.json`, `web/src/api.generated.ts`, `web/src/mocks/{worldFixtures.json,handlers.ts}`: regenerated for the new endpoints and districts, with seed validation and recomputed district summaries in chunk mocks.
- `docs/overview.md`: update Market Town dimensions, districts, and game-link summary.
- `docs/world-plan.md`, `README.md`, tests: update W2b & W4 progress and add unit/integration coverage.

## 2026-12-29 (Cube Cakes: customers walk in)

**Somebody is ordering.** Asked: customers walking in, the customer at the head of the mouse queue.

- `web/src/games/cube-cakes/`: the hedgehog, or the penguin when there is a box, walks in at the head of the mice; their mouth goes as the order is said; after a cake that is right they all go home with a cube each.

## 2026-12-29 (the public site has what home has)

**The public site gets the maze's real models, Cube Cakes, Turn the Day and Freight Shift.** Asked: the public site should be identical
to ours.

- `web/src/static/games.ts`, `shelf.ts`: both games published; the maze lists Hazel, the treats, the hedge parts (both
  detail levels), the butterflies and the robin, which it was showing plain shapes for.
- `bakery/`, `town/`, `games/treasure-maze/`, `games/cube-cakes/`: each says what it asks Etch for (`…Urls`).
- Freight Shift: published, with its cargo's weights. Its models that Etch has not approved yet are listed as `wants`:
  `publish.py` leaves out what Etch has none of, and publishes each once it is approved.
- `publish.py`: the bundle's one world holds every game's concepts; `web/src/games/world.ts` reads it on the static site.
- **new** `web/tests/unit/published.test.ts`: fails when a published game draws a model the bundle lacks, or when a new
  game is neither published nor named as played at home only (Physics Playground and Market World, which need a server).
- `web/publish.json` written again; `docs/publishing.md`.
- `export` needs `cube-cakes`, `turn-the-day` and `freight-shift` card pictures beside the others.

## 2026-12-29 (Freight Shift: cargo and its base apart)

**The depot asks Etch for each thing and the base under it separately.** Asked: the models usable in other games.

- `web/src/games/freight-shift/assets.ts`, `depot.ts`: `prop` for the thing, `fitted base` by footprint for what is under
  it; `web/tests/unit/freight-shift.test.ts` to match.

## 2026-12-29 (Freight Shift: a corner piano)

**The grand piano is a corner of three squares.** Asked: the L looked a bit weird.

- `src/strata_game/freight_shift.py`: the piano's footprint. `web/src/games/freight-shift/levels.json` and the mock runs
  written again from it.

## 2026-12-29 (Cube Cakes: chapters 5 and 6)

**Turn it round, and In this box.** Asked: "then do 1". The spec's chapters 5 and 6 (learning-research `games/cube-cakes/`).

- `src/strata_game/cube_cakes.py`: two new kinds of order, `box` (the cake must fit a box) and `side` (the box settles the width); `box_wide` and `box_deep`; a right number of the wrong shape is `wont fit`. Four new levels, added after the old ones.
- `web/src/games/cube-cakes/`: the box's walls on the counter; tapping the tin (or T) turns it round; a cake that will not go in bumps and nobody is served; the penguin comes with the box; ten orders made by hand.

## 2026-12-29 (Cube Cakes: a better cake)

**The cake is real cake.** Asked: "Improve the cake first".

- `web/src/games/cube-cakes/shop.ts`: each cube is the game's own model (sponge with crumbs, icing that runs over the edge) in its row's colours, with that row's shape piped on top (dot, star, heart, ring, diamond, swirl); a cube swells and settles as it comes out. The plain blocks stand in without Etch.
- `web/src/games/cube-cakes/assets.ts`: `cakePiece`.

## 2026-12-29 (Freight Shift: shapes and damage)

**Cargo in the shapes things really are, which can be dropped and broken.** Asked: a grand piano that is an L, more things
that are naturally an L or a corner, moves for cargo that is dropped, squashed or damaged, and weights and sizes from
Taxonomy. The rules are the same.

- `src/strata_game/freight_shift.py`: the piano is an L (it filled a square of two by two). **New** cargo: chaise sofa (the
  other L), corner desk, cake counter (a long corner), curly seat (an S), aeroplane (a T) and canoe (four in a row). **New**
  chapter "Funny shapes" before the stops, of two levels.
- `src/strata_game/ladders.py`: the ladder's version is 2, as its levels mean something else.
- `tests/utils/freight_shift_levels.py`, `web/src/games/freight-shift/levels.json`: five jobs for the new chapter, and the
  piano's jobs and two others made again. `chapters.json`, `web/src/mocks/freight-shift-runs.json` to match.
- `web/src/games/freight-shift/depot.ts`: a piece let go of falls and lands (`dropped`), and one that is run into shakes
  (`bumped`) or breaks (`broken`) and is then mended. The moves are clips in Etch's models; the plain shapes have none and
  play as before. A piece can be picked up by any part of the box round it, a square's button covers the square, and a stop's
  tag hangs over the piece and not over a corner's gap.
- **new** `web/src/games/freight-shift/weights.ts`: which of Taxonomy's things each piece is, so the heavier of two breaks the
  lighter. With no answer from Taxonomy a bump only shakes.
- `web/src/games/freight-shift/FreightShiftView.tsx`, `words.ts`: the above, and what the new cargo is called.
- `web/tests/unit/freight-shift.test.ts`, `web/tests/integration/FreightShift.test.tsx`, `freight-shift-room.test.ts`: tests.
- `README.md`: how many vans and chapters there are.

## 2026-12-29 (Cube Cakes: no more "short table")

**The level and surprise names that spoke of a table no longer do.** The mice's table went with the queue.

- `web/src/games/cube-cakes/levels.json`, `chapters.json`, `tests/utils/cube_cakes_levels.py`: "Eight in two rows" and "a second row". `src/strata_game/cube_cakes.py`, `web/src/mocks/cube-cakes-runs.json`: the surprise "Two bigger rows".

## 2026-12-29 (Cube Cakes: the mice queue)

**No table for the mice: they queue on the floor, and a cube of cake goes to hover over each.** Asked: the mice collide with the table; get rid of it, have them queue, and have cake portions hover above each, shrinking. This replaces the boxes of eight.

- `web/src/games/cube-cakes/shop.ts`: one queue, each family's grown one ahead of its little ones (doubling back on a phone); portions shrink to their mouse's size; no bench and no boxes.
- `web/src/games/cube-cakes/assets.ts`, `CubeCakesView.tsx`, `web/tests/integration/cube-cakes-room.test.ts`, `README.md`: follow.

## 2026-12-28 (Freight Shift: the depot)

**A new game: pack a removal van and get it all out again.** Asked: start implementing the Freight Shift spec
(learning-research `games/freight-shift`), with new models and existing materials. This is the first slice, the depot;
the guided tutorial, the docks and the airfield are not built. The models are strata-etch's `freight` pack and Marlow, and
are plain shapes here until they are approved in Etch.

- **new** `src/strata_game/freight_shift.py`: the rules (squares, turning, the way out to the doors), a solver and the
  generator for four chapters; `src/strata_game/ladders.py` adds it; `web/openapi.json` and `web/src/api.generated.ts`.
- **new** `web/src/games/freight-shift/`: the game. `web/src/games/registry.ts` lists it.
- `web/src/engine/spots.ts`: the unseen buttons also sit right for a camera that looks from +Z, where +x is on the left.
- **new** `tests/unit/test_freight_shift.py`, `tests/utils/freight_shift_levels.py` and `freight_shift_runs.py`,
  `web/src/mocks/freight-shift-runs.json` (`handlers.ts` serves it), `web/tests/unit/freight-shift.test.ts`,
  `web/tests/integration/FreightShift.test.tsx` and `freight-shift-room.test.ts`.
- `README.md`, `AGENTS.md`: the game.
- After review: `depot.ts` keeps each van and piece it has made and shows them again, so a room does not grow with every
  job; a change of screen shape moves only the camera; a chapter's splash starts its van empty (`FreightShiftView.tsx`).
  The room test waits for the shapes rather than sleeping, and the game test checks that nothing moves during dispatch.

## 2026-12-28 (Cube Cakes: the rest of the first-play notes)

**Full soft shelves behind, no half-seen customers, Batch still unless he is speaking, and a tap on Games says to hold.** Asked, after playing: shelves fuller and faded; other customers half on screen; the badger moves as if talking with no words; the Games link does nothing. The other notes are in the entry below.

- `web/src/games/cube-cakes/shop.ts`: two shelves of bread, soft past the baker; the hedgehog is gone and the goat shows only for cake over; a move is gone through once; on a phone the counter sits lower in the picture, so that the mice are no longer in front of Batch and he is not cut off.
- `web/src/games/cube-cakes/CubeCakesView.tsx`: Batch's mouth goes only while his words are heard (**new** `Talking`).
- `web/src/bakery/index.ts`: `without`, to leave a fixture out. `assets.ts`: the `bread-shelf` model.
- `web/src/screens/HoldButton.tsx`: a tap says to hold. Every game has this. `web/tests/integration/HoldButton.test.tsx` (**new**).

## 2026-12-28 (Cube Cakes: first play)

**The rows lever works, the levers and handle move, the mice come in families and the cake is boxed.** Asked: "The lever
doesn't move. The row up button doesn't work ... Could we have families of mice? ... Cake gets boxed up (8 per box) and
shrinks as handed over? Counter needs lowering and badger standing back a bit."

- The unseen button on Batch lay over the "one more row" knob and was on top of it, so pressing it asked for help. It now
  comes first, under the levers', and Batch stands further back.
- The handle and levers play their models' moves.
- Mice come as a grown one with up to seven little ones. Each family's cake goes into a box of eight, which shrinks on its
  way to them. The plates have gone.
- The counter stands lower in this game (`Placing.sunk`).

## 2026-12-28 (Post Island: reading a route, slowly)

**Post Island's "Bump!" answer shows Tuppence fallen on their back.** Asked: "Bump is rarely into a wall. I think better as a diagram of tuppence fell over - on back".

- **new** `web/src/games/post-island/Fallen.tsx`: the drawing, in the colours of the robot on the island.
- `web/src/games/post-island/Answers.tsx`: it replaces the brick wall on the "Bump!" button.

**Post Island brings in its reading puzzles one kind at a time, in 22 chapters instead of 14, and has a new one: a card too many.** Asked: "the controls for the new options … should be mostly a big icon with small text", "more careful introduction", "remove one card to make the route work", "later chapters and slower", "which colour house" early and again later on far more complex routes, and "we generally need more chapters".

- `post_island.py`: a new question, `extra` (a plan with one card too many, where only one plan can be had by taking one out). `CHAPTERS` has eight new chapters for reading, between the building ones; `others` raised where a door question had fewer than four doors. Ladder version 12 (`ladders.py`).
- `levels.json`, `chapters.json`: the reading levels moved into the new chapters and more added from the map maker. Progress is kept by level id, so ticks stay.
- `Answers.tsx`: each answer is a big picture with its name small under it. `PostIslandView.tsx`, `lesson.ts` (`intro`): Pip brings in each question the first time, and a card can be taken out of the plan.
- `words.ts`: fixed a line that could say "That is the blue door. The parcel is for the blue door." of a plan that leaves a door out.
- `publish.json` gains the new lines Pip and the chapters say. Tests, `post-island-runs.json` and visual baselines updated. The baselines were written with the machine's Chromium 159, not the pinned one.

## 2026-12-28 (A game that goes wrong says so and can be started again; a clean console in tests)

Asked for: more robust error handling so games do not break, a repeated failure logged once, and integration tests that fail on any warning or error, with the causes fixed rather than hidden.

- **new** `web/src/engine/trouble.ts`: a failure in something that runs on every picture is logged and reported once; also passes on what the engine catches in a game's scripts.
- **new** `web/src/screens/GameGuard.tsx`, `web/src/screens/PlayScreen.tsx`, `web/src/static/routes.tsx`: a game that cannot be drawn says so with "Start again" and "Back to games"; one that throws while running offers to start again or carry on.
- `web/src/engine/block-scene.ts`, `physics-3d.ts`, `room.ts`: each game's step is caught, a pose that cannot be struck no longer stops the scene, and the camera still moves when a step throws.
- `web/tests/utils/setup.ts`: a `console.warn`, `console.error` or jsdom "Not implemented" fails the integration test that caused it. jsdom has no sound or canvas, so stand-ins are put in for them.
- `web/tests/utils/server.ts`: the tests serve the shader files the app fetches, which were unanswered requests.
- `web/src/mocks/handlers.ts`: a go reported for a run that has gone answers 404 instead of throwing.
- `web/tests/integration/TurnTheDay.test.tsx`: the second copy of the app no longer mounts a second toast region.
- **new** `web/tests/integration/game-guard.test.tsx`, and tests in `web/tests/unit/`.

## 2026-12-28 (Animations: copies of one model share what plays them)

**A second copy of an animated model no longer throws.** Asked: "potion error", with a log: `AnimationGroup "idle" is already attached to another AnimationManager`, from the potions spilt over the floor.

- `web/src/engine/block-scene.ts`: one animation manager for each loaded model, not for each copy. A model's clips are shared by its copies and only one manager may hold them, so a copy posed after the first was mopped up (or beside it) threw. Affects every game built on the block scene.
- `web/tests/unit/engine.test.ts`: a second copy posed after the first has gone.

## 2026-12-28 (Treasure Maze: a living hedge)

**The hedge is a living hedge, not blocks.** Asked: "Shouldn't be able to see the blocks - it should vary in height, width, colour shades, loads of complexity, movement including creatures, seamless blend to lower detail (coarse) in distance".

- **new** `web/src/games/treasure-maze/hedge-shape.ts`: one body through every hedge cell, its height and edge wandering, with sprigs over the top and the sides.
- **new** `web/src/games/treasure-maze/hedge.ts`: Etch's eight hedge parts and robin; leaves stir in the wind, robins hop, butterflies fly. Sprigs more than 6 m from the camera are drawn as a few broad leaves in the same colours. Without Etch it grows its own leaves.
- `web/src/engine/`: `BlockScene.surface` (a mesh of the game's own) and `scatter` (one mesh many times, coarser far off); **new** `mesh-data.ts` reads a `.glb` into arrays.
- `web/src/games/treasure-maze/{scene.ts,TreasureMazeView.tsx}` plant it and move it on each frame; `web/tests/unit/{hedge,engine,treasure-maze}.test.ts`.

## 2026-12-28 (Voice check: surprise levels)

**The publish no longer fails now and then on The Treasure Maze.** The voice check pressed a surprise level and went back
to the map before the level had come, which then replaced the map. It now waits for the level.

## 2026-12-28 (Market World: the one layout)

**Market World has the look the other games have, so every game now has the one layout.** Asked: "Yes all our games should" and "make consistent with this, reuse code".

- `WorldExplorerView.tsx` uses `screens/GamePage.tsx`, and `Loading` and `Notice` for getting ready and for what went wrong. The town takes the window. The season, detail, time and places are in one panel, beside the picture or below it on an upright screen, which Places puts away.
- Walking, stepping in and going through a door are buttons over the picture, so they are there with the panel put away.
- `GamePage` leaves out its Sound button in a game that makes no sound, as this one does not.

## 2026-12-28 (Market World W2a: shared `TownDocument`, `ComplexityTier`, live Etch GLBs, and UK sky)

**Market World now uses `strata-python`'s shared 6-layer `TownDocument` and `ComplexityTier`/`SeededRNG`, renders approved Etch GLBs with plain-shape stand-ins, and shares *Turn the Day*'s UK astronomical sky and A* pathfinder.** Asked: "yes w2a", "look to use common code added to strata-python for generators and complexity etc".

- `src/strata_game/world.py`: refactored onto `strata_python.model3d.town` (`TownDocument`, `TownGrid`, `TownNetwork`, `TownLot`, `PlacedBuilding`, `PlacedProp`, `TownPlace`, `TownEnvironment`, `AssetRef`) and `strata_python.model3d.params` (`ComplexityTier`, `COMPLEXITY_NAMES`, `parse_complexity`, `SeededRNG`); added `WorldAssetHint`, `WorldBuildingMeta`, `build_district_slice(complexity=, seed=)`, verified full approved Etch `AssetRef`s for all 9 buildings, 7 prop types (upgrading trees/bushes to Etch PR #118's detailed `deciduous tree`/`evergreen tree`/`bush` variants and benches to `bench` `detailed`, `supports_lod=True` for plain models and `False` for textured models), and tier-gated streetscape props (`6/14/21/27/31` across tiers `1..5`).
- `src/strata_game/server/app.py`: added `?complexity=` and `?seed=` query parameters on `GET /api/world/town` (`parse_complexity` raises `ValueError` → HTTP 400), and forwarded `detail=` on `GET /api/etch/v1/instances/{model_id}/model.glb`.
- `web/src/engine/`: **new** `scenery.ts` (`createScenery`: shared `lamp`, `board`, `skyDome`, `panel` extracted from `room.ts`) and **new** `lod.ts` (`chooseDetailLevel`, `createLodController`: shared distance-based `full → medium → low → tiny → speck` LOD switcher with hysteresis and graceful fallback toward `full`); updated `room.ts` to delegate to `createScenery`; updated `world-stage.ts` (removed duplicated sine-wave `daylightAt`, exposed `lamp`, `board`, `skyDome`, `cameraEye`) and `index.ts` (re-exported `lowSpec`, `createScenery`, and `lod.ts` exports).
- `web/src/town/`: `sky.ts` accepts `Pick<Room, 'skyDome' | 'board'>` and adds `setVisible(boolean)`; `layout.ts` accepts structural network types in `findPath` so both games share one A* implementation.
- `web/src/games/world-explorer/`: `navigation.ts` drops duplicated `findNetworkPath`, imports `findPath` from `../../town`, adds `findWorldPath`, and reads `slice.town` + `slice.buildings_meta`; `scene-builder.ts` uses `createLodController` so exteriors render `detail=full` up close and Etch's coarser LODs afar (with `bush` stand-ins, animated `clock_tower` hands, real point lamps, countryside ground skirt, and shared `createSkyRig`/`dayAt` sky) while interiors always request `detail=full`; `WorldExplorerView.tsx` adds `Season` and `Town detail` selects, drives `stepFrame()` on frame and camera snaps, keeps the WebGPU stage mounted across detail tier changes, and shows Etch asset + sunrise/sunset/Moon phase info.
- `web/openapi.json`, `web/src/api.generated.ts`, `web/src/api.ts` (added optional `detail` on `etchInstanceUrl`), `web/src/mocks/{worldFixtures.json,handlers.ts}`: regenerated schemas and fixtures for all 5 complexity tiers.
- `tests/unit/test_world.py`, `tests/unit/test_server.py`, `web/tests/unit/logic.test.ts`, `web/tests/unit/world-explorer.test.ts`, `web/tests/integration/WorldExplorer.test.tsx`: updated for `TownDocument`, upgraded props, `detail=` proxy/URL forwarding, `chooseDetailLevel`/`createLodController` hysteresis + fallback + caching, GLB load/fallback paths, `Season` and `Town detail` controls, and MSW 400 validation.
- `docs/world-plan.md`, `docs/overview.md`: marked Phase W2a complete and documented the shared engine/world plumbing.
- The bakery's models come from the shared `bakery.json`, so Market World stands the same counter, oven and bread as Turn the Day and Cube Cakes; `WorldAssetHint` gains `yaw_deg` for which way a model faces.
- `web/src/engine/block-scene.ts`: a part turned before its model has its parts is turned as soon as it has. The clock tower's hands stood at 10:00 until the time was moved.

## 2026-12-28 (Public site: title boards and moving pictures)

**Potion Shop and The Silly Theatre have hanging title boards and move on hover.** Asked: "update potion shop header image to have similar title to others hanging down and make animated clip for it too".

- `scripts/render_card.py --board` renders the post office sign alone, hung on chains, on a transparent background. The
  two cards are frames filmed in the game with the board laid over them.

## 2026-12-28 (Cube Cakes, and one bakery for every game)

**A new game, Cube Cakes (chapters 1 to 4), and one Corner Bakery in place of the two that did not match.** Asked: "start building cube cakes - look to reuse common code and assets and contribute them as well. Take best and newest features from our other games" and "we want to replace our other bakeries with this new one". The spec is in learning-research `games/cube-cakes/`.

- **New** `src/strata_game/cube_cakes.py` (orders, judging, four chapters, surprise recipes) on the ladder in `ladders.py`; **new** `web/src/games/cube-cakes/` with its scene, words, help and Pip's lesson; levels and mock runs written by **new** `tests/utils/cube_cakes_levels.py` and `cube_cakes_runs.py`; tests in **new** `tests/unit/test_cube_cakes.py`, `web/tests/unit/cube-cakes.test.ts`, (and `TurnTheDay.test.tsx` asks `room.add`’s calls directly, since the bigger bakery made the matcher’s miss messages use up its wait) `web/tests/integration/CubeCakes.test.tsx` and `cube-cakes-room.test.ts`; shelf and new game screenshot baselines; a story in `web/stories/play.stories.tsx`; `registry.ts`, `mocks/handlers.ts`, `openapi.json`.
- **New** `src/strata_game/bakery.json` and `web/src/bakery/`: the bakery's size, colours, furniture and bread, used by `world.py` (Market World) and `web/src/town/` (Turn the Day). In Turn the Day, Batch the badger is the baker where the cow was.
- The room engine takes a `finish`: **new** `web/src/engine/icing.post.wgsl`, the sugar-paste look, beside the painted one.
- Moved out of Potion Shop so that both games use them: **new** `engine/fitted.ts`, `engine/spots.ts`, `speech/Spoken.tsx`, so `PotionShopView.tsx`, `potion-shop/shop.ts`, its unit test, `engine/index.ts` and `speech/index.ts` changed with them. `api.generated.ts` follows `openapi.json`, and `ladders.py` and `README.md` list the new game.
- The game has the one layout (`screens/GamePage.tsx`).
- Not yet: the new 3D models and the sounds are not approved in Etch, so plain shapes stand in; the chapters after the fourth.

## 2026-12-28 (Every game: one layout)

**All the games have the one look Post Island has: the picture fills the window and the controls float over it.** Asked, of The Silly Theatre having two layouts: "Yes all our games should".

- **New** `web/src/screens/GamePage.tsx`: the page of a game, with Games, Chapters, Sound and Full screen in the top corner, and room for a game's own controls. Post Island, Potion Shop, The Treasure Maze, Turn the Day, The Silly Theatre and Physics Playground 3D use it. Market World follows, since it is being changed elsewhere.
- **New** `web/src/screens/Notice.tsx`: what went wrong, below the controls. It was Potion Shop's, and Turn the Day uses it too.
- The Silly Theatre: its page look is gone, and so is "Hover or tap any word to hear it", which only that had. Its word tiles are bigger on a large screen.
- The Treasure Maze: the words are along the top and the arrows down the side, or along the bottom of an upright screen, so nothing covers a turning. The chapter's hint is said on its splash screen and is not shown over each maze.
- Turn the Day: the town is behind everything, with the bells down one side and the clock and lever down the other. An upright screen has both below the town.
- Physics Playground 3D: its settings are in one panel beside the picture, or under it.
- `useImmersive` and the `wide` and `floating` options of `Book`, `ChapterMap`, `ChapterSplash`, `Round` and `RunRound` are gone, as there is nothing to choose. In Flashtap's page Sound is in the same corner as everywhere.

## 2026-12-28 (Post Island: one layout, with big cards)

**Post Island always has the look it had in full screen, and the cards of the plan are as big as there is room for.** Asked: "lets just have the one view / layout - ie the full screen look. keep the full screen button as a toggle for actual full screen. keep mobile layouts. make the cards list a lot bigger where possible - ie shrink it as number increases".

- The page look is gone from `PostIslandView.tsx`, `Answers.tsx` and `ChapterShow.tsx`. The arrangements for a phone, upright and sideways, stay.
- **New** `useFullScreen` in `web/src/screens/immersive.ts`: the button only takes and gives back the real full screen, follows the Escape key, and is not there on an iPhone, which has no such thing. A touch device held sideways still asks for it at the first tap. The Silly Theatre keeps its two layouts (`useImmersive`).
- `slotWidth`: a card in the plan is up to 9rem wide or 16% of the height, and smaller as there are more, never under 3rem. What is on it grows with it. The cards to pick from are bigger too on a tablet or a computer.
- How many are done is now read out in full where only "2/9" is shown (`runs/Round.tsx`).

## 2026-12-28 (Potion Shop: pies for fractions)

**The order sign draws each fraction as a coloured pie beside its words.** Asked: "can the requests for fractions also display coloured pie-charts segments ... next to the request".

- `web/src/engine/upkeep.ts`: thrown-away paint is never set up again, even when the window changes size before the next picture (the engine threw `missing uniform binding 0` in its rebuild). Test in `web/tests/integration/upkeep.test.ts`. Not shown to be the cause of the reported black screen.
- `words.ts`: **new** `slices`, the slices a request comes to. `shop.ts`: draws them on the sign, in the thing's colour. Drawn there rather than with strata-react's pie, because the sign is painted inside the 3D room.
- `web/tests/unit/potion-shop.test.ts`: the slices.
- `shop.ts`: the lines on the unnumbered jugs are twice as thick and longer, since they were faint ("yes please bolder lines").

## 2026-12-28 (Post Island: fill in the missing card)

**Every chapter has a level where one card of a plan is missing, and the player presses the one that makes it work.** Asked: "have a fill in the blank as well in a route - press the move to make it work".

- A question of its own (`asks: "gap"`): `given` is the plan that works, `gap` the square left empty and `choices` the cards to choose from, two to four, of which only one delivers. She sets off with whatever card is pressed, so a wrong one shows why, and another can be tried.
- `src/strata_game/post_island.py`: 14 new recipes, 112 levels in all. The gap is where the chapter's own cards are (how many times, a big step or a small one, a turn, a jump). The ladder is version 11, so surprise levels start again from level 1; ticks in chapters stay.
- `web/src/games/post-island/`: 14 new levels, the answers in `Answers.tsx`, and **new** `Face.tsx` (a card's picture, moved out of the view so the answers can have it too).

## 2026-12-28 (Public site: The Silly Theatre, under draft games)

**The Silly Theatre plays without a server.** Asked: "then Draft games - potion shop, maze, silly stage".

- `game export` also keeps what the taxonomy says of the cast (`api/theatre-world.json`), the models' details, the word
  tiles' pictures and the stitched parts of lines. Pictures drawn for these games carry no third-party licence and are
  credited as our own work; a borrowed one with none still stops the export.
- The public copy has no fresh requests from the server, and its Games button takes one tap.
- The voice check now covers the theatre, with thousands of free-stage sentences. It found lines with no recording
  ("A bear is not a hat!", "You cannot eat a dragon!"), now listed; punctuation on its own is no longer read out.

## 2026-12-28 (Voice: every line is checked)

**A line with no clip fails the tests, and stops publishing.** Asked: "an automated check as to all possible speech in every game and then that all sound clips are made before it will publish".

- `speech/unlisted.ts` notes anything said that the game does not list; every component test fails on it, and `npm run test:voice` visits each chapter and level. `scripts/deploy-static` runs that first.
- **fixed** what it found: the clock's hour and minute buttons, and "Try again" in Silly Theatre.

## 2026-12-28 (Games site: Potion Shop)

**The Potion Shop is on the games site, under "Draft games".** Asked: "Draft games - potion shop, maze, silly stage".

- A game can list `asks` in `web/publish.json`: models and sounds it asks the server for by name. `game export` saves each answer, and the static edition reads it from the bundle (`served` in `web/src/api.ts`).
- There, "Games" takes one tap and there are no surprise orders.
- A card with no moving picture stays still.

## 2026-12-28 (Post Island: read the route)

**Every chapter has at least two levels where the plan is there to be read, with four new questions.** Asked: "add more levels to post island that involve the "what does the route do" premise ... Could ask if route will be successful or not, or what door". Only six of the fourteen chapters had one, and always "Which door will she stop at?".

- New questions, as `asks` on a level: will she get there (`works`), what will happen (`end`), which card goes wrong (`card`, pressed in the plan itself), and which door gets no parcel (`miss`).
- `web/src/games/post-island/`: **new** `reading.ts` (the answers) and `Answers.tsx` (the buttons, which fit down the side of a small phone held sideways); 23 new levels in `levels.json`; the lines in `words.ts`.
- `src/strata_game/post_island.py`: 23 new recipes, 98 levels in all. `asks` takes the place of `predict`. A plan with a mistake is picked by how it ends, so that no ending is rare. The ladder is version 10, so surprise levels start again from level 1; ticks in chapters stay.
- **Fixed:** in a surprise level with no set number of squares, the dashed square for the next card was missing (the server says 0 there, which the card strip took as no squares at all).
- `web/publish.json`, `docs/overview.md`, screenshots and tests to match.

## 2026-12-28 (Potion Shop: what parts of a jug come to)

**On the jugs with lines and no numbers, Bramble adds a line to each order, such as "Two quarters is the same as a half."** Asked: "on easier levels add additional help to all (ie one quarter is half a half, or two quarters is a half)", and then that it is spoken, with no bubble over the jars.

- `help.ts`: the lines. `PotionShopView.tsx`: said after the order, and again when the sign is pressed. `words.ts`: the order and the added line are separate clips. `voice.ts`: recorded with the rest.
- `web/tests/unit/potion-shop.test.ts`, `web/tests/integration/PotionShop.test.tsx`: tests to match.

## 2026-12-28 (Potion Shop: hear the order again; two and four quarters, thirds and fifths)

**Pressing the order's sign says it again, and there are more fractions to pour.** Asked: clicking the order reads it out again; asks for two and four quarters; thirds and fifths.

- `web/src/games/potion-shop/PotionShopView.tsx`: a button over the sign says the order again.
- `src/strata_game/potion_shop.py`: quarters are asked for in every count, so two quarters and four quarters too; **new** chapters `thirds` and `fifths`, with a line at each part. `src/strata_game/ladders.py`: the ladder is version 3, since levels after them have moved, so players start again from level 1.
- `web/src/games/potion-shop/{help,voice}.ts`, `chapters.json`, `levels.json`, `web/src/games/registry.ts`, `README.md`: help, spoken lines, words and orders for them.
- `tests/unit/test_potion_shop.py`, `tests/utils/potion_shop_levels.py`, `web/src/mocks/potion-shop-runs.json`, `web/tests/integration/PotionShop.test.tsx`: held to the above.

## 2026-12-28 (Post Island & The Silly Theatre: shared TileStrip, full screen, and mobile layouts)

**Post Island now runs on `strata-react`'s shared `TileStrip`, and The Silly Theatre shares Post Island's edge-aligned full-screen layout with mobile portrait and landscape checks.** Asked: "add hooks and migrate postisland / pip", "can you add the same full screen approach as post island? ie maximise game area, controls around the edge, remove surplus controls", and "think about / test mobile portrait and landscape".

- `web/package.json`, `web/package-lock.json`: upgraded `strata-react` to `^3.24.0` (bin/tutorial `TileStrip` hooks and `visual-phone-landscape` viewport from `jburnhams/strata-react#731`).
- `web/src/games/post-island/PostIslandView.tsx`, `rules.ts`: migrated `HandOfCards`, `Stacks`, plain deck, loops/ifs highlights, Pip's tutorial, and click/drag-to-bin onto `TileStrip`, `TileStripTrack`, `TileStripChoice`, and `moveTile`; removed the local `moved` helper and `usePickPlace` wiring; widened the landscape floating strip margin (`landscape:ms-56 landscape:me-36`) so the top-left header pill clears it.
- `web/src/games/silly-theatre/SillyTheatreView.tsx`, `TheatreStage3D.tsx`, `ChapterShow.tsx`: added `useImmersive` + floating edge-aligned full-screen layout (`landscape:ms-66` track margin, `h-12` `Go` aligned beside `Clear`, `self-center landscape:self-end`); removed the `Real-world facts` toggle/panel, `request.skill`, duplicate sentence echo, and hover helper line on `wide || phone`.
- `web/.storybook/preview.tsx`, `web/stories/play.stories.tsx`, `web/tests/visual/baselines/`: reset `strata-game.fullscreen` before each story; added `PostIslandPhoneLandscape`, `SillyTheatrePhoneFull`, and `SillyTheatrePhoneLandscape` visual baselines (light and dark) and updated Post Island and Silly Theatre baselines.
- `web/tests/integration/Immersive.test.tsx`, `PostIsland.test.tsx`, `SillyTheatre.test.tsx`, `docs/overview.md`: added mobile portrait/landscape tests for Silly Theatre, keyboard replacement test for Post Island, removed `Real-world facts` tests, and updated the overview.

## 2026-12-28 (Recorded voice for the last buttons)

**"Open", "Back", "Next" and "Let’s go!" with its count are said in the recorded voice.** Asked: "some voice clips are missing".

- `chapters/words.ts` lists the three button names, so every game with chapters has their clips.
- The splash screen's button names itself, so the number counting down is not said as part of it.

## 2026-12-28 (Games site: finished games and drafts)

**The home page has two sections: the finished games, then "Draft games".** Asked: "top unnamed section for ready games - post island. Then Draft games - potion shop, maze, silly stage".

- `static/shelf.ts` marks each game as a draft or not.

## 2026-12-28 (Turn the Day: the tower tells the time)

**The clock on the 3D tower shows the time you set, and each close-up shows the front of its place.** The tower's own hands were fixed at ten o'clock, with the working clock hidden inside its walls. The buildings were twice as wide as their plots, so close-ups looked into roofs and walls.

- `web/src/engine/block-scene.ts`: models have **new** `turnPart`, which turns a named part about its own origin.
- `web/src/town/scene.ts`: turns the hands on all four sides of the tower, and lights its clock at night. The plain clock is only drawn on the plain tower. Buildings are scaled to their plots, and the tower too is taken away when it is in front of a place.
- `web/src/town/layout.ts`: cameras stand in front of the doors. **New** `props`: a pond with ducks, goals, an owl by its oak, a ferry and a train, where there was only grass or water.
- `web/tests/`: tests to match.

## 2026-12-28 (Potion Shop: a gentler ladder)

**Potion Shop climbs one new thing at a time, through far more chapters.** Asked: marked halves then quarters first; the meniscus easier to see; single figures, then double, before hundreds; later orders that need the ladle as well as the jar; a hint that says "half way between"; shelves that fall again; and a picture on the home page.

- `src/strata_game/potion_shop.py`: thirty-two chapters. New jugs with quarter lines, scoops and two-figure millilitres; orders for three things; `ladle` on an order (not always what a tap pours); `guide` is now a helper line that follows the potion (it was a red line to stop at, which is gone); shape `flat`. `ladders.py`: Potion Shop's ladder is version 2.
- `tests/utils/potion_shop_levels.py`, `chapters.json`, `levels.json`: the chapters and their orders made by hand. `potion-shop-runs.json`, `openapi.json`, `api.generated.ts` written again.
- `web/src/games/potion-shop/`: `shop.ts` draws the shallow jug, its lines and the helper line, and looks at the jug level and from further off; `help.ts` says "half way between 300 and 400" and what a jar and ladle each take; `lesson.ts` finds the fewest presses; `PotionShopView.tsx` puts the shelves back for each new customer; `rules.ts`, `voice.ts`, `words.ts` to match.
- `web/src/games/registry.ts`: the home page picture is Etch's `alembic`, as there is no picture called `potion`.
- Tests in `tests/unit/` and `web/tests/` to match.

## 2026-12-28 (Games site: the maze, and cards that move)

**The Treasure Maze is on the games site, and title cards grow and play under the mouse.** Asked: "render animated pic for the game to show on home page on mouse over", "Remove credits text from homepage. Add maze game".

- The shelf has The Treasure Maze. Its "Games" button takes one tap there, and there are no surprise mazes (they need the server).
- Each game has `cards/<slug>.mp4` beside its picture, rendered by `scripts/render_card.py --animate`. It is fetched only when a card is hovered or focused, and not for people who ask for reduced motion.
- The home page no longer shows the credits text. `credits.json` still ships in the bundle.

## 2026-12-28 (Levels go on by themselves)

**Levels, chapter screens and chapters now follow one another without a press.** Asked: "Levels should auto advance to next - should be common strata game code".

- `web/src/runs/`: **new** `useUnlessPressed.ts`; `Round.tsx` uses it, so tapping the picture or pressing arrows after winning no longer holds the next level back.
- `web/src/chapters/`: **new** `useCountdown.ts`; `ChapterSplash.tsx` counts three, two, one on "Let's go!" and starts. `useBook.ts` goes from a finished chapter to the next one's splash screen; `ChapterMap.tsx` and `words.ts` lose the "Next chapter" button and its line. `publish.json` to match.
- Turn the Day still waits for "Next day", so a day can be watched again.
- `web/tests/integration/`: **new** `auto-advance.test.tsx`; Post Island and Potion Shop tests to match.

## 2026-12-28 (Turn the Day: chapters)

**Turn the Day is told in chapters, on the shared chapter map**, so every game with levels now is. Asked: "move the other two as well".

- Six chapters: "What time is it?", "Morning and evening", "One after another", "Five at a time", "Get ready first" and "The busy town". Thirty days made by hand (`tests/utils/turn_the_day_levels.py`), four and a bonus one in each, with the clues the maker gives and held to its rules. The 7am bakery (`opening`) is the very first.
- Behind a chapter's title the town itself has a day of that kind, from morning to evening, over and over. Behind the first it is the bakery opening.
- The dice bring surprise days of one chapter. The ladder has the same twelve levels in the same order.
- "Free day" is a button on the map, and no longer only what comes after the last day of a run.
- **removed** Easier, Harder and "New set" from `RunRound`, and `start` from `useRun`: every game now has the map instead.
- The whole town is there from the start. A day could name a place that was not built yet when the town was opened for the day before.
- **fixed** `openTown` takes away the buildings in front of a place while the camera is there. With the library built, the bakery's close-up was the inside of its wall.

## 2026-12-28

**Hazel the squirrel walks the maze, and digs up her treats.** Asked: a better model for the hero, with a name, a little backstory and personality, and treasure to match.

- Review fixes: each of Hazel's moves starts from the beginning of its clip (`TreasureMazeView.tsx`), and the tests in `treasure-maze.test.ts` now check her pose, the treat lifting and which treat each chapter hides.
- **new** `web/src/games/treasure-maze/cast.ts`: Hazel and six treats, one for each chapter in turn, as Etch models with plain stand-ins until they are approved there.
- `scene.ts`, `TreasureMazeView.tsx`: Hazel walks, idles, peers about when left, shivers after mud and hops at her treat, which rises and turns. The chest is gone.
- `words.ts`, `web/publish.json`: the maze now speaks of Hazel and her treat (new clips are made by the server).

**The maze climbs far more gently, over many more levels.** Asked: a much more gradual increase from chapter five, more chapters and lots more levels, and the small map kept for far longer.

- `src/strata_game/treasure_maze.py`: twelve chapters after the first four instead of three, each with a set way length that rises level by level; the nearest of the tries to that length is kept. The small map is gone only in the last chapter, From memory.
- `web/src/games/treasure-maze/{levels.json,chapters.json}`: written again by `tests/utils/treasure_maze_levels.py`; the first four chapters are unchanged. Ticks saved for later levels no longer match their mazes.
- `web/tests/integration/TreasureMaze.test.tsx`: the countdown test takes a maze without the map.
- `web/tests/integration/TurnTheDay.test.tsx`: the town is given 20 seconds to appear, not 10; CI on a busy runner failed on main and here before every building was in.

**From behind the hero, the turning is yours.** Asked: forward seems to turn by itself; arrows should turn 90 degrees a press, and holding one should make no difference.

- `web/src/games/treasure-maze/{rules.ts,TreasureMazeView.tsx}`: Ahead walks one square a press and, held, on to the next turning, never round a bend, at a walking pace; Left and Right only turn a quarter, Turn back turns round; a held key counts once.
- `web/src/games/treasure-maze/chapters.json`: the chapter's line says so.
- `web/tests/`: all of it.

**The maze's small map moves as you walk, and is there from the start.** Asked: the overview map should update smoothly, not in jumps, and be present from the start of a level.

- `web/src/games/treasure-maze/{MiniMap.tsx,TreasureMazeView.tsx}`: the hero's dot is moved every frame; the map stays up while studying and looking from above, on every level that has one and comes down into the maze; presses go through it.
- `web/tests/integration/TreasureMaze.test.tsx`: both.

**Spoken clips for buttons, and no line for walking into a hedge.** Asked: some bits of dialogue had no audio clip; do not say "That way is a hedge", as it comes of holding a direction.

- `web/src/games/treasure-maze/{TreasureMazeView.tsx,words.ts}`: the line is gone; button names are recorded; counted labels are said without the count; the press-the-maze area says nothing.
- `web/src/chapters/words.ts`, `web/src/games/{silly-theatre/words.ts,turn-the-day/words.ts}`: names of buttons that had no clip.
- `web/src/games/post-island/words.ts`, `web/publish.json`: Games and Skip moved to the lines every game has.
- `web/src/games/turn-the-day/TurnTheDayView.tsx`: a bell's button says what it does.
- `web/tests/integration/TreasureMaze.test.tsx`: a hedge says nothing.

## 2026-12-28 (Potion Shop: chapters)

**Potion Shop is told in chapters, on the shared chapter map.** Asked: "Chapters and levels need to be common strata game code / concept as we will use in all", then "move the other two as well".

- Six chapters: "The shop is open", "Count the scoops", "Up to a thousand", "Wake the dragon", "Fiddly orders" and "House specials". Thirty orders made by hand (`tests/utils/potion_shop_levels.py`), four and a bonus one in each.
- A splash screen's picture is the shop itself, where a customer is given a potion of that chapter over and over.
- **new** `useBookPlay` in `chapters/`, for a game whose scene stays open while the levels change. `ChapterMap` can be drawn by itself.
- The dice bring surprise orders of one chapter. The ladder has the same twelve levels in the same order, so its version stays 1.
- The held Level button and "More customers" are gone. "Just mix", on the map, is where anything can be made. A run from Flashtap still ends that way.
- Pip's lesson is as it was, in the first order.

## 2026-12-28 (The Treasure Maze: keys, gates and the hero's eyes)

**A new chapter with a locked gate, and first person as a choice.** Asked: "Deploy and continue work"; keys and first person are next in the spec (learning-research `games/treasure-maze`).

- `treasure_maze.py`: **new** chapter "Lock and key" after the mud, `lay_gate` puts a gate that shuts the only safe way and its key down a dead end; `MazeOut` has `key` and `gate`; ladder version 2 (later level numbers and mazes moved).
- `web/src/games/treasure-maze/`: the gate walks as hedge until the key is found (`rules.ts` `locked`, `safeWay` goes by the key); key and gate in the scene and on the little map; two spoken lines.
- From behind the hero, "Hero's eyes" looks out of their eyes (`camera.ts` `first`). It is a preference, not a level, and scores the same.
- `levels.json`, `chapters.json`, `web/openapi.json`, `api.generated.ts` and tests to match.

## 2026-12-28 (Post Island: fuller houses)

**The three houses have much more detail, with the same shapes and colours.** Asked: "Improve house models - I think keep them same tho; that's key part of design and keep the wire frame as is".

- `assets.ts`: `storybook` variants of house, cottage and cabin (scripts: strata-threedee `made/models/storybook_houses.py`): lapped roofs, framed windows, flower boxes, stone footings. The see-through frame house is unchanged.

## 2026-12-28 (Post Island: more trees and bushes)

**Eleven kinds of tree and bush stand on the island instead of two.** Asked: "Have more and higher poly big tree / bush models".

- `assets.ts`, `scene.ts`: oak, birch, willow, poplar, apple, spruce and three bushes from Etch (scripts: strata-agent `made/models/trees_1.py`), dealt in turn, with their own shades.
- A weak device keeps the two plain trees and does not fetch the rest (`preload.ts`).

## 2026-12-28 (The Silly Theatre: chapters)

**The Silly Theatre is told in chapters, on the shared chapter map.** Asked: "Chapters and levels need to be common strata game code / concept as we will use in all".

- Five chapters: "Curtain up!", "How does it go?", "Read all about it", "Two at once" and "Why and when". Each opens on a splash screen where the cast act out a sentence of the new kind.
- Fifteen more requests made by hand, so each chapter has four and a bonus one. Three of the four open the next.
- The dice bring fresh requests of one chapter from the server. The ladder has the same ten levels in the same order, so its version stays 3.
- "Requests" and "Levels" are gone from the top, for a Chapters button. The free stage has a button beside it.

## 2026-12-28 (Post Island: plants and trees in many colours and sizes)

**Trees, grasses, flowers and mushrooms vary in shade and size.** Asked: "Same for plants and trees - vary colours and sizes too".

- `assets.ts` (`SHADES`, `shadeUrl`): Etch repaints of leaves, petals and caps, including autumn and blossom trees. The same square always looks the same.
- `scene.ts`: a wider spread of plant sizes, and trees from three quarters to a fifth over their old size.

## 2026-12-28 (Post Island: birds that come and go)

**Six kinds of bird wander across the sky.** Asked: "Have a few different birds and give them random or sufficiently complex paths including that go offscreen then can replace them with different types / sizes with probabilities... Use etch colour / material functionality to vary their shades".

- **new** `birds.ts`: gulls, terns, puffins, geese, parrots and pelicans; four in the air, weaving paths from out of sight to out of sight, then another by chance.
- `assets.ts`, `api.ts`: shades are Etch repaints (`?colour=`). `publish.py`, `publish.json` (`painted`): the static edition carries them.

## 2026-12-28 (Post Island: cards stay in stacks)

**Once a hand of cards has been met, the cards to add are always in stacks and never buttons again.** Asked: "perhaps we keep that once crossed - ie instead of buttons then stack cards, with a number of each available (could be large or no number for infinite). same way as we stick with relative directions once established".

- `stacks` on a level is set for every chapter after "A hand of cards". A stack has a number where its cards can run out, and none where there is no end of them.
- Eleven maps made by hand and twelve kinds of made-up level now have a number of each card: what the shortest plan needs, and up to two to spare (`stock` in `post_island.py`). They have the same names and order, so the ladder's version stays.
- What is said there is about the island, such as the dragon, before the cards. The strip still holds eight or twelve.
- The first hand is still spread out, as it is the new thing there.
- The made-up levels with an if come much sooner: shorter searches begun more often, and a step on the same map is worked out once. A bag of the slowest took over a minute.
- The length of the published lines is now checked against the speech service's own limit, in `test_speech.py`.

## 2026-12-28 (Potion Shop is light to draw)

**The shop asks much less of the graphics card and looks the same.** Asked: "It was noticeably demanding for my m4 MacBook Pro to display! [...] cheat by pre-rendering the background and then have limited live stuff on top [...] Make all this reusable code for other stuff". All of it is in `web/src/engine/`, so every game has it.

- `room.ts`: what is out of focus is photographed until the blur is there, and then the camera looks no further than the photograph, so nothing behind it is drawn. It is taken again only when a loose thing moves, the lamps change a board is drawn again or something comes or goes. Before, it was taken eight times a second for ever, with everything behind it drawn as well.
- While nothing stirs behind the photograph, all that is wholly behind it is left out of the picture and of the shadows too. With the next line, the pouring view takes 247 draws for a picture and not 665 to 885.
- **new** `upkeep.ts`, for every 3D game: the lamps take turns to draw their shadows, half of them each picture. It also mends a fault: changing the size of the window, or turning a phone, stopped the picture for good in a game with a painted look, because the engine set up again a paint that it had thrown away.
- **new** `pace.ts`, used by `block-scene.ts`: at most about 60 pictures a second on a screen that would show 120.
- `paint.post.wgsl`: the brush reads 17 dots for each one it paints and not 65, by reading between dots.
- `quality.ts`: a painted picture is drawn at no more than one and a half pixels for each CSS pixel, as the brush is wider than that.
- Tests: **new** `pace.test.ts` and `upkeep.test.ts`; `room.test.ts` and `quality.test.ts`.
- `tests/unit/test_post_island.py`, `tests/utils/post_island_runs.py`: the browser's maps are checked a level at a time and not all in one test, which ran past its five minutes on a busy CI machine. The two longest web tests are given longer for the same reason.

## 2026-12-28 (Post Island: a meadow of many plants, all from Etch)

**The ground has many kinds of grass, flowers, mushrooms and stones, and the boats, gulls, butterflies and cliff stones are models too.** Asked: "Need far more varied little flowers and grass etc on the ground; similar total amount. Ensure all assets in and fetched from etch".

- `assets.ts`, `scene.ts`, `ambient.ts`: 28 new Etch models (scripts: strata-agent `made/models/ground_1.py`). A weak device draws none of them, as before.
- Still drawn from code: the board itself (tiles, cliffs, water, holes), gates, buttons, mats, flags and planks.

## 2026-12-28 (The Treasure Maze: chapter map and bonus mazes)

**The maze uses the shared chapter map.** Asked: "Chapters and levels need to be common strata game code", then "Deploy and continue work".

- `web/src/games/treasure-maze/TreasureMazeView.tsx`: `useBook` and `Book` for the map, splash screens, unlocking, progress and surprise mazes; **new** `chapters.ts`, `ChapterShow.tsx` (the hero walks a maze of the chapter).
- `levels.json`, `tests/utils/treasure_maze_levels.py`: a bonus maze after each chapter's three.
- `words.ts`, `rules.ts`, `web/src/mocks/handlers.ts` and tests to match. Corrects the earlier entry: the shared chapter screens are now in.

## 2026-12-28 (Post Island has its voice back)

**What the orange card does is said more shortly.** With what to do after it, it came to more than the 200 characters that the speech service takes, which refused the whole list, so nothing in the game was spoken aloud. A test now holds every published line to that length.

## 2026-12-27 (Post Island: keep going, and look ahead)

**Two more chapters: a loop that goes on until something is in the way, and a card that looks ahead and picks what to do.** Asked: "having finite cards, the more complex cards like a double move, or a conditional, or an until or a loop".

- "Keep going!": `until` does the next card or two until a tree, a house, a log, a shut gate or the edge is in the way. Water is not, so she can still walk into that.
- "Hop or step?": `if_low`, the orange card, does the first card after it with water or a log ahead, and otherwise the second. In a loop, the one short plan hops over whatever is in a long row.
- What a plan comes to now depends on where she is, so `run` works it out as it goes, in both `rules.ts` and `post_island.py` (`trace`).
- The map maker starts a level with an if from a long straight way with something low on it, as those are not come upon by chance.
- Twelve maps made by hand, ten new kinds of made-up level: seventy-five in all, ladder version 9.

## 2026-12-28 (Post Island faces straight on again)

**The island is no longer turned.** Asked: "I only meant isometric as a reference to art style, please put back with same orientation so up and left and right still have clear meanings". The long lens and richer colours stay.

## 2026-12-27 (Turn the Day: astronomical sky simulator and populated 7am bakery)

**Real UK Sun, phased Moon, and northern-hemisphere stars with zero phantom shadows on moonless nights, plus a populated 7am Bakery opening with Baker Cow and Potion Shop customers carrying bread on `carry.two`.** Asked: "let's have an actual moon and sun and stars with realistic visibility and positioning for a set location and time of year (uk in spring say). think about actual light source and positioning - ie currently it's dark but they got shadows! have sunset and sunrise.", "the bakery opening at 7am - it needs populating - we need an oven, baked goods and shopkeeper and customers - use the potion shop animals."

- `web/src/engine/block-scene.ts`, `web/src/engine/room.ts`: raised camera `far` to `360`, added `SunState.groundColour`, `BlockOptions.{unlit,castShadows,receiveShadows}`, `Block.lookAt()`, disabled shadows on `board()` panels, and added `Room.skyDome()` (inward-facing equirectangular UV sphere aligned to compass `(az, alt)`).
- **new** `web/src/town/astronomy.ts`: pure UK ephemeris (`SKY_PRESETS` for spring/summer/autumn/winter at `51.5° N`), `altAzToUnit()`, `sunriseSunset()`, NOAA/Spencer solar position, inclined lunar orbit + phase + `brightLimbAngleRad` + daytime/night contrast `visibility`, and ~110 real northern-hemisphere stars (`STAR_CATALOG`) dimmed by solar depression, horizon extinction, and moonlight wash.
- `web/src/town/day.ts`: `dayAt(minutes, location)` now drives clear/sky/ground colours and directional light from real solar/lunar altitude — `sunIntensity = 0` (`directSource: 'none'`) on moonless nights so nothing casts phantom shadows.
- **new** `web/src/town/sky.ts`: `createSkyRig()` rendering the equirectangular atmospheric gradient, azimuth-wrapped sunrise/sunset glow, Belt of Venus, moonlight scatter halo, catalog stars, solar billboard, and phased lunar billboard with maria texture and earthshine.
- **new** `web/src/town/bakery.ts`: `createBakeryStage()` populating the Bakery bay with oven + ember glow + rising baking puffs, scaled `shop counter`, Etch baked goods (`bread`, `baguette bread`, `croissant`, `bagel`, `cupcake`, `bread roll` crate), dynamic `OPEN`/`CLOSED` sign, Baker Cow (`cow`, `standing`), and 3 Potion Shop customers (`goat`, `fox`, `hedgehog`, `shopper`) carrying loaves attached to `carry.two` across `idle`, `on_time`, `too_early`, and `too_late` modes.
- `web/src/town/{layout,scene,index}.ts`: fixed Bakery front-facing camera (`[-6.2, 3.8, -0.8] -> [-10, 1.5, -8.5]`), added horizon ground skirt (`260 × 260m`), `CAMERA_PRESETS` (`overview`, `east`, `west`, `sky`), `scale: 0.72` for the real Bakery model, `setLocation`, `setView`, `orbit`, `step`, and `TownBeat.bakery`.
- `src/strata_game/turn_the_day.py`, `src/strata_game/ladders.py`, `tests/unit/test_turn_the_day.py`, `web/src/mocks/turn-the-day-runs.json`: Level 1 opening puzzle (`seed % 5 == 0`) starts at 5:00 am with the single 7:00 am Bakery bell (`halves: true`, `step: 60`); bumped `turn-the-day` ladder version from 1 to 2.
- `web/src/games/turn-the-day/{story,words,TurnTheDayView}.ts(x)`: 4.8s bakery choreography & headlines, pointer-drag look-around, camera view buttons (`Town`, `Bakery`, `Sunrise`, `Sunset`, `Sky`), season selector, live sunrise/sunset/phase caption, and `dayAt(300)` initial room lighting.

## 2026-12-27 (Post Island: big steps and loops)

**Two new chapters bring in cleverer cards: a big step goes two squares at once, and a loop does the next card or two again and again.** Asked: "having finite cards, the more complex cards like a double move, or a conditional, or an until or a loop". Until and if come next.

- "Big steps" and "Again and again": twelve maps made by hand and twelve kinds of made-up level, and a loop of turning cards in "Round and round". They are always dealt as a hand, so the loop is there because there are not enough cards without it.
- `rules.ts` `acts` and `post_island.py` `expand` turn a plan into single squares and turns, so the story and the scene did not change. The map maker's solver now counts cards, not moves, and tries every way to fill a loop.
- The squares that a loop has in it are joined to it in purple, and its card counts the times round as she goes. From the keyboard, Shift and an arrow is a big step, and 2, 3 or 4 is a loop.
- The ladder is version 8, with sixty-five levels: everyone starts again from the first of the made-up ones.

## 2026-12-27 (Post Island looks like a cartoon isometric game)

**The island is seen from a corner, with richer colours.** Asked: "See if any slightly more interesting looks we could apply. This is a fun slightly cartoony vibe we want. Classic isometric 3d game style".

- Nearly isometric: turned 30 degrees, a 12 degree lens. Less than a true 45, so the up arrow still plainly points up.
- No ink outlines: the engine's post-processing turned the picture black when the canvas changed size.

## 2026-12-27 (chapters, for every game)

**A game can be told in chapters, with a map to go to any level, and Post Island is the first on it.** Asked: "Chapters and levels need to be common strata game code / concept as we will use in all. Need a better way to navigate them - ie skip chapters or levels within a chapter. Perhaps players have to complete certain number of levels to open next chapter. Ie most of them but can then have additional bonus levels per chapter - could be offered choice. Also look at random level generation per chapter".

- **new** `web/src/chapters/`: `useBook` keeps a player's place (with their profile on the server, a guest's on the device), and `Book` draws the map, a chapter's splash screen, or its levels. `progress.ts` has the rules: three in five of a chapter's levels open the next, and then its bonus levels show on the map, to be picked or left. Holding Open on the map opens a chapter before its time.
- Surprise levels: the dice on the map ask for a run of one chapter (`POST /api/games/{game}/runs` with `chapter`), a bag of five of its kinds of level, freshly made, with what was missed there first (`runs.compose_chapter`).
- `Round` can start at a given level (`from`), and its Next can lead out of the last one (`onPast`). `RunRound` can end instead of going on (`onEnd`).
- Post Island: the Starters and Postbag switch is gone, as the map has both. Every chapter has a bonus level: six are new, from the map maker, and four were its last.

## 2026-12-27 (Post Island: a hand of cards)

**A new third chapter deals real cards instead of buttons: each can be laid once, and on most levels all of them have to be played before Go will work.** Asked: "perhaps one earlier chapter, instead of buttons, has literal cards to lay? then another quirk could be, must them all - ie cant press go button until all played".

- Three kinds of hand: the cards of the shortest way, to be put in order; two more than are needed, to be left over; and two more that have to be played too, so a detour has to be fitted in. Six made-up levels in the chapter, one with turning cards in "Round and round", and five maps made by hand.
- `web/src/games/post-island/PostIslandView.tsx`: the hand lies where the buttons were, those of a kind over each other. A laid card leaves a gap, and goes back when it is taken off or swapped. Pressing Go too soon says why it will not.
- `src/strata_game/post_island.py`: `plays` finds every way to play a hand, and `hands` deals only those with few enough ways. `rules.ts`: `leftOf`, `unplayed`.
- The ladder is version 7, with fifty-two levels: everyone starts again from the first.

## 2026-12-27 (The Treasure Maze: a new game)

**Find the treasure in a hedge maze, from above and then from inside it.** Asked: "ok, ready to start building it for real?", with a generator by difficulty, curated levels in chapters as Post Island has them, and the same tutorial. The spec is learning-research `games/treasure-maze/README.md`.

- `pyproject.toml`, `uv.lock`: strata-python 1.8.4, for `games.maze`.
- **new** `src/strata_game/treasure_maze.py`: the six chapters' recipes and the maze maker over `strata_python.games.maze`; registered as the `treasure-maze` ladder in `ladders.py`.
- **new** `web/src/games/treasure-maze/`: 18 mazes (`levels.json`), chapter words (`chapters.json`), the rules, the camera (whole maze, closer, behind the hero), the blocks it is built from, the little map, the screen and Pip's lesson; added to `games/registry.ts`.
- `web/src/engine/block-scene.ts`: a scene with its own camera can move it (`aim`) and ask the picture's shape (`aspect`).
- **new** tests: `tests/unit/test_treasure_maze.py`, `tests/utils/treasure_maze_levels.py`, `web/tests/{unit,integration}/` for the maze. Shelf baselines moved, for the new card.
- Not in yet: the shared chapter screens, first person, keys and clues, and models made for it in Etch (plain shapes stand in).
- After review: no trap in the rooms next to the start; a run in the address (Flashtap's) is played and reported; the hero and camera turn at each bend; the trail freshens on the way back; the whole view fits its own angle (`standBack` takes a slope); the chest lid opens upwards; the level test checks soundness, not sameness with the maker.

## 2026-12-27 (Post Island: the bin on every screen)

**The next card's place is the bin on all screens.** Asked: "Have the bin on that place on all screens".

- The separate Take off button has gone. Rewind, Earlier and Later stay on larger screens.

## 2026-12-27 (Post Island: the island comes to life)

**Surf, ripples, two boats, gulls, butterflies and swaying trees on capable devices.** Asked: "ok there's a tiny shadow, but i think we could be a lot more impressive!".

- **new** `web/src/games/post-island/ambient.ts`. Weak devices draw none of it, and it stays still where less motion is asked for.

## 2026-12-27 (Post Island: a richer island on capable devices)

**Deeper shadows, grass and flowers, and layered cliffs.** Asked: "i not seeing shadows, much lighting, and low res poly on pc - a lot of scope to make graphics better please".

- A stronger sun against less sky light, and darker shadows.
- Tufts, flowers and pebbles round the edges of empty squares, and earth and stones in the cliff. Weak devices get neither.

## 2026-12-27 (Potion Shop: no more black picture, and a question mark for help)

**The picture no longer goes black when a jar of feathers comes back, and help has a button of its own.** Asked: "screen when black after a level done?", "to click bramble for help, need a questionmark next to her to click as currently to easy to do instead of potion infront".

- `web/src/engine/block-scene.ts`: a loaded model keeps its textures. The renderer threw them away with the last thing on show that used them, though the model stayed loaded, so the next feather, dragon or echo asked for a texture that was gone and every frame with it in was refused. This was so for any game that shows a model, takes it away and shows it again.
- `web/src/engine/room.ts`: the camera and film for what is out of focus are made once and kept, where they were made again for every order. A film that comes out empty is replaced, up to five times.
- `web/src/games/potion-shop/`: a question mark beside Bramble is what asks her for help, and pressing Bramble herself does nothing. It is there only while there is an order to help with. Pip says to tap it.
- `shop.ts`: the lever stands away from the player and comes towards them, where it was pushed. Asked: "lever should be a pull - currently is a push".
- `web/tests/integration/SillyTheatre.test.tsx`: the stage it pretends has loaded is a model, where it was nothing at all; the engine now looks inside a loaded model.

## 2026-12-27 (Post Island: cards wrap rather than shrink)

**Full screen, a long plan carries on to a second row.** Asked: "they should wrap rather than get tiny - ie have min size".

- Cards are 48px on a phone and 56px on anything wider. On a phone held sideways, more than four places sit below the corner buttons, clear of the column of cards to add.

## 2026-12-27 (Market World: Google-Earth to Street View to building interiors)

**First playable `world` explorer slice (`Market World`) inside `strata-game`, plus the living architecture plan (`docs/world-plan.md`).** Asked: build the world as a game with bird's-eye view, zoom into Street View, and entering buildings to drive out reusable world/engine pieces, and write up the refined plan from the original *Strata Taxonomy and Etch* doc with SimReady findings.

- **new** `docs/world-plan.md`: refined architecture and phased roadmap (`W1`-`W4`), canonical formats (one per domain), three coordinate frames (RH `Y-up`, external `Z-up`, `ignifx` LH `Y-up`), Etch two-pass material generalization & texture downsampling pipeline, empirical SimReady findings (`imagineio/PhysicalAI-SimReady-Homes` study-only vs. `nvidia/simready-assets` CC BY 4.0), and the 8-part Milestone 1 interoperability checklist.
- **new** `src/strata_game/world.py`, `tests/unit/test_world.py`: immutable master world models and data (`market-town` district slice `v1` with terrain patches, navigable street/footpath/bridge graph, props, and 9 buildings; lazy interiors for `house_42` with 6 forks inside articulated `drawer-4201`, `house_43` with known empty `drawer-4301` on a shorter 0.28 m rail, `potion_shop`, `bakery`, and unpopulated `cottage_1` with `contents_known = false`). `src/strata_game/server/app.py` adds `GET /api/world/town` and `GET /api/world/buildings/{building_id}/interior`; `web/openapi.json`, `web/src/api.generated.ts`, and `web/src/api.ts` updated.
- **new** `web/src/engine/frames.ts`, `web/src/engine/world-stage.ts`, `web/src/engine/WorldStage.tsx` (exported from `web/src/engine/index.ts`): explicit coordinate/joint-axis/hinge-limit transforms and `isPointInsideVolume`, `openWorldScene` with smooth camera glides, pure `daylightAt(minutes)` sky/sun/lamp cycle, and ray-AABB/ground picking, plus React `WorldStage` with drag, wheel zoom, and click picking.
- **new** `web/src/games/world-explorer/` (`navigation.ts`, `scene-builder.ts`, `WorldExplorerView.tsx`, `index.ts`): Bird's-Eye -> zoom/drop to Street View (A* navigation + sub-stepped building/river collision with bridge crossing) -> lazy interior entry -> articulated 5-wall hollow sliding drawers, time-of-day slider, Places panel, and live BDDL predicate/instance inspector. Registered as `world` in `web/src/games/registry.ts`.
- **new** `web/src/mocks/worldFixtures.json`, `web/tests/unit/world-explorer.test.ts`, `web/tests/integration/WorldExplorer.test.tsx`; updated `web/src/mocks/handlers.ts`, `web/stories/play.stories.tsx` (4 new stories + visual baselines), `docs/overview.md`, `README.md`, and `AGENTS.md`.

## 2026-12-27 (Post Island: fewer controls on a phone)

**A phone has the cards, a play button and a bin.** Asked: "I think can simplify controls on a phone. Play icon no word for go. No rewind or timeline, bin icon in dashed new card slot".

- Go is the play picture alone. No rewind, and no Earlier, Later or Take off: cards are dragged into order, or onto the bin.
- The place for the next card is the bin, which takes off the last card. A picked card still has its own cross.
- A guessed door no longer says "Rewind and watch.".

## 2026-12-27 (Post Island: mopping, and things used up)

**Tuppence scrubs the slime away with the mop, and whatever she uses goes pop after its last job on the island.** Asked: "Needs a better animation for using mop to clean up slime. Items should disappear once used", "Same for using feather on dragon", "Actually some levels can have multiple uses of items so consider that", "Once tickled dragon should disappear as when moving can conflict with others".

- `web/src/games/post-island/story.ts`, `scene.ts`: she bends over the slime and sways as the mop goes over it four times, squelching, with suds; the slime is pushed about and wiped away. The mop is bigger and has a handle that can be seen.
- The feather comes down to the dragon and tickles its tummy, its side and its chin. It squirms, laughs harder at each, cries with laughter, and floats up head over heels until it is gone. It used to hang in the air, where it got in the way.
- `web/src/engine/block-scene.ts`: a block that is tilted and rolled at once now rolls and tilts about its own sides whichever way it faces.
- `story.ts`: a thing goes when there is no other hazard of its kind left, and she keeps it until then. The rules are as they were: one mop does for every slime. A plank stays where it was laid.

## 2026-12-27 (Potion Shop: Pip, names, and a shop that is out of focus)

**A first potion made with Pip, every line recorded before it is wanted, and a round of fixes from playing it.** Asked: "charcters walk backwards, needs voiceover on items", "feathers dont look like feathers. ladle doesnt look like a ladle", "some voice clips said by browser not generated", "i dont understand closed. make anything. shopkeeper isnt visible. the bottle of ingredients should have some of the coloured liquid at bottom", "a bit more bokeh", "needs an intro / tutorial", "look for opportunities to make common strata-game code".

- **new** `web/src/games/potion-shop/lesson.ts`: Pip says what to press for whatever is asked for, and the player presses it. Only what leads to the potion does anything, and the potion counts as one made with help. It shows by itself once, and again from Show me.
- **new** `voice.ts`: every line that the shop can say, for any order there is. Only the lines of one run were asked for before, so the next run's were still being made when they were wanted, and the browser's own voice said them. `src/strata_game/speech.py` takes 1000 lines at once, up from 500.
- `effects.ts`: customers face the way they walk, and feathers are feathers. `shop.ts`: Bramble stands on a barrel, so that she is seen over the counter; each jar has some of its potion in it; the feather model is asked for from Etch.
- Once everyone is served, Bramble says so and that anything can be mixed, and the button says More customers.
- **new** `web/src/speech/SayThings.tsx`: names what is under a finger or a resting mouse, and never over what is being said.
- **new** `web/src/engine/blur.ts`; `room.ts`: a view with `sharpTo` has what is further off out of focus. That is photographed without what is near, blurred, and hung behind it, so near edges stay crisp. A weak device takes the photograph a few times and then keeps it.
- **new** `web/src/engine/acts.ts`, `web/src/runs/LevelChoice.tsx`, `web/src/screens/HoldButton.tsx`: Potion Shop's queue of acts and its choice of level, and the button held to leave, for any game. All five games use the last. `Tutorial`'s `onAsk` can be left out.

## 2026-12-27 (a high-spec look, and iPhones get it)

**Capable devices get late-afternoon light: warm sun, cooler shade, longer and softer shadows.** Asked: "I think would nice to have high spec version as well with lighting and shadows etc".

- Safari reports four cores for most iPhones, which had counted as low spec. Only fewer than four does now.
- A device that draws under 28 frames a second is drawn plainly from the next puzzle on, for as long as the tab is open.
- Full screen on a phone held sideways, "Go again" reads "Again", which fits.

## 2026-12-27 (Potion Shop: customers walk forwards, things say their names)

- Customers faced the wrong way as they walked in and out.
- Pressing a jar, the ladle, the lever, the dragon, the penguin or Bramble says its name, as does resting a mouse on
  it; pressing a bottle, book or cactus on a shelf says what it is.

## 2026-12-27 (Turn the Day and shared town kit)

**First playable version of Turn the Day (`turn-the-day`) on top of the shared `web/src/town/` kit, with dynamic sun/sky/lamps, geared 3D clock hands, and all 12 levels ported verbatim from `days.py`.** Asked: "import all to etch and start work on game".

- **new** `src/strata_game/turn_the_day.py`, `tests/utils/turn_the_day_runs.py`, `tests/unit/test_turn_the_day.py`, `web/src/mocks/turn-the-day-runs.json`: exact `ApiModel` port of `games/turn-the-day/days.py` (all 12 levels, `judge()`, all 7 `slip()` cases; 24/24 `examples.json` parity verified), registered in `src/strata_game/ladders.py`. `web/openapi.json`, `web/src/api.generated.ts` and `web/src/api.ts` (`Day`, `Bell`) updated.
- `web/src/engine/block-scene.ts`, `web/src/engine/index.ts`: added `SunState` and `BlockScene.setSun()` for live directional sun/moon arc and hemispheric fill updates.
- **new** `web/src/town/{day,layout,scene,index}.ts`: pure `dayAt(minutes)` lighting/sky/lamp/window curve, 6-layer `TownDocument` types + A* `findPath()` + `TURN_THE_DAY_TOWN` mapping all 21 jobs to progressively unlocked places, and `openTown()` loading Etch models with plain-shape fallbacks, a prominent 3D clock face with geared hands, dusk lamps, and A*-walking townsfolk.
- **new** `web/src/games/turn-the-day/{rules,story,help,words,assets,ClockDial,TurnTheDayView,index}.ts(x)`: full 12-level clock game with drag/tap/keyboard controls, AM/PM toggle, picture clue strip with chain links and digital tickets, rewindable `tellDay()` playback, Web Audio bell chimes, Dot's 4-stage hint helper, and Free Day after finishing a 5-day week. Registered in `web/src/games/registry.ts` and mocked in `web/src/mocks/handlers.ts`.
- Tests & stories: `web/tests/unit/{engine,town,turn-the-day}.test.ts(x)`, **new** `web/tests/integration/TurnTheDay.test.tsx`, `web/stories/play.stories.tsx` (`TurnTheDayFallback`, `TurnTheDayPhone`, `TurnTheDayTickets`).

## 2026-12-27 (Post Island: Pip guides)

**On the first delivery Pip points at each button and the child presses it, so the first plan is the child's own.** Asked: "tutorial should guide you through first level - ie showing which button to click on but then requiring user to do each one - and explain the whole thing about cards - ie action doesnt happen immediately but instead writes the plan for it. we call it cards which is fine but i think need to explain a bit more - they cards describing the planned journey".

- `web/src/games/post-island/lesson.ts`: new words. The cards are a plan of her journey, one step each, and after the first Pip points out that Tuppence has not moved. **new** `cards.ts` has the cards' names, which Pip needs too.
- `web/src/tutorial/Tutorial.tsx`: a step that is `todo` waits for the player, however long that takes, and is said again every 12 seconds. `onAsk` tells the game what to leave switched on: only that button, or its key, works, with a ring round it. This replaces `act`, with which Pip pressed things.
- The delivery counts once Pip has finished, and skipping keeps the cards laid so far. Both used to be cleared away.
- `Pip.tsx`: the hand comes in from the side to point at something over its words, as the cards are when full screen.
- Full screen on a phone, the Starters and Postbag choice is on the splash screens only, and not where a phone is upright. With it, the bar of buttons lay over the first cards, or under Back and Next.

## 2026-12-27 (Post Island: the plan stays on one row full screen)

**A long plan narrows instead of wrapping.** Asked: "cards at top or bottom ... so remain a full row - gets confusing when they wrap onto second row".

## 2026-12-27 (Post Island: full screen laid out for phones)

**The island gets the whole screen, with the controls round its edges.** Asked: "Landscape isn’t great ... seeing island as big as possible is primary aim and then floating controls and having them as minimal as possible - say cards at top, controls at bottom? Or landscape then cards at top, controls at side?" (upright it was broken too).

- Your cards along the top; the cards to add and Go along the bottom upright, down the side held sideways.
- Home, chapters, sound, full screen and Back/Next are small buttons in the top corners.
- What to do, rewind and changing a card lie over the picture, and only while they are any use.
- The chapter splash follows the same shape.

## 2026-12-27 (Post Island: holes and planks)

**A hole goes down into a purple dark, and Tuppence covers it with the plank she fetched.** Asked: "the hole needs improving - currently just a black square - should be stylised hole to abyss instead, also when putting the wood over it then should use the actual wood she carrying so it goes not invent another from nowhere".

- `web/src/games/post-island/scene.ts`: the island is cut out where there is a hole, which has sides of earth that darken in steps, a ragged round mouth, and two eyes that look out. The plank is one long board, carried over her head the way she faces, then laid across; three boards used to fall from the sky while the plank stayed over her head.
- `story.ts`: a pose knows which way each plank was laid (`laid`), so it stays put as she turns away. She falls further, out of sight.

## 2026-12-27 (Post Island: Pip shows how)

**On the first delivery a cartoon glove called Pip plays the level while the player watches, then clears the plan and hands over.** Asked: "Have a little tutorial that shows on first level. Button to skip. It should move a bit animated cursor to show playing the first level with written and spoken explanation. Slightly cute and whimsical".

- **new** `web/src/tutorial/`: `Tutorial` takes any game's steps (what to say, what to point at by its `data-teach`, what to do there), with Skip always beside the words. `useTaught` remembers on the device which players have seen it. Without voice it waits long enough to read; with less motion asked for, Pip stays still between places.
- **new** `web/src/games/post-island/lesson.ts`: Pip's words, and the steps through a delivery, worked out from its map, so they fit a fresh one from the postbag too. It shows by itself once, and again from Show me. Nothing Pip does counts as a go.
- `web/src/screens/immersive.ts` holds the look of a floating panel, which the splash screens use too when full screen.
- `web/src/engine/block-scene.ts`: any scene can say where a place is in its picture (`onPicture`), which only a room could before.

## 2026-12-27 (Post Island: chapters)

**The levels come in nine chapters, each with a splash screen that hints at the one new thing it brings.** Asked: "Group the levels into chapters and have similar difficulty levels / features within each chapter - ie variety. Have a nice splash screen / title for each chapter giving a hint as to the new thing it introduces".

- `src/strata_game/post_island.py`: `CHAPTERS` replaces the flat list: 45 levels, 7 of them new (a plan to follow to one of four doors, a mistake among holes, jumps or gates, a dragon between two doors, two doors behind a gate). Ladder version 6, so every player starts again from level 1.
- `src/strata_game/ladders.py`, `runs.py`: any game's ladder may have chapters. Then a run swaps one of its puzzles for an earlier one of the chapter, for a change, and says which chapter it is in.
- **new** `web/src/games/post-island/chapters.json`, `chapters.ts`, `ChapterSplash.tsx`: each chapter's title, hint and little show, where Tuppence meets the new thing over and over. The Chapters button brings it back, and any chapter can be picked there, but not when Flashtap has chosen the level.
- `levels.json`: 41 made by hand, 18 of them new, sorted into the same chapters, with at least four in each.
- `web/src/runs/Round.tsx`, `RunRound.tsx`: a game's `draw` is told how to go to another puzzle, or which run it is in.
- Corrected: a jump onto a log landed without a sound (`story.ts`), since the falls below.

## 2026-12-27 (Post Island: full screen)

**The island fills the window and the controls float over it.** Asked: "add full screen mode with floating controls. add toggle, on devices then start full screen by default (landscape)".

- A toggle beside the sound button; the choice is kept. A touch device held sideways starts full screen, and takes the whole screen at the first tap (a browser allows it no sooner; an iPhone not at all).
- `web/src/screens/immersive.ts` is the switch, for any game to use. `Round` and `RunRound` take `floating`.
- Not inside Flashtap, whose page decides.

## 2026-12-27 (Potion Shop: shapes, colours and materials on the shelves)

- The shelves hold five shapes of bottle and four of book, one Etch model each, in place of one copy per colour.
  The colour and material of each are asked for when it is loaded: leather or cardboard covers, and now and then a
  porcelain, silver or copper bottle. Sizes differ, and a thing's weight and what it collides with follow its size.
- The Etch model proxy passes `material` and `material.<part>` on, as it did `colour`.

## 2026-12-27 (lighter on slow connections and weak devices)

- The canvas draws at most two pixels for each CSS pixel; phones had been drawing three or more. A weak device (up to
  4 cores or 2 GB) or a slow or data-saving connection draws 1.5, without shadows or edge smoothing. `?quality=low` or
  `?quality=high` says which (`web/src/engine/quality.ts`).
- The static edition sends models compressed, at about half the size.

## 2026-12-27 (Potion Shop: the shop can be seen, and a loading screen)

**Potion Shop is no longer a black picture while its models wait for approval, and a game shows its picture and a bar while it loads.** Asked: "doesnt load for me", then "have loading screen and progress like post island".

- `web/src/games/potion-shop/shop.ts`: the plain shapes that stand in for the shop's models were turned round with the model they replaced, which put the back wall between the viewer and the shop. They are now drawn the way they are seen, and Bramble's plain eyes look out. The Potion Shop entry below said plain shapes stood in; they did, but nothing could be seen.
- **new** `web/src/screens/Loading.tsx`: the picture (or the name, with none) and the bar, taken out of `web/src/static/Loading.tsx`; what was left there is **new** `web/src/static/preload.ts`. `PlayScreen.tsx` shows it for every game while its code comes, in place of a grey block.
- `web/src/engine/RoomStage.tsx`: `loading` is shown over the canvas until the first frame, with how much has come. `PotionShopView.tsx` uses it.
- `src/strata_game/server/app.py`: `GET /api/cards/{slug}.jpg` serves the card pictures `game export` already kept in the settings home. `web/openapi.json`, `web/src/api.generated.ts` and `web/src/api.ts` (`cardUrl`) follow.
- `src/strata_game/speech.py`: a line whose clip was finished just as a game asked for it could be made twice, which CI caught once.
- Tests: `potion-shop-room.test.ts` (nothing plain stands in front), `PotionShop.test.tsx`, `test_server.py`; **new** `web/stories/loading.stories.tsx` with its baselines.

## 2026-12-27 (Post Island: more ways to go wrong)

**Logs and blocked jumps have falls of their own, and every wrong move has more of them.** Asked: "add more animations for wrong moves - ie falling over log, a jump into an obstacle (ie one is on landing spot so attempts jump and then falls over). have more comical fall options".

- `web/src/games/post-island/story.ts`: she really trips on a log (a headstand, a long wobble, see-sawing on her tummy), and a jump with something on its landing square really leaves the ground: onto a log she runs on top of it and slips, into a tree or a house she is flattened, bounces off, slides down it or sees stars. `crashOf` says which of these a move is.
- More endings for a tree or house walked into, the edge, the water and a hole. They take turns, as before, and use the sounds she already had.
- `scene.ts`: she can be squashed flat front to back, and stars circle her head.

## 2026-12-27 (static edition: Games goes home on a tap)

**The Games button on the public site takes one tap.** Asked: "Games button top left should go back to homepage"; it needed holding for a second.

- `web/src/games/post-island/PostIslandView.tsx`: a plain button in the static edition; the hold stays in the app. `web/tests/integration/Static.test.tsx`: taps it.

## 2026-12-27 (card picture: its things as models)

**The sign, pillar box, envelope and title scene are in Etch.** Asked: put the models and scene for the title graphic in Etch.

- `scripts/render_card.py`: **new** `--models <folder>` writes them as GLB files.

## 2026-12-27 (Potion Shop, a new game in 3D)

**A shop at night where the potion that was asked for, measured out, does something silly to the customer** (branch `claude/project-thread-jrxoyv`).
Asked: Potion Shop built on the engine and more of a game than a web page, with jokes made of effects, physics and sound; later, in 3D and not 2D.

- **new** `src/strata_game/potion_shop.py`: the orders, at 12 levels, and what is wrong with a jug that is served. `ladders.py`: the game's ladder, version 1.
- **new** `web/src/games/potion-shop/`: `PotionShopView.tsx` (the screen and its few controls), `shop.ts` (the room, the jars, the jug, the customers), `effects.ts` (eight jokes, each stronger the more was poured), `rules.ts` (the same rules as the server), `help.ts` and `words.ts` (all that is said, through `Narration`), `assets.ts` (what comes from Etch), `index.ts`. `registry.ts` puts it on the shelf.
- **new** `web/src/engine/room.ts`, `RoomStage.tsx`, `puffs.ts`, `paint.post.wgsl`: a lit room with physics, throwaway bits, and a painted finish. `block-scene.ts`: a scene's light can be coloured, shapes can shine or be seen through, a model of its own can be painted and dimmed, and models can be loaded ahead. `sounds.ts`: a sound can be played louder, softer, higher or lower. `index.ts` exports them.
- **new** `web/src/runs/usePlay.ts`: a run for a game that fills the screen and has no bar of buttons, where `RunRound` has one. Opened by Flashtap, it tells it when the run is over, and the game has no way out or choice of level. A go that could not be saved is kept and offered again, whatever is saved after it. `index.ts` exports it, and `flashtap.ts` says that it tells Flashtap too.
- Mistakes found by the tests before this was ever played by anyone else: a thing that fell was nearly silent, as its speed was read after it had stopped; moonlight and thunder left their lamps behind; things knocked off a shelf did not go back; the unseen wall at the front stopped anything being poked; and finishing an order and asking for the next in the same moment forgot the first.
- And by its review: Bramble's line to stop at left out what else was in the jug; a screen reader was not told where the red line was; choosing another level in the middle of a joke left the room slow or without weight; turning the sound off did not quiet a joke already going, in any game (`sounds.ts`); and the next run could be asked for before the last order was saved, so at the wrong level (now it waits, and stays shut while one is not saved).
- Tests: **new** `tests/unit/test_potion_shop.py`, `tests/utils/potion_shop_runs.py` (writes **new** `web/src/mocks/potion-shop-runs.json`, which holds both sets of rules to the same answers), `web/tests/unit/potion-shop.test.ts`, `web/tests/integration/room.test.ts`, `potion-shop-room.test.ts`, `PotionShop.test.tsx`, `web/tests/utils/room.ts`. Changed: `web/tests/utils/audio.ts`, `web/tests/unit/engine.test.ts`, `web/tests/integration/SillyTheatre.test.tsx` (its stand-in for a loaded model is now a model with no parts, as every one is looked through for its colours), `web/src/mocks/handlers.ts` (goes that are slow to save, or fail at one puzzle), `web/stories/play.stories.tsx`. Baselines: the shelf has one more card, and one new story.
- `web/openapi.json`, `web/src/api.ts`, `web/src/api.generated.ts`: an order as a kind of puzzle. `README.md`, `AGENTS.md`, `docs/overview.md`: the game and the room.
- Nobody has listened to its sounds yet, and it has been drawn only by a software renderer, so its speed on a real device is not known.

## 2026-12-27 (static edition: a loading screen)

**The first load shows the game's picture and a progress bar, and downloads less.** Asked: "First load is a bit slow, can we display the main graphic with some progress indicators/ bar".

- **new** `web/src/static/Loading.tsx`: the picture and a bar while the code, models and sounds come. `web/pages.html`: the picture before the code has loaded.
- **new** `web/src/static/shelf.ts`, with `games.ts` and `routes.tsx`: the shelf no longer pulls in the engine.
- `scripts/deploy-static`: hashed and numbered files are cached for good. `web/tests/integration/Static.test.tsx`: the bar.

## 2026-12-27 (Post Island fits a tablet inside Flashtap)

**Opened from Flashtap, the game keeps its name to screen readers and puts the sound button beside Back and Next** (branch `claude/frame-fit`).
Found playing it there on a tablet's size of screen: the cards to add were just off the bottom.

- `RunRound` takes a game's own controls as `children`. The picture may shrink to 13rem on a short screen, from 16, so a phone needs less scrolling too.

## 2026-12-27 (Post Island: the name is a sign on the island)

**The card picture's title is part of the scene, with a post office look.** Asked: the text more part of the scene, and more postal service branding.

- `scripts/render_card.py`: the name is on a red sign with an airmail edge, standing on posts behind the board, with a postmark, envelopes and a plain pillar box.

## 2026-12-27 (Post Island as a static site)

**A static edition of Post Island, for Cloudflare.** A standalone version of the games, starting with Post Island's hand-made levels, with a rendered picture for each.

- **new** `src/strata_game/publish.py`: bundles the listed models, sounds, voice clips (as mp3) and card pictures with their licences, and releases and pins the bundle. `cli.py`: the `export` command.
- **new** `web/pages.html`, `web/src/static/`, `web/src/publish.ts`, `web/publish.json`: the static edition. `web/vite.config.ts`, `web/package.json`: `build:pages`. `web/vitest.config.ts`: takes the config as a function and leaves the static entry out of coverage.
- `web/src/api.ts`, `web/src/speech/Narration.tsx`: the static edition reads its own files. `web/src/games/post-island/PostIslandView.tsx`: no postbag there. `assets.ts`: the sound numbers for `publish.json`.
- **new** `scripts/render_card.py`: the ray-traced card picture. **new** `scripts/deploy-static`, `deploy/pages.json`, `docs/publishing.md`.
- **new** `tests/unit/test_publish.py`, `web/tests/unit/publish.test.ts`, `web/tests/integration/Static.test.tsx`.
- `.github/workflows/ci.yml` builds the static edition; it and `extended.yml` install ffmpeg. `.gitignore`, `README.md`.

## 2026-12-27 (Flashtap can open a game)

**Flashtap can start a run at a level it chooses, show the game in a frame, and read the score** (branch `claude/from-flashtap`).
Asked: Flashtap sets the level and a player id, and gets one score from 0 to 1 back.

- A run can be for a `player`: an id another app made up for this game, in place of a profile. What they missed comes back to them, as it does for a profile. **New** `/api/games/{game}/ladder` says how many levels a game has and which version of them; a run now says its `ladder_version` too. A new column, so a new migration.
- **New** `web/src/runs/flashtap.ts`: opened as `?run=12&from=flashtap`, a game has no way out and no choice of level, and tells the page it is framed in when every puzzle is done and saved. Post Island follows this; The Silly Theatre still shows its own way out.
- **Corrected:** a run opened from Flashtap now goes on from one puzzle to the next, as anywhere else. Before, it stopped after each one; what Flashtap decides is the next run.

## 2026-12-27 (Post Island: from map arrows to her own turns)

**The turning cards come in beside the map arrows, and show and say which way she goes** (branch `claude/turning`).
Asked: a clearer step from absolute to relative directions, "perhaps have both initially. or have voice over", and some where she can only turn left.

- Cards can be `both`: the map arrows and her own forward and turns, hers in her colour. With `compass` on a map, an arrow on the ground shows her forward, each of her cards has a small arrow for the way she will face after it, and each card is said as she does it.
- `lacks` on a map leaves out one turn, so three lefts make a right, with room for twelve cards.
- `src/strata_game/post_island.py`: three new levels make thirty-eight ("Two kinds of card", "Only left turns", "Only right turns"). Maps that lack a turn always need it, done the long way. Two more maps in `levels.json`. The keys F, L and R are her cards wherever they are. `ladders.py`: the ladder is version 5, so levels start again for every player.

## 2026-12-27 (Post Island: a dragon, fire, holes and slime, and things to fetch)

**Four hazards end a go in funny ways, and each has a thing that deals with it, fetched on the way** (branch `claude/hazards`).
Asked: "more hazards with funny animations - a dragon, fire, whole, slime. have items to defeat / repair hazards to fetch on the way as advance on just avoiding them".

- Tiles `R`, `F`, `P` and `M` are a dragon, fire, a hole and slime; `r`, `f`, `p` and `m` are a feather, a bucket, a plank and a mop. What is fetched is kept, and deals with every hazard of its kind. All but the dragon can be jumped.
- `src/strata_game/post_island.py`: eight new levels make thirty-five. The first ones only have hazards to keep away from; where there is a thing to fetch, no plan that fits the strip does without it. With two kinds, one guards the thing that deals with the other. `ladders.py`: the ladder is version 4, so levels start again for every player.
- `web/src/games/post-island/`: `story.ts` has two or three endings for each hazard and a moment for dealing with it; a pose now also says what she carries and how the hazard she is at looks, so all of it rewinds. `scene.ts` draws them, with Etch's dragon, fire, bucket, mop and feather. Five new noises. Four more maps in `levels.json`.

## 2026-12-27 (Post Island: plans for a door of a named colour)

**A plan to make or to mend can be for one coloured door among several** (branch `claude/named-doors`).
Asked: "mend / make a plan to deliver to the X colour".

- `src/strata_game/post_island.py`: `Goal.to` and a map's `answer` are the colour of the one door for the parcel. The map maker also makes plans with a mistake (`mistakes`): one card changed, or two swapped. With other doors about, the plan as given goes to one of them. Five new levels make twenty-seven.
- `web/src/games/post-island/`: the door asked for is shown over the picture in its colour, and stopping at another says which door that is and which it should be. Two more maps in `levels.json`.

## 2026-12-27 (Post Island: only so many cards, and dragging them)

**Some deliveries have a set number of squares to fill, just enough for the quickest way, and cards can be dragged** (branch `claude/card-squares`).
Asked: levels with only so many cards, drawn as squares to fill in, and dragging moves to reorder them.

- `src/strata_game/post_island.py`: `squares` on a map is the most cards its plan may have. Four new levels make twenty-two. Each of those maps has a longer way that does not fit: another way round, the way without the jump, or the doors in any other order. `ladders.py`: the ladder is version 3, so levels start again for every player.
- `web/src/games/post-island/`: every empty square is drawn, and a plan that fills them without arriving is told to look for a quicker way. On every map to plan, a card can be dragged along the strip, or up from below onto a square, with strata-react's `usePickPlace`; "Earlier" and "Later" do the same without dragging. Two more maps in `levels.json`.

## 2026-12-27 (Post Island: rounds of several doors, clearer questions, spoken buttons)

**Tuppence can have a parcel for several doors, "which door?" is answered with coloured buttons, and buttons say their names** (branch `claude/many-doors`).
Asked: clearer instructions for the plans to mend and to predict, only coloured door buttons for the second, voice on all buttons, and deliveries to several doors, first in any order and later in a set one.

- `src/strata_game/post_island.py`: a `Goal` is the one mat or several coloured ones, in any order or a set one. Six new levels make eighteen. Where the order is set, the shortest way round is never the one asked for. Several doors allow twelve cards. `ladders.py`: the ladder is version 2, so levels start again for every player.
- `web/src/games/post-island/`: `rules.ts` follows, with a new end, "too soon", for a door out of its order. Each door opens as its parcel comes, and is ticked over the picture. Three more maps in `levels.json`. A plan to predict has no controls but the doors, and pressing one is the answer.
- **new** `web/src/speech/SayButtons.tsx`: goes round a game and says the name of any button that is pressed, or that a mouse rests on while nothing else is being said.

## 2026-12-27 (fix double `/game/game` prefix on taxonomy requests)

**Fixed Silly Theatre and Physics Playground 3D requesting `/game/game/api/taxonomy/v1/concepts` behind the `/game/` reverse proxy** (branch `fix/taxonomy-base-double-prefix`).

- `web/src/games/world.ts`, `web/src/games/silly-theatre/assets.ts`, `web/src/games/silly-theatre/SillyTheatreView.tsx`, `web/src/games/playground-3d/Playground3DView.tsx`: passed the unprefixed `'/api/taxonomy'` default into `createTaxonomyApi(...)` instead of the already base-prefixed `taxonomyBaseUrl()`, and keyed `catalogCache` by `api.url('/v1/concepts')`.
- `web/src/api.ts`: noted that `taxonomyBaseUrl()` is already base-prefixed for raw `fetch`.
- `web/tests/integration/SillyTheatre.test.tsx`, `web/tests/integration/Playground3D.test.tsx`: added `<base href="/game/">` regression tests ensuring requests hit `/game/api/taxonomy/...` and never `/game/game/...`.

## 2026-12-27 (sync animated glTF joint nodes for bone attachments)

**Fixed bone-attached props (hats, glasses, umbrellas) staying at bind-pose height during skeletal animations** (branch `fix/skeletal-bone-attachments`).

- `web/src/engine/block-scene.ts`: added `syncJointNodes` (interpolating `LINEAR` and `STEP` TRS tracks from Babylon Lite's `group._gltfMixer` with shortest-path quaternion blending and rest-pose reset on clip switch) and lazy `ensureJointNodes` so cloned joint `SceneNode`s follow the active pose.
- `web/tests/unit/engine.test.ts`: covered `syncJointNodes` branches and lazy joint-node binding inside `openBlockScene`.

## 2026-12-27 (direct strata-taxonomy client, zero built-in world fallbacks)

**Switched Playground 3D and The Silly Theatre directly onto `strata-react/taxonomy` and removed hardcoded fallback catalogues.**

- `pyproject.toml`, `uv.lock`, `src/strata_game/server/app.py`, `tests/unit/test_server.py`: upgraded `strata-python` to `>=1.7.0,<2`, added read-only proxies for `/api/taxonomy/v1/colours`, `/materials`, `/concepts/{concept_id}/materials`, and `/world/gaps`, verified against `MemoryTaxonomy.serve()`, and regenerated `web/openapi.json` and `web/src/api.generated.ts`.
- `web/package.json`, `web/package-lock.json`: upgraded `strata-react` to `^3.20.0` (exporting `strata-react/taxonomy`).
- `web/src/games/world.ts`, `web/src/games/silly-theatre/assets.ts`: deleted `BUILTIN_WORLD_CONCEPTS`, `mergeWithBuiltins`, `makeFacts`, `FALLBACK_META`, and hand-typed Taxonomy shapes; re-exported generated types (`ConceptOut`, `WorldFactsOut`, `PartOut`, `ColourEntry`, `Colouring`, `Material`, `WorldGapsReport`) and switched reads to `createTaxonomyApi(taxonomyBaseUrl)` with errors propagated.
- `web/src/games/playground-3d/Playground3DView.tsx`, `web/src/games/silly-theatre/SillyTheatreView.tsx`: rendered live Taxonomy state via `useLoad` and `<DataView>` (showing loading skeleton and error/Retry state when Taxonomy is unreachable).
- `web/src/mocks/taxonomyFixtures.ts` (**new**), `web/src/mocks/handlers.ts`, unit/integration tests: moved typed Taxonomy and Etch model meta fixtures into MSW mocks, added handlers for the new proxy routes and error/loading overrides, and added `<DataView>` error/retry tests.

## 2026-12-27 (load model URLs with query strings)

**Fixed Etch GLB models with `?variant=` / `?colour=` falling back to stand-ins in real WebGPU** (branch `feat/model-loader-type-fix`).

- `web/src/engine/block-scene.ts`, `web/src/engine/physics-3d.ts`: passed `{ type: MODEL_ASSET_TYPE }` to `app.assets.loadAsync(...)` so `@ignifx/core` routes query-string `.glb?...` URLs to the registered model loader instead of throwing `IGX-0504`.
- `web/tests/unit/engine.test.ts`: verified explicit `MODEL_ASSET_TYPE` and query-string model loading.

## 2026-12-26 (3D rigged Silly Theatre, full Etch sounds, and stitched phrase speech)

**Upgraded The Silly Theatre to 3D WebGPU rigged animals, an opening curtain, MST3K silhouette audience, thrown tomatoes on wrong answers, full Etch sound effects, and stitched `strata-models` narration.**

- `src/strata_game/speech.py`, `src/strata_game/server/app.py`, `web/src/speech/Narration.tsx`, `web/src/mocks/handlers.ts`, `web/openapi.json`, `web/src/api.generated.ts`: extended existing `speech.py` and `Narration` with `parts` (`edge=0.02`) and `split` for stitched phrase playback; forwarded `colour` and `colour.<part>` on Etch model GLB proxy routes.
- `web/src/engine/block-scene.ts`, `web/src/engine/EngineStage.tsx`, `web/src/engine/index.ts`, `web/package.json`: added `@babylonjs/lite` skeletal pose driver (`pose`), bone attachment (`attach`), `unique` instances, `onLoad`, `visible`, `turn` roll, and `BlockSceneOptions` (`sky`, `camera`, `sunAt`, `skyIntensity`, `setSky`).
- `web/src/api.ts`, `web/src/games/world.ts`, `web/src/games/silly-theatre/`: replaced 2D `PuppetStage` with `TheatreStage3D`, added `words.ts` (`PROMPT_LINES`, `PHRASE_LINES`, `splitTheatreSpeech`), updated cast to 8 rigged standing animals (`bear`, `frog`, `duck`, `cat`, `elephant`, `fox`, `penguin`, `dragon`), guarded `?colour=` strictly on `meta.hasParts`, wired applause+bow (right) and boos+thrown tomatoes (wrong) verdicts, and wired full Etch sound slots (`stage/boo`, `stage/snore`, `tomato/squish`, `apple/crunch`, `apple/thud`, `crown/clink`, `glasses/clink`, `top hat/thud`, `bicycle/clatter`).
- `tests/unit/test_speech.py`, `tests/unit/test_server.py`, `web/tests/unit/engine.test.ts`, `web/tests/unit/silly-theatre.test.ts`, `web/tests/integration/SillyTheatre.test.tsx`, `web/stories/play.stories.tsx`.

## 2026-12-26 (on to the next puzzle by itself)

**A finished puzzle goes on to the next after a moment** (branch `claude/go-on-to-the-next`).
Asked: when a level is complete go to the next one automatically, unless it is played through Flashtap.

- `web/src/runs/Round.tsx`: 2.5 seconds after a puzzle is done, the next one not yet done opens. Pressing anything first, such as Rewind, stays. In a postbag with everything done, the next set starts.
- A game opened with `?from=flashtap` never moves on by itself. Flashtap does not open games yet; this is the address to use when it does.
- `web/src/games/post-island/`: the island's brown rim is a sliver, so one step past the last square takes her to the brink and off.

## 2026-12-26 (Post Island is funnier when it goes wrong)

**Tuppence falls on her back and waggles, has a tantrum or topples into the sea, and dances when she delivers** (branch `claude/funny-mistakes`).
Asked: make mistakes funnier, with a few variants, annoyed noises and an electronic scream for the fall, and add a victory dance.

- `web/src/games/post-island/story.ts`: `ENDINGS` holds two or three ways to tell each end, taken in turn by `tell(run, go)`. A pose is still worked out from the time alone, so rewind is exact. Walking off the edge is now a fall instead of a bump.
- `scene.ts`: she tips about her middle, her arms swing, and the island has cliffs with the sea at the bottom.
- `web/src/engine/block-scene.ts`: `swing` on a model turns one of its named parts about a joint.
- `assets.ts`: five new sounds from Etch (scream, huff, grumble, stuck, dance).
- `words.ts`: "She fell off the edge of the island."

## 2026-12-26 (Physics Playground 3D and bounded upstream proxy)

**Added Physics Playground 3D (Havok 3D behind `web/src/engine/`) alongside Post Island and bounded reverse-proxy reads** (branch `feat/playground-3d`).
Asked: test the Havok 3D stack via `strata-react/game-physics` with a real kinematic sliding drawer carrying resting objects, and protect the upstream Etch/Taxonomy proxy from oversized responses.

- `src/strata_game/etch_proxy.py`, `tests/unit/test_server.py`: added `MAX_UPSTREAM_BYTES` (32 MiB), chunked `_read_bounded()`, and declared `Content-Length` completeness/size validation for both normal and `HTTPError` responses, returning HTTP 502 JSON on overflow or premature EOF while closing streams cleanly.
- `web/package.json`, `web/package-lock.json`, `web/src/vite-env.d.ts`: added `@ignifx/physics` (`^0.22.0`), `@babylonjs/havok` (`^1.3.14`), upgraded `strata-react` to `^3.19.0` (for `./game-physics`), and added Vite client types for `?url` WASM imports.
- **new** `web/src/engine/physics-3d.ts`, **new** `web/src/engine/PhysicsStage3D.tsx`, `web/src/engine/index.ts`: Havok 3D doorway wrapping root-only rigidbodies (`IGX-0907`), hollow 5-wall kinematic drawers via `createKinematicSlideDriver` (`strata-react/game-physics`), static hollow boxes, camera presets + orbit drag, shadows, procedural PBR stand-ins with async Etch GLB upgrades, deferred pre-start gravity (`IGX-0903`), and optional `wasmBinary` for headless tests.
- **new** `web/src/games/playground-3d/{modes.ts,simulation.ts,Playground3DView.tsx,index.ts}`: zero direct `@ignifx/*` imports (honors `tests/unit/engine.test.ts`); adds `Drawer & desk`, `Desk & box`, `Animals`, and `Empty` presets, `Toybox`/`Real scale`, `Earth`/`Moon`/`Float` gravity, `Front`/`Side`/`Top` camera presets + drag orbit, `Open drawer`/`Close drawer` toggle + `Drawer position` `Slider`, `Add box`, concept search/category filter (loaded via `useLoad` → `DataView` with Strata `Button` chips and standard flex layout utilities), live World Inspector, and 3D spatial-relation sentences (`inside`, `on_top`, `touching`, `on_floor`) with sphere-sphere distance checks and flush static-prop placement/rescaling.
- `web/src/games/registry.ts`, `web/stories/play.stories.tsx`, `web/tests/integration/ShelfScreen.test.tsx`, `docs/overview.md`, `AGENTS.md`: registered `playground-3d` with outline launch actions alongside Post Island and The Silly Theatre (preserving Post Island as the single filled primary button), added `Playground3DFallback` story, and updated docs.
- **new** `web/tests/unit/playground3d.test.ts`, **new** `web/tests/integration/Playground3D.test.tsx`: pure `modes.ts` tests, real headless Havok 3D drawer+pencil carry test, integration tests (using deferred MSW handlers), and updated visual baselines.

## 2026-12-26 (games speak, in Flashtap's voice)

**Post Island says what to do and what happened, and any game can do the same** (branch `claude/spoken-messages`).
Asked: read the messages aloud for children who cannot read them yet, with the same strata-models speech as Flashtap.

- **new** `src/strata_game/speech.py`, `server/app.py`: `POST /api/speech` takes the lines a game can say and answers with their clips; missing ones are made in the background by strata-models' `speak` role in Flashtap's voice and kept in the app's folder. `GET /api/speech/{clip}.wav` serves one.
- **new** `web/src/speech/`: `Narration` goes around a game with its lines; inside it strata-react's `useSayOnShow`, `useClips` and `SayAgain` play the clips, and the browser's voice says a line that has none yet.
- `web/src/games/post-island/words.ts` (**new**): everything the game says, in one place. What to do is said on opening, what happened after each go, and a button says it again. The Sound button turns it off.

## 2026-12-26 (Post Island says what was in the way)

**After a miss, the message names what she hit and says where the parcel goes** (branch `claude/what-was-in-the-way`).
Asked: say which obstacle was in the way, and remind of the target, the red doormat.

- `web/src/games/post-island/rules.ts`: a bump records the tile it was against (`hit`).
- `web/src/games/post-island/PostIslandView.tsx`: a tree, a house, a log, a shut gate, the edge of the island or the water, then "The parcel goes to the red doormat." What to do names the red doormat too.

## 2026-12-26 (Post Island: changing the cards)

**A picked card is replaced by the next direction, and pressing it again takes it off** (branch `claude/card-strip`).
Asked: Take off should remove the last card if none is picked; a new direction should replace a picked card; a dashed box at the end for adding; a picked card shows a cross on hover and goes when pressed again.

- `web/src/games/post-island/PostIslandView.tsx`: all four. The dashed box is picked whenever no card is. On a touch screen the cross always shows on the picked card. Backspace does the same as Take off. A card goes into the middle by adding it at the end and pressing Earlier.

## 2026-12-26 (Post Island starts with no cards laid)

**A delivery to plan starts with an empty strip** (branch `claude/empty-start`).
Asked: why a move to the right was already there on opening the game, which was confusing.

- `web/src/games/post-island/levels.json`: deliveries 1 and 8 no longer come with their first cards laid. Only the plan to mend (6) and the plan to predict (7) do, and both say so.

## 2026-12-26 (The Silly Theatre vertical slice)

**Added The Silly Theatre (`silly-theatre`), a quick 2D SVG puppet theatre driven by live `strata-taxonomy` world facts and `strata-etch` SVGs, regions, recolouring, and sounds** (branch `feat/silly-theatre`).
Aligned with `learning-research/games/` principles: quick 1–2 min goes, thin audience requests, spoken British instructions, no gimmicky rewards/confetti/leaderboards, fading word decks, and honest real-world facts inspection.

- `src/strata_game/server/app.py`, `tests/unit/test_server.py`, `web/openapi.json`, `web/src/api.generated.ts`: added `GET /api/etch/v1/pictures/{name}/meta`, forwarded optional `colour=` on `GET /api/etch/v1/pictures/{name}`, and added `GET /api/taxonomy/v1/colouring`.
- `web/src/api.ts`: added `colour` param on `etchPictureUrl`, plus `etchPictureMetaUrl`, `etchBestSoundUrl`, and `taxonomyColouringUrl`.
- `web/src/games/world.ts`: extended `WorldFacts` with optional `wear_slot`, `actions`, `usual_colours`, `material_family`, and `density_kg_m3`, and enriched built-in fallback concepts for offline/test play.
- **new** `web/src/games/silly-theatre/{vocab,parser,requests,assets,director,PuppetStage,SillyTheatreView,index}`: ~44-word starter cast, forgiving clause parser, 10 progressive audience requests (Act 1 starts without `.` to demonstrate looping; Act 10 is an unpractised rainy-day check), live Etch `regions` anchor rendering + `?colour=` repaint, Taxonomy-driven scale/mass/affordance/action/colouring/punctuation/connector rules (`because` plays cause before effect, `but` interrupts, missing `.` loops with `"No full stop!"`), rewindable `sequence()`/`createPlayhead` stage timeline, Web Speech `en-GB` read-aloud, and optional Real-world facts drawer.
- `web/src/games/registry.ts`, `web/src/mocks/handlers.ts`, `web/stories/play.stories.tsx`: registered `silly-theatre`, added MSW handlers for picture meta and colouring, and added `SillyTheatreRequests` / `SillyTheatrePhone` stories.
- **new** `web/tests/unit/silly-theatre.test.ts`, **new** `web/tests/integration/SillyTheatre.test.tsx`; updated `README.md`, `AGENTS.md`, `docs/overview.md`, and visual baselines.

## 2026-12-26 (Post Island's houses are whole)

**A house in front of its doormat is a see-through frame, not a squashed house** (branch `claude/whole-houses`).
Asked: why a house was flat. It had been pressed down to a quarter of its height to show the mat behind it. Then: perhaps a wireframe house if the mat is behind it.

- `web/src/games/post-island/scene.ts`: such a house is drawn as its edges at full size, with the doorway in the colour of its mat and its flag on the ground, clear of the mat. Other flags sit a little lower, so none floats above a cottage.

## 2026-12-26 (levels, runs, scores and progress for every game)

**What Post Island's postbag needed is now shared, so the next game with levels only makes its puzzles and draws them** (branch `claude/shared-runs`).
Asked: make as much as possible reusable in strata-game: scoring, progress, difficulties, players.

- **new** `src/strata_game/ladders.py`: a game with levels adds a `Ladder` (their names and how to make a puzzle).
- **new** `src/strata_game/runs.py`: a run of five puzzles, the score from 0 to 1, the next level, and bringing back a missed level soon and then later. A player's level and progress are worked out from the log of runs, so nothing is stored twice.
- `src/strata_game/models.py`, **new** `migrations/20261226_0398199b7a6e_runs_of_puzzles.py`: `game_runs` and `run_puzzles`. `profiles.py`: removing a player removes their runs. `system.py`: a count of runs.
- `server/app.py`: `POST /api/games/{slug}/runs`, `GET /api/runs/{id}`, `PUT /api/runs/{id}/puzzles/{position}`, `GET /api/profiles/{id}/progress`. These replace `/api/post-island/runs/{level}`, which was never released.
- **new** `web/src/runs/`: `useRun` (start one, and go on with it after a reload), `Round` (puzzles one after another, tries, how many done) and `RunRound` (a run from the server with Easier, Harder and New set).
- `web/src/games/post-island/PostIslandView.tsx`: uses them for both the first ten and the postbag; `?run=<id>` replaces `?bag=`. Games are given `playerId`.
- `web/src/screens/{ShelfScreen,SystemScreen}.tsx`: how far the player has got in each game, and the count of runs.
- **new** `tests/unit/test_runs.py`; more in `web/tests/integration/{PostIsland,ShelfScreen}.test.tsx`.

## 2026-12-26 (Remove BoingBox and Physics Playground 2D as games)

**Removed sandbox demos as registered games while keeping shared helpers and polishing `shapes-atlas.ts`** (branch `chore/remove-sandbox-games`).
Asked: remove BoingBox and Physics Playground 2D as games (keep useful common code) so `strata-game` focuses on structured games with clear objectives, story, and progression.

- Removed `web/src/games/boing-box/`, `web/src/games/playground-2d/`, `web/tests/unit/{boing-box,playground2d}.test.ts`, `web/tests/integration/Playground2D.test.tsx`, and the obsolete `screens-play--web-gpu-fallback`, `screens-play--playground-2-d-fallback`, and `screens-play--phone` visual baselines.
- Kept `web/src/games/world.ts` (`web/tests/unit/world.test.ts`), `web/src/engine/`, host storage/profiles/scores, and the Etch and Taxonomy proxies.
- `web/src/games/shapes-atlas.ts`, `web/tests/unit/shapes-atlas.test.ts`: kept and upgraded with `{ willReadFrequently: true }` on Canvas2D, `512×256` padded layout (`96×96` frames with `32px` gaps eliminating `IGX-1102` bleed warnings), 4px extruded `solid`, and `setSpriteColor()` so stationary sprites flag dirty for GPU re-upload.
- `web/src/games/registry.ts`, `web/src/screens/ShelfScreen.tsx`, `web/src/mocks/fixtures.ts`: moved `AVATAR_CHOICES` to `registry.ts`, left `post-island` as the registered game, made Shelf score queries/labels generic against `GAMES[0]`, and updated mock scores to `post-island`.
- `web/package.json`, `web/package-lock.json`: removed unused `@ignifx/input`, `@ignifx/particles`, `@ignifx/particles-2d`, and `@ignifx/physics-2d`.
- `web/tests/unit/engine.test.ts`: removed the legacy allowlist so every game directory must go through `web/src/engine/`.
- `web/tests/integration/{ShelfScreen,PlayScreen}.test.tsx`, `web/tests/unit/logic.test.ts`, `web/stories/{play.stories.tsx,introduction.mdx}`, `src/strata_game/server/landing.html`, `AGENTS.md`, `README.md`, `docs/overview.md`: updated for Post Island and removed BoingBox/Playground 2D references; rewrote `PlayScreen.test.tsx` to cover real `post-island` lookup/loading alongside deterministic `onFinishRun` score-submission tests, and added an `etchBaseUrl()` assertion in `web/tests/unit/logic.test.ts`.

## 2026-12-26 (Post Island makes its own maps)

**A map maker for Post Island: twelve levels, five fresh maps in a bag, and three new things on the island** (branch `claude/post-island-maps`).
Asked: a level generator, thinking about what makes a map harder (obstacles, size, a jump, switches), using the annealing in strata-python.

- **new** `src/strata_game/post_island.py`: each level is a recipe (size, cards, plan length, turns, detour, clutter, how many right answers). `anneal_state` changes a map until it fits; a solver finds every shortest plan, so each map is known to be possible and to need its new thing.
- `GET /api/post-island/runs/{level}?seed=`: four maps at the level and one from the level below to end on. The same seed gives the same maps. `web/openapi.json`, `web/src/api.generated.ts`.
- `web/src/games/post-island/`: a jump card (two squares, over water or a log), logs, and a button that opens every gate. `PostIslandView.tsx` has the first ten or a "Postbag" (`?bag=<level>-<seed>`), with Easier, Harder and New bag.
- **new** `web/src/mocks/post-island-runs.json`, written by **new** `tests/utils/post_island_runs.py`: maps and plans that hold the Python rules and the browser's to the same answers.
- **new** `tests/unit/test_post_island.py`; more in `web/tests/{unit/post-island.test.ts,integration/PostIsland.test.tsx}`; one new story, and Post Island's baselines changed (the new switch in its heading, wider cards).

## 2026-12-26 (BoingBox & Playground 2D visuals, SVG sprites, and layout)

**Fixed black canvas, white-backed sprites, invisible arena/particles, blocked drops, and scrollbars** (branch `feat/boing-box-visuals-and-layout`).
Asked: fix the black background, non-transparent white-backed assets, unclear falling-on-click gameplay, and scrollbar, using crisp client-rasterized SVGs for scaling and rotation.

- `pyproject.toml`, `uv.lock`: upgraded `strata-python[db]>=1.6.0,<2` for shared `strip_svg_background`.
- `src/strata_game/server/app.py`, `tests/unit/test_server.py`, `web/openapi.json`, `web/src/api.generated.ts`: added `background: Literal["white", "transparent"] = "transparent"` on `/api/etch/v1/pictures/{name}` and stripped full-canvas background `<rect>` elements on transparent SVG responses so assets are transparent immediately even before live `strata-etch` refreshes.
- `web/package.json`, `web/package-lock.json`: upgraded `strata-react` to `^3.17.0` (`IgnifxStage` `absolute inset-0` canvas + SVG sprite rasterization in `createEtchFetch`).
- `web/src/api.ts`, `web/src/mocks/handlers.ts`, `web/tests/unit/logic.test.ts`: switched `etchPictureUrl` to native transparent SVG (`?format=svg&background=transparent`) for crisp DOM UI thumbnails; updated MSW picture mock to serve SVG when `format=svg`.
- **new** `web/src/games/shapes-atlas.ts`, **new** `web/tests/unit/shapes-atlas.test.ts`: procedural 2D shapes & FX atlas (`star`, `solid`, `rounded`, `ring`, `dot`, `dash`), `wrapShapesFetch`, `isDarkTheme`, `stageClearColor`, and `shapeScale`.
- `web/src/games/boing-box/{simulation.ts,BoingBoxView.tsx}`: warm light/dark `rendering.clearColor`, visible wooden toybox interior/walls/floor, dashed overflow line (turns coral as stack rises), vertical aim-drop dots, pulsing pair-match glow rings, working `ParticleSystem2D` star bursts (`atlas` wired), guaranteed matching starter pair, merge callout banner, Lucide `ArrowRight` evolution strip with active/unlocked states, always-drop primary click (right-click wiggles) + keyboard aim/drop, DPR-accurate `tierSpriteSize` (256px/512px), and viewport-locked `h-dvh overflow-hidden` layout with floating `Grown-ups` overlay.
- `web/src/games/playground-2d/{simulation.ts,Playground2DView.tsx}`: warm light/dark `rendering.clearColor`, visible walls/box/ramp/seesaw sprites synced with physics, DPR-scaled `pickAt`, and zero-scrollbar `h-dvh overflow-hidden` layout.
- Updated `web/tests/unit/{boing-box,playground2d}.test.ts`, `web/tests/integration/{PlayScreen,Playground2D}.test.tsx`, and visual baselines.

## 2026-12-26 (Post Island gets Etch's models and sounds)

**Post Island uses Etch's houses, trees, duck and parcel, its own robot Tuppence, and seven sounds** (branch `claude/post-island-assets`).
Asked: see whether Etch has suitable models, or add some, and the same with sounds.

- **new** `web/src/games/post-island/assets.ts`: what the game uses, by Etch number, so it keeps the look it was tested with. Tuppence (5336) and the sounds (66 to 72) were made or found for this game.
- `web/src/engine/block-scene.ts`: `scene.model(url, { instead })` shows a `.glb` when it has loaded. If it cannot be had (Etch is down, or nobody has approved it yet) the plain shapes stand in, so the game always works.
- **new** `web/src/engine/sounds.ts`: `useSounds` loads short sounds ahead and plays them; one that is missing is silence. Browsers allow sound only after a tap, and laying a card is one.
- `web/src/engine/timeline.ts`: a clip can carry `cues`, passed once as it plays. Rewinding passes none, so it is silent.
- `web/src/games/post-island/{scene.ts,story.ts,PostIslandView.tsx}`: houses face their doormats, a parcel is left on the mat, a sound for each move and ending, a button that turns sound off.
- `src/strata_game/server/app.py`: `/api/etch/v1/instances/{id}/model.glb` and `/api/etch/v1/sounds/{id}.wav`; `web/openapi.json`, `web/src/api.generated.ts` and `web/src/api.ts` to match.
- Tests for each, with **new** `web/tests/utils/audio.ts`; the mocks serve no models, so stories show the stand-ins.

## 2026-12-26 (Post Island trial and the engine doorway)

**Added Game #3, Post Island, as an early trial in plain blocks, and `web/src/engine/`, the one way new games reach the engine** (branch `claude/post-island-trial`).
Asked: all games live in `strata-game` so they can share code, and it gradually grows to replace ignifx. This is the smallest version of the first 3D game that shows whether it is fun.

- **new** `web/src/engine/`: `EngineStage`, `openBlockScene` (plain 3D shapes, shadows, a camera that keeps the floor in view at any canvas shape) and `sequence` / `createPlayhead` (each moment is worked out from the time alone, so rewinding shows an earlier time and undoes nothing).
- **new** `web/src/games/post-island/`: ten maps (seven with pointing cards, three with turning cards; one plan to mend and one to predict), the card strip, Go, a rewind bar, and jumping to a card's own moment.
- **new** `web/tests/unit/{engine,post-island}.test.ts`, `web/tests/integration/PostIsland.test.tsx`, two stories. The engine test fails if a new game imports `@ignifx/*`.
- `AGENTS.md`: every asset lives in strata-etch, a game commits none, and facts about things come from strata-taxonomy's world model.
- Not in the trial: a voice, help steps, saved progress, real models.
- Known: in `npm run dev`, 3D and 2D games can fail to start with "context is not configured". React's development double mount opens two apps on one canvas inside `IgnifxStage` (`strata-react`), and closing the first breaks the second. A built app is not affected.

## 2026-12-26 (Etch picture proxy URL and Postgres schema)

**Fix Etch picture proxy URL and Postgres schema identifier** (branch `fix/etch-picture-proxy-and-db-schema`).
Asked: fix sprite loading against live `strata-etch` and align database schema config so `strata-db new-app` can provision Postgres.

- `src/strata_game/server/app.py`, `tests/unit/test_server.py`, `web/openapi.json`, `web/src/api.generated.ts`: changed `/api/etch/v1/pictures/{name}.png` to `/api/etch/v1/pictures/{name}` with `format: Literal["png", "svg"] = "png"`, stripping an optional legacy `.png` suffix so both `strata-react@3.15.0` and newer callers resolve cleanly against live Etch's `/api/v1/pictures/{name}?format=png`.
- `web/src/api.ts`, `web/tests/unit/logic.test.ts`: `etchPictureUrl` now requests `/api/etch/v1/pictures/{name}?format=png&size=...`.
- `src/strata_game/strata-db.toml`, `src/strata_game/db.py`, `AGENTS.md`, `docs/deploying.md`, `deploy/app.service`: changed `app = "strata-game"` to `app = "game"` (hyphens are disallowed by `strata-db new-app`) and aligned database env var docs to `GAME_DATABASE_URL`.

## 2026-12-26 (port 8381, Taxonomy/Etch proxies, and Physics Playground 2D)

**Allocated port `8381`, added live `strata-taxonomy` and Etch browse/model proxies, and added Game #2: Physics Playground 2D** (branch `feat/playground-2d`).
Asked: move `strata-game` off `strata-taxonomy`'s port (`8378`), expose live world-model and asset routes, overlay Taxonomy sound actions in BoingBox, and build a 2D Rapier physics playground driven by Taxonomy world facts.

- Updated default port from `8378` to `8381` in `src/strata_game/server/app.py`, `src/strata_game/cli.py`, `deploy/app.service`, `web/vite.config.ts`, `AGENTS.md`, `README.md`, and `tests/unit/test_server.py`.
- `src/strata_game/settings.py`: added operator-only `GAME_TAXONOMY_URL` (`taxonomy_url()`, default `http://127.0.0.1:8378`).
- `src/strata_game/etch_proxy.py`: generalized `fetch_upstream()` with `base_url`, `pass_headers`, and `service_name` so Etch and Taxonomy share one safe read-only proxy.
- `src/strata_game/server/app.py`: added `/api/taxonomy/v1/*` (`concepts`, `concepts/version`, `concepts/{concept_id}`, `find`, `pronunciations`) and Etch approved browse & 3D model routes (`/api/etch/v1/pictures`, `/api/etch/v1/models`, `/api/etch/v1/models/{name}/{meta,model.glb,still.png}`). Regenerated `web/openapi.json` and `web/src/api.generated.ts`.
- **new** `web/src/games/world.ts`: `WorldConcept` / `WorldFacts` client with fallback catalog, `loadWorldCatalog()`, `computeBodySpec()`, `soundActionFor()`, `formatMass()`, and `formatSize()`.
- `web/src/games/boing-box/{packs.ts,simulation.ts,BoingBoxView.tsx}`: added `resolvePackWithWorld()` and non-blocking live Taxonomy sound overlay via `packOverride`.
- **new** `web/src/games/playground-2d/{modes.ts,simulation.ts,Playground2DView.tsx,index.ts}`: Rapier 2D physics playground with Toybox/Real scale, Earth/Moon/Float gravity, Desk & box / Animals / Empty presets, hollow box / ramp / seesaw props, grab-and-fling, Etch sprites/sounds, live World Inspector, and British English spatial-relation sentences (`inside`, `on_top`, `touching`, `on_floor`).
- `web/src/games/registry.ts`, `web/src/screens/ShelfScreen.tsx`, `web/src/api.ts`, `web/src/mocks/handlers.ts`, `web/stories/play.stories.tsx`: registered `playground-2d` with `launchActions` while keeping a single filled primary button on the Shelf.
- Updated `docs/overview.md`, `docs/deploying.md`, `tests/unit/test_settings.py`, `tests/unit/test_server.py`, `web/tests/integration/ShelfScreen.test.tsx`; **new** `web/tests/unit/world.test.ts`, `web/tests/unit/playground2d.test.ts`, `web/tests/integration/Playground2D.test.tsx`; updated visual baselines.

## 2026-12-26

**Initial `strata-game` host app and Game #1: BoingBox** (branch `feat/host-and-boing-box`).
Asked: turn the `python-app-template` copy into an internal arcade hosting lazy-loaded WebGPU games built on `ignifx`, `strata-etch` (`child-vivid` sprites and per-action sounds), and `strata-react/game`, starting with **BoingBox** (`boing-box`, 2D physics drop-bounce-merge targeting age ~4 with multiple modes).

- Renamed `src/app/` → `src/strata_game/`, `app` / `app.cmd` → `game` / `game.cmd`, updated `pyproject.toml`, `strata-db.toml`, default port `8378`, `README.md`, and `docs/overview.md`.
- **new** `src/strata_game/migrations/20261226_4efbe76c7996_game_host_tables.py`, `src/strata_game/{models,profiles,storage,scores,etch_proxy}.py`: privacy-safe player profiles (nickname + Etch avatar slug), REST storage matching `createHttpStorageBackend` (JSON + base64 binary envelopes), family scores/leaderboards, and safe read-only `/api/etch/v1/*` proxy.
- `src/strata_game/{settings,db,system,cli,server/app}.py`, `web/openapi.json`, `web/src/api.generated.ts`: `etch_url` / `default_look` settings, `profiles` / `scores` CLI commands, and generated OpenAPI contract.
- **new** `web/src/games/registry.ts`, **new** `web/src/games/boing-box/{packs,modes,simulation,BoingBoxView,index}.ts(x)`: Animals (12 tiers) and Fruit (10 tiers) packs, 4 modes (`little`, `toybox`, `classic`, `bouncy`), bare `child-vivid` sprites, Rapier 2D physics, squash-and-stretch tweens (`quadOut`), `@ignifx/particles-2d` sparkles, Etch per-animal sounds with WebAudio fallback, and headless simulation tests.
- **new** `web/src/screens/{ShelfScreen,PlayScreen}.tsx`, updated `Layout.tsx`, `routes.tsx`, `SystemScreen.tsx`, `SettingsScreen.tsx`, `NotFoundScreen.tsx` (`Go to games`), `api.ts`, `mocks/` (mirroring reversible `~` storage segment decoding), `stories/`, `tests/` (removed stale template baselines), `strata-visual.config.ts`, `web/.npmrc`, `web/package.json` (`strata-react@^3.15.0`, `@ignifx/*@^0.22.0`), `web/vite.config.ts`.
- Added reversible `~` URL segment decoding (`storage.decode_segment` in `src/strata_game/storage.py` and `src/strata_game/server/app.py`) matching `strata-react/game` so dot-only keys (`.`, `..`) round-trip cleanly, with unit and HTTP round-trip tests in `tests/unit/{test_domain,test_server}.py`.
- Fixed `CircleCollider2D` radius scaling in `web/src/games/boing-box/simulation.ts` (`radius: 0.88` unit-relative to `localScale2D = tier.radius`), passed `physics2d.gravity` through `createApp` `settings`, cleaned up `DataTable` props and player button accessible name in `ShelfScreen.tsx`, removed nested `<p>` in `PlayScreen.tsx`, and added full web test/visual coverage (100% statements/branches/functions/lines, 60 light/dark baselines).
- Replaced remaining template references in `AGENTS.md`, `.github/workflows/ci.yml`, `.gitignore` (`src/strata_game/server/static/`), `deploy/app.service`, and `docs/deploying.md`.
- Addressed CodeRabbit review findings: made `GAME_ETCH_URL` operator-only environment config in `src/strata_game/settings.py` (removing `etch_url` from browser-writable `/api/settings` and `SettingsScreen.tsx`), aligned SQLite/Postgres docs and service unit to `~/.game/game.db` and `STRATA_GAME_DATABASE_URL` (`AGENTS.md`, `docs/deploying.md`, `deploy/app.service`, `src/strata_game/db.py`), fixed `game.cmd` trailing backslash quoting, checked `args.add is not None` in `src/strata_game/cli.py`, quoted picture names and handled error-body read timeouts/closing in `src/strata_game/{server/app,etch_proxy}.py`, preserved storage namespace whitespace and handled concurrent first-write `IntegrityError` in `src/strata_game/storage.py`, cleared profile storage on mock delete in `web/src/mocks/handlers.ts`, omitted hardcoded `look` in `etchPictureUrl` (`web/src/api.ts`) while passing server `default_look` into `BoingBoxView`, used `Object.hasOwn` / snapshot matching / camera aspect-ratio pointer mapping / post-game-over merge guard / load-gated coalesced best-score saves in `web/src/games/boing-box/{BoingBoxView.tsx,simulation.ts}`, keyed `PlayScreen` sessions, preserved valid `?player=` on exit, added failed score retry/dismiss UI in `web/src/screens/PlayScreen.tsx`, and disabled launch buttons while profiles load in `web/src/screens/ShelfScreen.tsx`.

## 2026-12-24: Python 3.13 or later

- `requires-python`, `uv.lock` and the lint and type-check targets now say 3.13, the version CI and the deployments already run.

## 2026-12-24: one CI job per PR

- `.github/workflows/ci.yml` **new** replaces `unit.yml` and `integration.yml`: one Linux job with parallel steps.
- `.github/workflows/extended.yml` **new** replaces `macos.yml`: macOS and Windows, which nothing waits for.

## 2026-12-23

**macOS CI runs in its own workflow, so nothing waits for it**
Asked: still see real macOS failures, without waiting for runners that are slow to start.

- **new** `.github/workflows/macos.yml`: the macOS jobs, moved as they were.
- The other workflows no longer have macOS in their matrices; docs that describe CI say so.

## 2026-12-20

**Every dependency current: strata-python 1.0, strata-react 2.7, the System screen on `SystemPanel` (branch `claude/project-thread-8dbn9d`)**
Jonathan asked for the latest of every dependency and for the template to adopt what strata-python and strata-react have added since 2026-11-26. strata-python went 0.2.7 to 1.0.13 and strata-react 1.3.3 to 2.7.3; none of the breaking lines in strata-python's changelog (effects, stories, scores) touch the template, and strata-react's `UPGRADING.md` lists nothing the template used, so the move was the version bump and a refreshed lockfile.

- `pyproject.toml`, `uv.lock`, `AGENTS.md`: `strata-python[db]>=1.0.13,<2` (the cap is the next major now that it is 1.x); the lock also moves fastapi, starlette, uvicorn, sqlalchemy, httpx, ruff, ty 1.4, coverage, hypothesis and diff-cover.
- `web/package.json`, `web/package-lock.json`: `strata-react ^2.7.3`, `typescript7` ~7.1, the lock regenerated so every caret range sits on its newest release. Held back on purpose: `vite-plus` 1.8.0 / `vitest` 5.1.1 (the pins strata-react itself uses; 1.9 and later need vitest 5.1.2 and `npm install` failed on that pair here, so try it on Node 26), `msw-storybook-addon` pinned at 3.0.3 (3.0.4 declares a peer of msw ^2 while the template is on msw 3), `playwright` 1.65.1 (the Chromium the baselines are written with), Storybook at 10 (strata-react is on 10; 11 is out).
- `web/src/screens/SystemScreen.tsx`: **changed** to strata-react's `SystemPanel` (server, folders with their disk, `facts` for the greetings count) read through `usePoll` with a `PauseButton`, instead of the hand-written Data disk and Running sections; the finding, the `CompositionBar` and the link cards stay. The stale notice now comes from the panel, and "Not answering" lives only in the finding.
- `web/strata-visual.config.ts`: the clock is frozen (`time`), because `SystemPanel` prints the uptime from the current time and the System shots then differed on every run (found when the baselines workflow's own check failed).
- `web/tests/integration/SystemScreen.test.tsx`: the meter is named by the panel (`home folder disk space used`); the Answering and unread-disk assertions follow the new screen.
- `web/tests/integration/SystemScreen.test.tsx`, `pyproject.toml`: a test with fake timers that the poll reads each minute, stops while paused and reads at once on resume, and the strata-python comment now says a major release is what may break (an automated review's two findings).
- Checked: `scripts/check` (24 unit tests, 100%), `pytest tests/integration` (9), `app openapi --check`, web `lint`, `typecheck`, `api-types:check`, `test:coverage:gate` (41 tests, 100%), `test:integration`, `build`, `build-storybook`. Not done: `test:visual --update`. This sandbox has Chromium 158, the baselines are 159, and 54 shots differ by under 0.2% of pixels (glyph edges, checkboxes) plus the System screen's new layout; run the manual `update-visual-baselines.yml` workflow on this branch so they are written on the CI runner.

## 2026-11-26

**Web toolchain on Vite+ (branch `claude/project-thread-wu2cpj`)**
Jonathan asked whether the template used the full VoidZero stack and then to adopt Vite+ to standardise; strata-react did the same in jburnhams/strata-react#394. The template already had Vite 8, Vitest 5 and Oxlint; Biome did the formatting and the general linting. Dependencies: `vite-plus` added; `@biomejs/biome`, `oxlint` and `oxlint-tsgolint` removed (Vite+ brings Oxlint and its type-aware backend, and Oxfmt does the formatting).

- `web/package.json`: scripts call `vp` (`vp dev`, `vp build`, `vp test`), `lint` is `vp check --deny-warnings`, `format` is `vp fmt`. `vite` and `vitest` are `overrides` pointing at Vite+'s builds, and `vite-plus` is overridden to itself, because Storybook's optional peer `vite-plus ^0.1.15 || ^0.2.0` otherwise pulls in 0.2.9 and `vp migrate` then downgrades Vite and Vitest.
- `web/vite.config.ts`: new `fmt` block (single quotes, no semicolons, width 140, the style the code already had) and `lint` block (the type-aware rules from the old `.oxlintrc.json`, plus Oxlint's default correctness rules, which Biome used to cover in part). `web/biome.json` and `web/.oxlintrc.json` deleted. Not carried over: Biome's own lint rules (accessibility and style rules among them); Strata's components carry the accessibility behaviour.
- `web/tests/**`, `web/vitest*.config.ts`: imports of `vitest` rewritten to `vite-plus/test`; Oxfmt reformatted a few test files that Biome had formatted slightly differently. `web/.gitignore` **new** (`.vitest/`).
- `.github/workflows/unit.yml`, `README.md`, `AGENTS.md`, `docs/overview.md`: wording for the new lint and format commands.
- Checked: `npm run lint`, `typecheck`, `test:coverage:gate` (100% on every measure), `build`, and `test:visual` (78 of 78 shots match). `scripts/check` (lockfile, ruff, pyright, ty, 24 unit tests at 100% coverage): all passed.

## 2026-11-23

**strata-python 0.2.7: the system and page types come from the schema (branch `claude/project-thread-61o806`)**
Jonathan asked for the template to take the strata-python release that fixed the two issues found in the move above (strata-python#45, #46), so the web app no longer writes those types by hand.

- `pyproject.toml`, `uv.lock`: `strata-python[db]>=0.2.7,<0.3`.
- `src/app/server/app.py`: the `extra` callable returns `AppNumbers` and is annotated so, so `/api/system` is `PythonAppTemplateSystemInfo` in the schema with `greetings` and `home_bytes`.
- `web/openapi.json`, `web/src/api.generated.ts`: regenerated; `Page.next`, `Page.total`, `Folder.free_bytes`/`total_bytes` and `SystemInfo.commit` are required (sent, possibly null).
- `web/src/api.ts`: `SystemStatus` is `Schema<'PythonAppTemplateSystemInfo'>`, no hand-written fields.
- `web/src/screens/LogScreen.tsx`: the `page.next ?? null` fill-in is gone.
- `web/src/mocks/handlers.ts`, `web/tests/unit/logic.test.ts`: mock pages send `total: null` as the server does; a folder fixture names its unread disk fields.

**Latest strata-python and strata-react, every dependency current, the template as the example app (branch `claude/project-thread-61o806`)**
Jonathan asked for the template to use the latest strata-python and strata-react, for every other dependency to be at its latest, and for it to adopt the working practices that make it a good starting point for new apps. That meant taking strata-python from PyPI rather than a git source, keeping the sample's greetings in a database through `strata_python.db`, typing the API end to end, and moving the web tooling onto leaflet-node's stack (Biome + oxlint). Correction: the earlier rule that the template ships no database is superseded; greetings now live in SQLite (or Postgres) and `data_dir` is gone.

- `pyproject.toml`, `uv.lock`: `strata-python[db]>=0.2.6,<0.3` from PyPI, dev group `strata-python[dev]` plus hypothesis and diff-cover; lock upgraded; `[tool.strata-db]`; pytest `--import-mode=importlib` so both suites run together.
- `.github/dependabot.yml`: grouped uv, npm and Actions updates. `.github/workflows/upgrade-strata-python.yml`: removed (Dependabot does it).
- `src/app/strata-db.toml`, `src/app/models.py`, `src/app/db.py`, `src/app/migrations/`: **new**; the greetings table, its first revision, and where the records are (`STRATA_DB_URL`/`APP_DATABASE_URL`, else `~/.app/app.db`).
- `src/app/settings.py`: `greeting` and `style` (`choices`); `data_dir` removed.
- `src/app/greet.py`: `ApiModel` contracts (`Greeting`, `Sent`, `Cleared`), database reads and writes, a cursor-paged `Page[Sent]`; times read back from Postgres answered in UTC.
- `src/app/system.py`: the app's own numbers on the shared `/api/system`.
- `src/app/server/app.py`: `base_app(commit=)`, `add_error_handlers`, `add_database`, `add_system`; typed routes. `src/app/server/landing.html`: no data folder.
- `src/app/cli.py`: `hello --save` and `messages` through `db.session()`; `openapi [--check]`.
- `web/openapi.json`, `web/src/api.generated.ts`: **new**, generated (`uv run app openapi`, `npm run api-types`).
- `web/package.json`, `web/package-lock.json`: strata-react 1.3.3 and every dependency at its latest (React Router 8, MSW 3, Vitest 5, Storybook 10.6, Playwright 1.65.1); the TypeScript 6/7 split; `lint`, `format`, `api-types`, `api-types:check`. `web/biome.json`, `web/.oxlintrc.json`: **new**.
- `web/src/api.ts`, `web/src/main.tsx`, `web/src/screens/*`, `web/src/mocks/*`: `createTypedApi`, `appBase()`, `ButtonLink`, `useAsyncAction` field errors, `ChoiceGroup`, the system page from `/api/system`; mocks answer the new shapes (new `systemUnread` state).
- `web/stories/`, `web/tests/`, `web/strata-visual.config.ts`: React Aria roles, `expectOneFilledButton`, new disk-unread story; the selected state presses Space on the row checkboxes.
- `web/tests/visual/baselines/`: all 78 rewritten (React Aria controls, lucide 1.78, Chromium 159, the new system and settings screens).
- `tests/`: the plugin's `db_session`/`db_env`/`live_app` and `strata_python.testing` (`run_cli`, `run_module`, `assert_openapi_current`, the standard database tests) replace the app's own helpers; `tests/utils/fakes.py` removed.
- `.github/workflows/unit.yml`: `strata-db check`, `strata-public-check` on the tree and wheel, unit tests on Postgres, web lint and generated-types check. `update-visual-baselines.yml`: checkout v7.
- `README.md`, `AGENTS.md`, `docs/*`, `deploy/app.service`, `tests/**/README.md`, `web/tests/README.md`: describe the database, the typed API and the new commands; `APP_DATA` and `withBase()` references removed.

## 2026-11-09

**Regenerate visual baselines on the CI runner (branch `claude/project-thread-iw7199`)**
Jonathan wants every dependency kept current, including Dependabot's playwright and lucide-react bumps. Those change the Chromium or the icons behind every screenshot, and a laptop cannot reproduce the CI Chromium, so the baselines are now written by a manual workflow.

- `.github/workflows/update-visual-baselines.yml`: **new**; manual run on a chosen branch: `test:visual:update`, then `test:visual` to prove stability, then commits `web/tests/visual/baselines` to that branch.
- `AGENTS.md`: CI section mentions it.

**Move onto the strata-python library (branch `claude/project-thread-iw7199`)**
Jonathan asked for the shared server code to live in a `strata-python` project (like strata-react) so the template stops duplicating it, and for apps to track its latest. This replaces the template's own copies; behaviour is unchanged except where noted.

- `pyproject.toml`, `uv.lock`: depend on `strata-python` as a git source tracking `main` (the lock pins the commit); pytest options `strata_env_prefix`/`strata_tuning_vars` configure the library's plugin.
- `src/app/oslib.py`, `scripts/check.py`, `tests/utils/http_server.py`, `tests/unit/test_oslib.py`, `tests/unit/test_http_server.py`: **removed**, now `strata_python.oslib`, `strata-check` and the plugin's `http_server` fixture (the library tests them, with real processes and sockets).
- `src/app/settings.py`: declares the two settings with `strata_python.settings.Settings`; same files and `APP_*` variables. Corrections: a bad `data_dir` or blank greeting now raises ValueError from `save` (the API answers 400, as it did for a relative path), `~` in `data_dir` is expanded when saved, and a bad stored or environment value falls back to the default instead of crashing.
- `src/app/server/app.py`, `src/app/cli.py`: health, settings and page routes, `serve`, `doctor` and `set` come from the library; the app keeps its own routes and `hello`/`messages`.
- `tests/conftest.py`: hermetic environment, no-network guard and `http_server` fixture removed (plugin). The `fake_*` fixtures stay as last resorts.
- `scripts/check`, `.github/workflows/unit.yml`: run `strata-check`. `.github/workflows/upgrade-strata-python.yml` **new**: weekly lock upgrade that runs the gate and opens a PR.
- `AGENTS.md`, `README.md`: describe the library, the tracking-main rule and the upgrade workflow.

**Testing policy: real code over mocks (branch `claude/project-thread-iw7199`)**
Asked to steer tests away from mocks towards real HTTP, embedded databases and installed tools, and to make skipping deliberate.

- `AGENTS.md`: **new** Testing policy section (real by default; mocks only for true externals in quick many-case unit tests; install ffmpeg and the like instead of mocking; no silent skips, a skip is a marker with a reason and a switch; machine-heavy tests are marked and run where the machine is).
- `tests/utils/http_server.py`, `tests/unit/test_http_server.py`: **new**. A real loopback HTTP server scripted per test (`http_server` fixture in `tests/conftest.py`); a request no route answers fails the test at teardown.
- `tests/utils/fakes.py`: docstring marks the doubles as a last resort. `tests/README.md`: layout notes point to the policy.
- `pyproject.toml`: ruff `TID` rules selected, `pytest.importorskip` banned with the reason.

**AGENTS.md reorganised as the basis for apps made from the template (branch `claude/project-thread-iw7199`)**
Asked to make the agent instructions suitable as the starting point for future apps, and to point database work at the shared database project.

- `AGENTS.md`: regrouped into rules for every change (run `scripts/check`, changelog and docs in the same commit, comment the why, no secrets or machine-specific details, strict types, tests, report what was run), layout, Python tooling, tests, web, CI and a closing checklist. Says which parts to keep unchanged in a derived app. Content of the earlier bullets is kept.
- `AGENTS.md`: **new** Database section. Apps use [jburnhams/database](https://github.com/jburnhams/database) (one shared database, one schema per app, models and migrations in the app repo, `dbtool check` in CI, never one database per app) and link its adoption guide rather than repeating it.

**Generic deployment notes and a systemd unit example (branch `claude/project-thread-iw7199`)**
A Docker image was dropped from the plan because apps are not deployed that way. These files are deliberately free of machine-specific details.

- `deploy/app.service`: **new**. Example systemd user unit running `uv run --locked --no-dev app serve`.
- `docs/deploying.md`: **new**. Build, install, run, reverse-proxy and how to keep a service file in step with the repo.
- `AGENTS.md`: points to them; the stale `setup_env` mention is gone (corrects the earlier line left behind by the uv change).

**Move the Python side to uv, typed strict, one gate (branch `claude/project-thread-iw7199`)**
Asked for an evaluation of this template against current best practice; the tooling gaps it found are closed here. Behaviour of the app is unchanged.

- `pyproject.toml`: now a real project (`[project]`, hatchling build, `app` console script, `[dependency-groups] dev`), with `--strict-markers --strict-config` for pytest, ruff rules `E,F,I,B,UP,SIM,RUF,C4,PT,S` at line length 120, and pyright strict.
- `uv.lock`, `.python-version`: **new**. Builds are reproducible; CI installs with `uv sync --locked`.
- `requirements.txt`, `requirements-test.txt`, `scripts/setup_env.sh`, `scripts/setup_env.ps1`: **removed**; `uv sync` replaces them. `app` and `app.cmd` stay as thin wrappers over `uv run app`.
- `scripts/check`, `scripts/check.py`: **new**. The one gate (lockfile, ruff lint and format, pyright, ty, unit tests with coverage) for git hooks, agents and CI.
- `src/app/`: fully annotated; `__version__` now reads the package metadata. `oslib.py` relaxes pyright for that one file because its Windows branches use APIs the Linux stubs lack. Formatting is `ruff format` (separate commit, no behaviour change).
- `tests/`: new `test_version.py` and a partial-settings test (coverage is 100% again); a few asserts split for ruff's PT018.
- `.github/workflows/unit.yml`, `integration.yml`: uv with cache; lint, format and types run once on Linux 3.13; weekly `uv audit`. `.github/dependabot.yml`: **new** (uv, npm, actions).
- README, AGENTS.md, test READMEs, docs: commands updated to uv and `scripts/check`.
- Not done yet: Dockerfile and systemd unit, copier conversion, release workflow (next phases).
