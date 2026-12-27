# The static edition

Some games are also published as plain files, so they can be played without a server. Only what is listed in
`web/src/static/games.ts` goes out: today Post Island, with its hand-made levels. A postbag, players and kept progress
need the server and are not in it.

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

1. If what the games use or say changed: `UPDATE_PUBLISH=1 npm run test:unit` in `web/` (a test says when), then
   `./game export --release` on a machine with Etch, strata-models, `ffmpeg` and `gh`, and commit `deploy/pages.json`.
   It refuses any asset without an open licence. For a new card picture, first run `scripts/render_card.py`.
2. From an up-to-date `main`: `STATIC_DOMAIN=<address> scripts/deploy-static`.

To look at it before it goes out: `npm run build:pages`, then `tar -xzf ../out/pages-assets.tar.gz -C dist-pages` and
serve `dist-pages/`.
