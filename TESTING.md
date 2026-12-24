# Playing Skyhaven from an agent

Use Node.js and run `npm ci` once. The launcher uses Google Chrome on macOS when installed. Otherwise install Chromium with `npx playwright install chromium` or set `CHROME_CHANNEL=chrome`. The tests use fresh browser contexts. Gameplay runs from the bundled HTML with network access disabled. Rebuild after source edits with `npm run bundle`.

## Live control

Keep `node tests/play.js` running with stdin open. Write one JSON array per line and read one JSON object back. Use the response to decide the next action. A pipe works for a fixed sequence.

```sh
node tests/play.js <<'ACTIONS'
["state"]
["camera","quarry"]
["hit","relic:0"]
["expect","targets.relic:0.ready",false]
["screen","quarry"]
ACTIONS
```

The driver reads scene state and uses browser keyboard, pointer and button events. Each response includes field status, inventory, controls, player position, visible button names, target positions and graphics counts. `targets` uses zero-based keys. For instance, `plot:20` is the bottom left of the 5×5 field. A target has a `click` coordinate only when its center projects to the canvas and the game raycast can pick it. Switch view or close panels if it is missing. The driver exposes the season, batch HUD text and current cottage station and position. It waits for queued plot actions, walking, swings and camera movement to finish. Wildlife and effects continue in real time.

| Action | Example |
| --- | --- |
| Inspect | `["state"]` |
| View | `["camera","farm"]` |
| Approach a visible 3D room target from `district.targets` | `["approach","anvil"]` |
| Equip | `["tool","seed_blueberry"]` |
| Hit | `["hit","tree:1"]` |
| Timed catch after `["camera","falls"]` | `["fish","fishing:0"]` |
| Automatic catch after `["camera","bay"]` | `["hit","fishing:1"]` |
| Rapid taps, up to six without waiting between clicks | `["burst",["plot:15","plot:16","plot:17"]]` |
| Brush | `["drag","plot:20","plot:24"]` |
| Choose a price history after opening the ferry book | `["choose","#quoteKey","wine"]` |
| Search the Trade or Make tab | `["fill","#findGoods","honey"]` |
| Button by CSS selector | `["click","#btnNextDay"]` |
| Mouse coordinates | `["mouse",400,280]` |
| Key and optional hold in ms | `["key","w",350]` |
| Assert snapshot path | `["expect","field.20.status","planted"]` |
| Screenshot | `["screen","after"]` |
| Resize | `["resize",390,844]` |
| Observe natural ripening (real elapsed time, no clock manipulation) | `["wait-ripe",20]` |
| Wait in ms | `["wait",500]` |
| Reload with current save | `["reload"]` |

Camera keys include iso, farm, cottage, pasture, mountain, uppersky, sakura, falls, quarry, orchard, bay and atlas. Use `["key","f"]` to focus the farmer. For programmatic branches, import `session` from tests/play.js as shown in tests/e2e.js. This exposes `act`, `snapshot`, `shot`, `page` and the output directory.

## Replay and reports

Run `node tests/play.js tests/example.json` for a full delivery. Pass a JSON action array or a failure report to replay it in a fresh browser. The output directory defaults to test-results/<script name>/ and can be set with REPORT. Each session records `actions.json` and a `timeline.json` of completed inputs, elapsed milliseconds, location, wallet, bag and ripe plot indices. Use `RECORD_VIDEO=1 ACTION_PAUSE_MS=600 npm run test:outing` to capture a silent `playthrough.webm` with a pause before each input. These options apply to scripts using the session driver. Longer pauses may miss timed windows. Recordings and reports stay under the ignored test results directory by default. On failure, the session exits nonzero and saves failure.json with the failed action, errors and last observable state, plus failure.png when possible. Replays repeat the input sequence. Moving targets, combo timing and random effects can vary. Direct page probes and assertions in the test code are only repeated by rerunning that test.

## Checks

* `node tests/npc-garbled-speech.js` checks native-generated dialogue waveform, mute, skip, and the synthetic visibility handler. This is not an OS-tab visibility pass.
* `NPC_NATIVE_TAB=1 node tests/npc-garbled-speech.js` opts into the real document-visibility gate in an isolated headed Chrome instance. A pass needs a trusted same-window tab switch during measured active dialogue, sampled silence in the hidden voice and output mix, no stale speech on a trusted return, and fresh waveform after Next. Read `native-hidden-tab.json` in the report folder. No trusted event, no interrupted speech, or no sampled hidden output is `UNREACHED`, not a pass; the opt-in run exits nonzero. `NPC_NATIVE_HEADLESS=1` explicitly tries headless delivery, but the same proof applies. Use a disposable profile and never run this against a user's open game or browser.

