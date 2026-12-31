# Implementation plan

**In one line**: the plan of work for the games, from steadying what exists to every game being a place in one town you can walk through.

**Status**: agreed in outline 2026-12-31. The owner answered decisions 1 to 6, 8, 9 and 11 to 13 that day; 7 and 10 are still open and are marked so at the end. Nothing in it is built unless an item says so. Tick an item here in the pull request that finishes it.

Seven games are playable and few people have played them. The order is: steady the ground, build an agent that play tests a game, use it to finish the seven one at a time, join them into one town, then build new games through the same pipeline, and grow the town only once the walk has been played. Specs are in learning-research (`games/`), the world's design is in [`world-plan.md`](./world-plan.md), and what each change did is in [`CHANGELOG.md`](../CHANGELOG.md).

## How to use it

- **One item, one pull request.** Start work by quoting the item number. The item's row is the brief.
- **Order.** Within a phase, items can run side by side unless the Needs column names another item. A phase starts when the gate before it is passed, except where a track may run early.
- **Decisions.** Each phase names the decisions it waits on, by their number in [Decisions](#decisions).
- **Repositories.** Most items land here. Others land in strata-agent (the reviewer), strata-etch (models), strata-taxonomy (facts and worlds), taxonomies (the world glossary) or learning-research (specs).
- **Sizes** are guesses in pull requests.

| Phase | Delivers | Gate | Size |
|---|---|---|---|
| 0. Steady the ground | Every go recorded, graphics faults fixed, machine checks in CI, engine trial | A few days of play shows per level, and no graphics fault is open | about 8 |
| 1. Text play on Post Island | The play interface, the game review, the shared shell, a calibration set | The review finds the agreed share of seeded faults, and the owner reads one review and says it was worth the time | about 9 |
| 2. Browser play and the page | The browser driver, screenshots, sittings, the reviews page, Potion Shop as second pilot | Calibrated again with picture faults, cost per game known | about 8 |
| 3. Finish the seven | Each game reviewed, mended, played by the owner and taken off draft. The engine moved off ignifx. | Per game: no open blocker or major, and the owner's yes | 4 to 8 a game |
| 4. One town, seven doors | Addresses and visits in Market Town, rooms drawn from the shared world, a walk between games | Move one sign in Taxonomy and see it in Cube Cakes, Turn the Day and on the walk | about 12 |
| 5. New games | Each new game taken from spec to shelf through the review, The Ferry first | The same shelf rule as phase 3 | 10 to 15 a game |
| 6. Grow StrataVille | The district, the clock, residents, deeper facts | Each step is played before the next starts. The phase itself is not in question. | open |

Three tracks can run beside the main line. Etch's model backlog (3.3, 3.4) can start now. The Taxonomy half of phase 4 (4.1 to 4.4) can start now, since it changes no game. The district layout (6.1) can start beside it, now that decision 12 is made. Phase 5's paper work (step 1 of each game) can start once phase 1's gate is passed.

## How an agent plays a game

Phases 1 and 2 build this, and every later phase relies on it.

- Each game moves the state of one go out of its view into a `play.ts` beside its `rules.ts`. The view and the agent both drive that one state machine, so they cannot disagree.
- A shared shell holds what every go has in common: start, try, help, finish, next. A game's view becomes the shell plus its own picture.
- The server offers one MCP interface for any game at `/mcp`: `list_games`, `how_to_play`, `list_levels`, `open_level`, `look`, `act`, `wait`, `help`, `screenshot`, `point`, `next`, `close`. `/mcp/review` adds `solution`.
- A level can be played by the rules alone, in words with no picture, or in a real browser through Playwright. Text play is cheap and runs first. Browser play is for what only a picture shows.
- The game review lives in strata-agent beside its round review: a reviewer that sees the solution, a blind player that does not, findings with a severity, and a calibration set of seeded faults that says how far to trust it.

## Phase 0: steady the ground

Waits on nothing. Decision 6, which 0.2 needed, is made.

| Item | Repository | Work | Done when | Needs |
|---|---|---|---|---|
| 0.1 | strata-game | Fix the two WebGPU errors in the fault log. Add a browser test that opens each game and fails on any console error. | The test passes for all seven, and the fault log shows neither error for three days. | |
| 0.2 | strata-game | Record every go: game, level, tries, whether helped, seconds, whether left early, with the game's and ladder's versions. One new table, and one page that shows tries per level. | A level played at home appears on the page. The public site still stores nothing. | |
| 0.3 | strata-game | `game check-levels [slug]`: one command that gathers the level and run checks done by hand today and adds the luck rate and the difficulty order. Run it in CI. | CI fails on a level that cannot be solved or that a guess can pass. | |
| 0.4 | strata-game | Send frame times to the fault log under its existing slow kind. | A scene made slow on purpose shows up in the log. | |
| 0.5 | strata-game | A report of what each game lacks against "finished": a lesson from Pip, help after a miss, a clip for every line, a layout that holds in a small window. | The report runs in CI and lists today's known gaps. Phase 3 empties it. | |
| 0.6 | strata-game | Own types at the engine doorway, so files outside `web/src/engine/` stop importing ignifx types. Then a one-day trial: one scene on our own layer over Babylon Lite. | No file outside `engine/` names ignifx. A short note says whether the trial scene matched, with the two screenshots. | |
| 0.7 | strata-game | Finish the move to the live lens blur in the games that still use the photographed one, or record which games keep which. | Each game's blur is a recorded choice. | |
| 0.8 | learning-research | Bring the specs up to date where they still say nothing is built. | Each spec's state matches the shelf. | |

## Phase 1: text play on Post Island

Decisions 2, 3, 5 and 9 are made, so this waits only on phase 0's items it names. Post Island goes first because it is the only game off draft and its solver names the quickest plan.

| Item | Repository | Work | Done when | Needs |
|---|---|---|---|---|
| 1.1 | strata-game | The `Playable` type in `web/src/play/`. Post Island's go moved out of its view into `play.ts`, with a play guide in words. | Post Island plays as before, and a unit test plays a level through `play.ts` with no view. | |
| 1.2 | strata-game | The shared shell for a go, taken out of Post Island's view. | Post Island's view is the shell plus its own picture. | 1.1 |
| 1.3 | strata-game | The Node helper that runs `play.ts` by the rules, and `src/strata_game/play.py`, which offers the tools at `/mcp` and, with `solution`, at `/mcp/review`. | An agent with only the MCP address finishes a Post Island level. | 1.1 |
| 1.4 | learning-research | The reviewer's guide: what a good level is, the shared rules as questions, what each severity means. | Read and agreed by the owner. | |
| 1.5 | strata-agent | The game review: the tools, the gate, findings, saved transcripts, and a `game-review <slug>` command with a cost limit. | A review of one chapter runs and saves its findings. | 1.3, 1.4 |
| 1.6 | strata-game | Pretend players in `check-levels`, starting with "a turn also moves". | A level that a known slip can pass is reported. | 0.3 |
| 1.7 | strata-agent | The calibration set, twenty seeded faults plus faults the owner has found by hand, and a `--calibrate` run. | The run reports the share found and the false alarms. | 1.5 |
| 1.8 | strata-agent | One full review of all 22 chapters. | The owner has read it. | 1.7 |

Proposed first targets, to change once the pilot shows what is possible: seven in ten seeded faults found, and no more than two false alarms in a review.

## Phase 2: browser play and the page

Waits on phase 1's gate.

| Item | Repository | Work | Done when | Needs |
|---|---|---|---|---|
| 2.1 | strata-game | The browser driver behind the same tools, through Playwright, with named controls in Post Island. | The same agent finishes a level in the browser. | |
| 2.2 | strata-game | `screenshot`, measured control sizes, the small-window pass, and console faults collected with the go. | A control made too small on purpose is reported. | 2.1 |
| 2.3 | strata-agent | Sittings with three pretend learners. | A sitting of ten levels saves its tries beside the review. | 2.1 |
| 2.4 | strata-agent | A Game reviews page: findings by severity, each opening its level with screenshots and transcript. | Phase 1's review is readable there. | |
| 2.5 | strata-game | Potion Shop onto `play.ts` and the shell. It keeps a scene open between levels and has a held pour, so it tests the contract beyond card games. | Potion Shop plays as before, and a text review and a browser review of it run. | 2.1 |
| 2.6 | strata-agent | Calibrate again with faults only a picture shows. Report the cost of a full review of each pilot. | Share found, false alarms and cost are written down. | 2.2, 2.5 |

## Phase 3: finish the seven

Decisions 1 and 8 are made. Decision 4, the shelf rule, is made too: a game comes off draft on a clean review plus the owner's yes. One game at a time, in this order: Post Island, Potion Shop, The Treasure Maze, Turn the Day, Cube Cakes, Freight Shift, The Silly Theatre. The Silly Theatre is last because free sentence building has many right answers and is the hardest for a reviewer to judge.

For each game, as items 3.1.a to 3.1.e with the game's name:

1. Add its `play.ts`, its control names and its move onto the shared shell.
2. Run the full review and mend every blocker and major.
3. Fill what finished needs, until 0.5 reports nothing for it.
4. The owner plays it.
5. Take the draft mark off and bring its spec up to date.

More chapters for a game wait until its first chapters are finished.

Beside the games:

| Item | Repository | Work | Done when | Needs |
|---|---|---|---|---|
| 3.2 | strata-game | If the trial in 0.6 passed, move the engine files off ignifx onto our own layer over the newest Babylon Lite, a few files at a time. Games do not change, since they reach the engine only through its doorway. | No ignifx in `package.json`, and a browser review of every moved game finds nothing new. | 0.6, phase 2 |
| 3.3 | strata-etch | Clear the models the games wait on: the candidates named in `web/publish.json` first. | No game lists a wanted model that Etch has not judged. | |
| 3.4 | strata-etch | The leads with no model, made on the standing animals' skeleton and moves. | Each appears in its game's lesson. | |
| 3.5 | strata-etch | Picture findings go back to Etch: a model the review finds clipped, inside out or the wrong size is mended there. | Each such finding names the Etch model and is closed there. | 2.4 |

## Phase 4: one town, seven doors

Decision 13 is made, so items 4.1 to 4.4, which change no game, can start now. Items 4.5 onward start once Cube Cakes and Turn the Day are through phase 3.

Where this starts from: the bakery, the potion shop and the warehouse are each one shared module (`web/src/bakery/`, `web/src/potion-shop/`, `web/src/warehouse/`), drawn by their games and by the town. The bakery and potion shop modules still read this repository's own room files (`bakery.json`, `potion_shop.json`), not the world strata-taxonomy publishes, and the two can differ.

**The rule this phase enforces: one place, built once.** The Potion Shop you play in and the Potion Shop you walk into from the street are the same record, not two that agree.

- **One source.** A room's size, walls, doorways, fixtures and their positions exist only in the published world in strata-taxonomy. No game holds a measurement of a place.
- **One builder.** Both the game and the town draw the place through the same OpenUSD builder, from the same revision.
- **One set of models.** Every thing names its Etch model in the world record. The game and the town load that same file, at the same scale.
- **A game changes only what its visit record allows.** A level may add its own loose items, move the camera and cut walls away. It may not move a wall, a counter or a door. What it adds is kept as differences against the revision and removed when the learner leaves.
- **You can be there without playing.** A visit has three thresholds: look in, play and leave. Walking in as a customer is the first. The room is the same, and the game starts only when you step up to the counter.
- **A check, not a promise.** A test compares every position a game uses with the published world.

| Item | Repository | Work | Done when | Needs |
|---|---|---|---|---|
| 4.1 | taxonomies | Define the new words in the world glossary by its usual method: visit, room template, and a term for play differences kept against a revision. | The terms are approved. | |
| 4.2 | strata-taxonomy | Addresses and arrival in the data model and its checks: a street and number per plot, a stopping place per plot, every outside doorway tied to a pavement or road node, every street named. | The check fails a building nobody can reach, and the route question answers from a stopping place to a door. | |
| 4.3 | strata-taxonomy | The visit record: entrance, the three thresholds, camera, cutaway walls, what the game may move and what it puts back. | Each of the seven games has one, replacing the single `game` field. | 4.1 |
| 4.4 | strata-taxonomy | Publish the next revision of Market Town with 4.2 and 4.3, and one agreed size for every room a game uses. | The revision is published and this app still starts on it. | 4.2, 4.3 |
| 4.5 | strata-game | The shared bakery module reads the published world through the OpenUSD builder, and `bakery.json` is deleted. Cube Cakes and Turn the Day follow without changing. | The game review of Cube Cakes finds nothing new. | 4.4 |
| 4.6 | strata-game | The same for the potion shop and warehouse modules, and for Turn the Day's saved slice of the town. | No game keeps its own copy of a place. | 4.5 |
| 4.7 | strata-game | The games page shows the town as a map with seven doors, read from the visit records. | Each door opens its game. | 4.4 |
| 4.8 | strata-game | Walking and driving between games on the one block: leave one game by its door, reach another, go in. A `go_to` tool on the play interface. | An agent travels from the depot to the bakery and starts Cube Cakes. | 4.6 |
| 4.9 | all three | The first walk: move one sign in Taxonomy, publish, and see it in Cube Cakes, in Turn the Day and on the walk. | The owner has walked it. What was dull or confusing on the walk is written down and shapes phase 6; it does not decide whether phase 6 happens. | 4.8 |
| 4.10 | strata-game | The same-place check: a test that fails if a game's scene differs from the published world in any fixed thing's model, size or position, or if a game file holds a place's measurement. Walk into the Potion Shop from the street as a customer, then start the game at the counter without the room reloading. | The check runs in CI for all seven games. A screenshot from the walk and one from the game, taken from the same spot, match. | 4.6, 4.8 |

## Phase 5: new games through the same pipeline

Waits on decisions 7 and 10. The Ferry first, as it is the least work. Then Bridge Builder, Contraption and Aimathon. Kit's Kars follows 4.8, since it is the drive made into a game.

For each game, as items 5.1 to 5.7 with the game's name:

1. **Play the spec.** The spec's maker gains a function that puts a puzzle's state into words. An agent plays it in text, and the rules are mended on paper. (learning-research)
2. **Its address.** A plot and a visit record in the town before anything is built. (strata-taxonomy)
3. **Facts and assets.** Missing facts and links between concepts go into Taxonomy with their sources, such as what eats what for The Ferry. The asset list goes to Etch, with a maker of parts where one is needed. (strata-taxonomy, strata-etch)
4. **Grey box.** Built in plain shapes on the shared shell, chapters, speech and lesson, with `play.ts` from the first day and the rules written once in TypeScript. (strata-game)
5. **Review the grey box**, before any model work. (strata-agent)
6. **Models and look.** (strata-etch, strata-game)
7. **Review again, then the owner, then the shelf.**

## Phase 6: grow StrataVille

StrataVille is where the games are going: the owner decided on 2026-12-31 that it needs no proof first. Item 6.1 changes no game and can start beside phase 4: decision 12 settled that StrataVille is a new world with Market Town as its first district. The rest follow 4.9, so that what the first walk found can shape them. Each item is played before the next begins.

| Item | Repository | Work | Done when |
|---|---|---|---|
| 6.1 | strata-taxonomy | StrataVille as a new world with Market Town as its first district, the district loop laid out in grey boxes, and districts that name where they join. | The route question answers across two districts. |
| 6.2 | strata-game | Load the district the learner is in and its neighbours. | A drive round the loop does not stall. |
| 6.3 | strata-taxonomy, strata-game | Time as rules: daylight by date, season by month, opening hours. The game supplies the minute. Turn the Day reads the town's own clock. | The same minute looks the same in two games. |
| 6.4 | strata-taxonomy | A dozen residents and their businesses, with routines as data. | A resident is in the right place at 8:15 and at 15:30. |
| 6.5 | strata-taxonomy | Facts that vary with a condition, and a mark for facts told to learners, filled as each game's spec asks. | The review checks a spoken fact against the world. |

## Left for later, on the owner's word

Turning the Flashtap link back on. The science experiment ideas. Two players in games other than Kit's Kars and Aimathon. Folding the seven games' two copies of their rules into one.

## Decisions

Each is a question for the owner, with what this plan recommended and the owner's answer. An empty answer is still open.

| | Decision | Recommended | Answer |
|---|---|---|---|
| 1 | Finish the seven games before starting an eighth? | Yes. Phase 4 may run beside phase 3. | Yes, 2026-12-31 |
| 2 | Build the game review in strata-agent, beside the round review? | Yes. It reuses the runs, pages and model routing already there. | Yes, 2026-12-31 |
| 3 | A small, cheap model as the reviewer, with a cost limit on every run? | Yes, as for round reviews. The pilot reports what a game costs. | Yes, 2026-12-31 |
| 4 | A clean review plus the owner's yes as the rule for taking a draft mark off the shelf? | Yes. The review alone never takes it off. | Yes, 2026-12-31 |
| 5 | One MCP interface for playing any game, served here, that every new game implements from its first day? | Yes. It also lets the agent that builds a game play its own change. | Yes, 2026-12-31 |
| 6 | Record tries, help and time for each level under the nickname profile? | Yes at home. The public site keeps storing nothing on a server. | Yes, 2026-12-31 |
| 7 | The order of new games: The Ferry, Bridge Builder, Contraption, Aimathon? | Yes. |  |
| 8 | Replace ignifx with our own layer on Babylon Lite? | Yes, after the one-day trial, and not before phase 2 gives a way to see a broken game. | Yes, 2026-12-31 |
| 9 | One shared shell and one `play.ts` for every game, with the seven moved onto it as they are finished? | Yes. It is the same work as decision 5. | Yes, 2026-12-31 |
| 10 | For new games, write the rules once in TypeScript and the maker with them? | Yes for new games. The seven keep both copies, checked against each other in CI. |  |
| 11 | Prove the walk between games on Market Town's one block before laying out a district? | Yes. The walk is the part most likely to be dull, and one block is the cheap place to find out. | No, 2026-12-31. No proof is needed: StrataVille is the future. The first walk still comes first in the order of work, but nothing waits on its verdict. |
| 12 | StrataVille as a new world with Market Town as its first district? | Yes. Existing ids stay valid. | Yes, 2026-12-31 |
| 13 | Keep addresses, visit records, residents and links between concepts in strata-taxonomy's existing records, with no new store? | Yes. New words go through the world glossary first. | Yes, 2026-12-31 |

## Risks

| Risk | What limits it |
|---|---|
| The review raises false alarms and wastes the time it was meant to save | Calibration before it is relied on, and the phase 1 gate is the owner's own verdict on one review |
| Agents play unlike children, so a clean review means less than it seems | Real play is recorded from phase 0 and compared with the sittings. The owner's yes stays the last gate |
| A state's words drift from what the picture shows | Unit tests hold the words to the view, and browser play checks the picture itself |
| Cost grows with screenshots and long sittings | Cheap ways run first, a limit on every run, browser play only where text play cannot settle it |
| Several agents change this repository at once | Work in worktrees, and merge when CI passes |
| A new game is more tempting than finishing an old one | Decision 1, and the shelf rule |
