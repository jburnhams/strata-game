# The static edition on GitHub Pages

Some games are also published as plain files, so they can be played without a server. Only what is listed in
`web/src/static/games.ts` goes out: today Post Island, with its hand-made levels. A postbag, players and kept progress
need the server and are not in it.

## What makes it

| Part | Where |
| --- | --- |
| The site | `npm run build:pages` (`web/pages.html`, `web/src/static/`), built by `.github/workflows/pages.yml` on each push to `main` |
| What the games need | `web/publish.json`: model and sound numbers in Etch, and every line said aloud |
| Models, sounds, voice clips, card pictures | a release asset, pinned by `deploy/pages.json` |

Assets are not committed. The workflow downloads the pinned bundle, checks its hash and that it holds everything
`publish.json` lists, and unpacks it beside the site.

## Publishing a change

A change to code or levels goes out when it merges. After a change to the assets or to what a game says:

1. `UPDATE_PUBLISH=1 npm run test:unit` in `web/`, if `publish.json` is stale (a test says so).
2. For a new card picture, run `scripts/render_card.py` (its top says how).
3. `./game export --release`, on a machine with Etch, strata-models, `ffmpeg` and `gh`. It fetches the listed models and
   sounds, makes any missing voice clip, refuses a licence that is not open, uploads the bundle as a release and pins it.
4. Commit `deploy/pages.json` with the change.

The repository's Pages source must be set to "GitHub Actions" once.

To look at it before it goes out: `npm run build:pages`, then `tar -xzf ../out/pages-assets.tar.gz -C dist-pages` and
serve `dist-pages/` under `/strata-game/`.