* `npm test` rebuilds and runs the farming, interface, sound and island suites. The sound suite checks impacts and measures distinct bite/sip cues through the gameplay audio bus with real Bag clicks; full energy and mute do not produce the consumption sound.
* `npm run test:stress` drives 12 rounds of five row sweeps. Set ROUNDS to change the duration. It checks state invariants, WebGL availability, harvest progression and geometry and texture growth after warm-up. Counts are sampled in stress.json. This is a regression check, not a full memory profiler.
* `npm run test:server` uses a temporary localhost port for the source page, packed page, health and manifest checks. It also checks export validation. No world database writes are made.
* In the game, open **Menu → Settings → Toggle QA HUD** for live frame rate, draw counts and read-only world checks. Those checks leave the active save alone.

## Village campaign and regression checks

In v7 the snapshot includes village, villageValid and market. The market field exposes visible text, active tab, action keys, and enabled choices. Check the results of actions against inventory, gold and progress. A screenshot change alone cannot establish success. Sample interactions follow.

```sh
node tests/play.js <<'ACTIONS'
["camera","farm"]
["hit","villager:0"]
["expect","market.page","stories"]
["click","[data-page=trade]"]
["click","[data-action=buy][data-key=carrot]"]
["expect","village.bag.carrot",1]
["click","[data-page=orders]"]
["click","[data-action=order][data-key='0']"]
["expect","orderDone",true]
["expect","village.bag.carrot",0]
ACTIONS
```

* `npm run test:village` plays from an empty profile through all nine letters. It uses browser inputs, real production timers and reloads. It checks NPC contact, trading, storage, pinned recipes, upgrades, flight, festival rewards and mobile layouts. Allow several minutes.
* `npm run test:coop` runs three independent Chrome contexts on a temporary Express server and data directory. It checks simultaneous requests, movement, gestures, reward uniqueness, network interruption and rejoining.
* `npm run test:economy` tests atomic transactions, time progression, repeat submissions, overflow and 20,000 mixed commands with a fixed seed.
* `npm run test:saves` uses fixtures to check old saves, missing chest data, elapsed growth and rejected imports.
* `npm test` includes all of the above as well as the baseline suites. `npm run test:all` adds a real-time outing, seven days of recovery play and the 300-visit field stress run. Keep the bundle unchanged during a campaign because a reload reads the current HTML from disk.

## Measure an interaction

Run `npm run test:timing` to plant, water, harvest, chop and mine with pointer input. Read `test-results/timing/timing.json` for times in milliseconds from pointer down to each tool pose, sound request and return to idle. The command checks for a visible change in tool angle and a single impact with the tool still visible. Compare runs on the same device and viewport. The cue timestamp measures game dispatch. Browser and speaker latency are outside this probe.

## Neighbours, fishing and distribution

- `npm run test:outing` waters a new Pop Berry once, tracks the wine quest, visits Nell, gathers honey, compares wine prices and delivers to Pip. It waits for actual ripening in Sol’s forge, returns via the pinned clock, picks and ships the berry, and checks the return ticket. There are no time skips. See `test-results/outing/ripe.png`.
- `npm run test:week` starts a saved farm with no gold or energy, plays through seven dawns without purchases and sells the first harvest after the season changes.
- `npm run test:season` checks six rapid planting taps, seed and gold debits, a double harvest, pinned timers, saved favorites, ingredient search, mobile layout and an aged bottle held until the festival.
- `npm run test:cottage` visits the cottage by its door and the Farm tab, moves with the keyboard and collects across stations on a narrow viewport after reload.
- `npm run test:fishing` observes the line, float, moving arm, sounds, fish leap, timed strike and automatic catch on two piers. It verifies the trout icon after reloading, checks the line in night rain, catches koi and squid and cooks a platter.
- `npm run test:travel` gathers both ingredients, reloads mid-batch, collects a bottle, delivers on a narrow viewport and plants a regrowing berry. The driver exposes `visiting` and `visitMessage`, and waits for the visit walk to finish.
- `npm run test:coop` also checks explicit invitations, two helpers, a stale bed, duplicate watering, revoked consent, disconnection and a host restart.
- `npm run test:district` clicks projected 3D doors, residents, anvil, benches and cottage stations. It checks the camera, folded controls, impact cue and WebGL resource counts across five return trips.
- `npm run test:room` uses a browser and five scripted LAN peers at one spawn point. It checks name and body separation, camera changes, mobile, the six-seat limit and movement.
- `npm run test:neighbours` covers the first letter, both workshops, one-time gifts, ticket persistence and changes to the trails. The driver exposes `neighbourhood`, `favourite` and `freight`. Touch is emulated and the controller uses a synthetic Gamepad API input.
- `npm run test:freight` checks shipments, the seven-day chart, the wine comparison and a 360px layout. `npm run test:prices` compares six fixed strategies using the game ledger and checks price limits over 365 days.
- `npm run test:notes` checks the separate playtest farm, local feedback, export and deletion. Synthetic test input is excluded from human playtest results.
- `npm run test:site` builds the website and exercises the project subpath, guide, download, startup and five viewports. It checks that the downloaded file matches the solo bundle.

