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
| Equip | `["tool","seed_blueberry"]` |
| Hit | `["hit","tree:1"]` |
| Timed catch after `["camera","falls"]` | `["fish","fishing:0"]` |
| Automatic catch after `["camera","bay"]` | `["hit","fishing:1"]` |
| Rapid taps, up to six without waiting between clicks | `["burst",["plot:15","plot:16","plot:17"]]` |
| Brush | `["drag","plot:20","plot:24"]` |
| Search the Trade or Make tab | `["fill","#findGoods","honey"]` |
| Button by CSS selector | `["click","#btnNextDay"]` |
| Mouse coordinates | `["mouse",400,280]` |
| Key and optional hold in ms | `["key","w",350]` |
| Assert snapshot path | `["expect","field.20.status","planted"]` |
| Screenshot | `["screen","after"]` |
| Resize | `["resize",390,844]` |
| Wait in ms | `["wait",500]` |
| Reload with current save | `["reload"]` |

Camera keys include iso, farm, cottage, pasture, mountain, uppersky, sakura, falls, quarry, orchard, bay and atlas. Use `["key","f"]` to focus the farmer. For programmatic branches, import `session` from tests/play.js as shown in tests/e2e.js. This exposes `act`, `snapshot`, `shot`, `page` and the output directory.

## Replay and reports

Run `node tests/play.js tests/example.json` for a full delivery. Pass a JSON action array or a failure report to replay it in a fresh browser. The output directory defaults to test-results/<script name>/ and can be set with REPORT. Each session records actions.json. On failure, the session exits nonzero and saves failure.json with the failed action, errors and last observable state, plus failure.png when possible. Replays repeat the input sequence. Moving targets, combo timing and random effects can vary. Direct page probes and assertions in the test code are only repeated by rerunning that test.

## Checks

* `npm test` rebuilds and runs the farming, interface, sound and island suites. The sound suite measures the audio signal and checks that swing and impact events happen while the tool and arm are visible.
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
* `npm run test:coop` runs two independent Chrome contexts on a temporary Express server and data directory. It checks simultaneous requests, movement, gestures, reward uniqueness, network interruption and rejoining.
* `npm run test:economy` tests atomic transactions, time progression, repeat submissions, overflow and 20,000 mixed commands with a fixed seed.
* `npm run test:saves` uses fixtures to check old saves, missing chest data, elapsed growth and rejected imports.
* `npm test` includes all of the above as well as the baseline suites. `npm run test:all` adds seven days of recovery play and the 300-visit field stress run. Keep the bundle unchanged during a campaign because a reload reads the current HTML from disk.

## Measure an interaction

Run `npm run test:timing` to plant, water, harvest, chop and mine with pointer input. Read `test-results/timing/timing.json` for times in milliseconds from pointer down to each tool pose, sound request and return to idle. The command checks for a visible change in tool angle and a single impact with the tool still visible. Compare runs on the same device and viewport. The cue timestamp measures game dispatch. Browser and speaker latency are outside this probe.

## Neighbours, fishing and distribution

- `npm run test:week` starts a saved farm with no gold or energy, plays through seven dawns without purchases and sells the first harvest after the season changes.
- `npm run test:season` checks six rapid planting taps, seed and gold debits, a double harvest, pinned timers, saved favorites, ingredient search, mobile layout and an aged bottle held until the festival.
- `npm run test:cottage` visits the cottage by its door and the Farm tab, moves with the keyboard and collects across stations on a narrow viewport after reload.
- `npm run test:fishing` observes the line, float, moving arm, sounds, fish leap, timed strike and automatic catch on two piers. It verifies the trout icon after reloading, checks the line in night rain, catches koi and squid and cooks a platter.
- `npm run test:travel` gathers both ingredients, reloads mid-batch, collects a bottle, delivers on a narrow viewport and plants a regrowing berry. The driver exposes `visiting` and `visitMessage`, and waits for the visit walk to finish.
- `npm run test:coop` also checks that an opt-in field appears, updates after planting without modifying the viewer's field and disappears after consent is revoked.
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
