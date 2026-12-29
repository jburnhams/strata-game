# The static edition

Publishing stops if a game can say a line it has no clip for: `npm run test:voice` visits every level, and `game export` makes a clip for every listed line or fails.

The games are also published as plain files, so they can be played without a server. Only what is listed in
`web/src/static/games.ts` goes out: every game but Physics Playground and Market World, with their hand-made levels.
Surprise levels and players need the server and are not in it; what has been done is kept on the device.
`web/tests/unit/published.test.ts` fails when a published game draws something the list lacks.

## What makes it

| Part | Where |
| --- | --- |
| The site | `npm run build:pages` (`web/pages.html`, `web/src/static/`) |
| What the games need | `web/publish.json`: model and sound numbers in Etch, and every line said aloud |
| Models, sounds, voice clips, card pictures | a release asset, pinned by `deploy/pages.json` |

Assets are not committed. `scripts/deploy-static` downloads the pinned bundle, checks its hash and that it holds everything
`publish.json` lists, and unpacks it beside the site.

## Publishing a change

The host is Cloudflare: a Worker named `strata-games` that only serves files, on a custom domain that is given when
deploying and kept out of this repository. Nothing deploys by itself. After a change merges:

1. In the pull request that changes what the games use or say: `UPDATE_PUBLISH=1 npm run test:unit` in `web/` (a test
   fails until you do), and commit `web/publish.json`. A game's `asks` must be in Etch or the export stops; its `wants`
   go out only if Etch has them, for models not approved yet (a republish is needed once they are).
2. From the repository root, on a machine with Etch, strata-models, `ffmpeg` and `gh`: `./game export --release`, and
   commit `deploy/pages.json`. It refuses any asset without an open licence. Each game needs two
   files in `~/.game/cards/`: `<slug>.jpg` (1200 by 630), which the app also shows while a game loads, and `<slug>.mp4`,
   the short loop the shelf plays under a mouse. Both are ray-traced by
   `<python with bpy> scripts/render_card.py --game <slug> --font <heavy .ttf> --out ~/.game/cards/<slug>.jpg`, and the
   same again with `--animate` and `--out ~/.game/cards/<slug>.mp4` (needs `ffmpeg`).
   `--game` draws Post Island and Treasure Maze only. For any other game, screenshot it at home at 1200 by 630 for the
   `.jpg`, and cut a few silent seconds of a browser recording to 600 wide for the `.mp4`.
   For a game filmed in the browser, `<python with bpy> scripts/render_card.py --board "Potion Shop" --font <the same> --out board.png` renders the
   hanging title board alone, to lay over the frames.
3. From an up-to-date `main`: `STATIC_DOMAIN=<address> scripts/deploy-static`.

## Looking at it first

From the repository root:

```
cd web && npm run build:pages && cd ..
gh release download "$(jq -r .tag deploy/pages.json)" --dir /tmp/bundle
tar -xzf /tmp/bundle/pages-assets.tar.gz -C web/dist-pages
cd web && npx vp preview --outDir dist-pages
```

The preview server answers every route with the app. A plain file server would not for `/post-island` when it is
reloaded; Cloudflare serves `404.html`, which is the same page.

## Slow connections and weak devices

`web/src/engine/quality.ts` picks how much to draw (in full unless the device or its connection is weak, or it is seen to be slow); add `?quality=low` or `?quality=high` to an address to try either.
Cloudflare compresses by content type and `model/gltf-binary` is not on its list, so `scripts/deploy-static` sends models
as `application/wasm`, which is. The engine does not read the type.