### A short trip for an agent

```sh
node tests/play.js <<'ACTIONS'
["key","v"]
["click","[data-page=travel]"]
["click","[data-track=q_cellar]"]
["click","[data-action=travel][data-key=bramble]"]
["click","#visitGather"]
["expect","village.bag.popberry",2]
["click","#visitOther"]
["click","#visitGather"]
["expect","village.bag.honey",1]
["click","#visitMake"]
["click","[data-action=start][data-key=wine]"]
["click","[data-action=take][data-key=wine]"]
["expect","village.bag.wine",1]
ACTIONS
```


## First week with a new player

Open [playtest mode](https://katsugtgz.github.io/open-pixel/game/?playtest) in a fresh profile. Give the player a minute to find something they want to do. Avoid explaining a control before they try it. Ask what they expect before planting, checking a timer, giving a gift and committing a bottle. Let them decide when to advance each day. Ask what brought them back after a break.

**Catat** or F8 opens a short Indonesian prompt. Choose the daily prompt or one of four topics covering the farm, social visits, wine and pricing. A tag saves the current observation with an optional note. A clock continues during note entry. **Unduh JSON** exports the notes locally. **Hapus catatan** requires a second click to clear them. The ordinary URL keeps the normal farm. A feedback export contains no screenshots or raw keyboard input. Keep personal exports outside the repository.

Record any difference between expectation and outcome in the player's words. A useful finding includes the moment, expected behavior, what happened and whether they recovered without help. Leave unanswered prompts marked unknown.

- `npm run test:cellar-depth` walks to the cellar, then up against its aisle limit. A GPU comparison from three camera angles checks the farmer stays fully visible in front. A synthetic position behind the barrel guards against drawing the farmer on top of everything; it is not a claim that players can walk behind the barrels.


### One pinned, actual-play route

Run `npm run test:play-route` on Node 24 with a bundled build. It starts a fresh
Chromium context with the authored Day 1 save, served as exact pinned bytes on
a stable loopback HTTP origin (outside requests blocked), plants/waters a bed,
walks via the Cloudroot map, chops a real oak and verifies the lift return plus
a saved-page reload with the same origin and the pre-game saved progress and recorded byte hashes.
`test:site` separately checks downloaded file offline startup, actual world JSON
export and native import on HTTP; it does not claim guaranteed file-origin reload durability. The keyboard route specifically verifies three nearby E
trips; farming and map navigation still use real pointer controls in that
variant. The mobile route uses actual touchscreen input dispatched by Chromium
at 390 × 844; no conclusion about physical phones, controllers, multiplayer,
native background-tab audio, or production.

Set `PLAY_MODE=mouse|keyboard-lift|touch`, optional `PLAY_BUNDLE`,
`PLAY_BUNDLE_SHA`, and a dedicated `REPORT` directory for a pinned standalone
run of `node tests/play-route.js`. Use a unique report directory per run.
`run.json` records bundle SHA, browser/Node, empty startup storage, named stage
intent, observed outcome, actual trusted event recipients, and an uncovered
list. Existing `actions.json` and `timeline.json` remain available.
Failures retain stage, action ledger, state, screenshot when a page exists,
and blocker class (`FIXTURE`, `UNREACHED`, `PRODUCT_POSTCONDITION`,
`UNCLASSIFIED`). Missing postconditions are not marked pass; first isolate the
failed stage and compare target, recipient, and resulting state. Rerun the
exact mode/fixture after a diagnosed correction, not a blanket retry.


For product A/B, run the same version of this harness against each exact bundle
in all three modes. Save receipts in separate `before/{mode}` and
`after/{mode}` directories. Set `PLAY_BUILD_LABEL` to the evaluated Git revision.
Then run `node tests/compare-play-routes.js before after comparison` (an optional
fourth argument is a JSON array of adjustment history objects with keys
`mode`, `diagnosis`, `adjustment`, and `rerun`). This writes a local HTML chart
and JSON. It rejects cross-harness/device-profile timing comparisons, labels
sample size, and pairs durations only when both full runs pass. Duplicate or
malformed checkpoints are rejected; a non-passing session remains visible even
if all checkpoints passed before a final gate failed. Run
  node tests/compare-play-routes-test.js
for the deterministic report controls.
Keep earlier reports intact when changing a fixture or gameplay behavior.
