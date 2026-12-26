# strata-game

Host app and arcade for internal Strata games built on [ignifx](https://github.com/astrum-forge/ignifx) (WebGPU), [strata-etch](https://github.com/jburnhams/strata-etch) (`child-vivid` sprites and per-action sounds), [strata-python](https://github.com/jburnhams/strata-python), and [strata-react](https://github.com/jburnhams/strata-react) (`strata-react/game`).

## First game: BoingBox

**BoingBox** (`boing-box`) is a 2D physics drop-bounce-merge game designed for young children (target age ~4) with 4 modes:

- **Little** (default, age ~4): 7 tiers, gentle gravity and bounce, aim guide, matching-pair glow, and forgiving bubble-wave rescue instead of game over.
- **Toybox**: free play with zero fail state, free friend picker, and box wiggle.
- **Classic**: 10 tiers, 3-second top line, and family leaderboard.
- **Bouncy**: lively high-bounce physics, no aim guide, and family leaderboard.

Packs: **Animals** (`mouse → frog → duck → cat → dog → pig → sheep → cow → lion → bear → elephant → whale`) and **Fruit** (`cherry → strawberry → grape → lemon → pear → peach → apple → coconut → pineapple → watermelon`).

Sprites and per-action sounds load through `/api/etch` (proxying `GAME_ETCH_URL`, default `http://127.0.0.1:8376`, look `child-vivid`), with graceful WebAudio synth fallback tones when an Etch sound is not yet approved.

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

## Checks

```bash
./scripts/check
uv run strata-db check
uv run pytest tests/unit --pg -n auto
uv run pytest tests/integration -n auto
cd web && npm run lint && npm run typecheck && npm run api-types:check && npm run test:coverage:gate && npm run test:visual
```
