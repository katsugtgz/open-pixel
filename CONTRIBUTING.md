# Contributing to Open Pixel

Use Node.js 24 and `npm ci`. Run `npm start` and visit [the development page](http://localhost:3000/src/skyhaven_source.html). It loads the editable scripts and styles. The root URL serves the last bundled game.

## Where to make changes

| Area | Files |
| --- | --- |
| World, input, animations and Web Audio | [Scene](src/skyhaven_source.html), [islands](src/islands.js), [scenery](src/scenery.js) |
| Inventory, trading, recipes and timers | [Economy](src/economy.js), [market](src/market.js) |
| Townspeople and transport | [Villagers](src/villagers.js), [neighbour farms](src/travel.js), [fishing](src/fishing.js) |
| HUD, saves and placement | [Haven](src/haven.js) |
| LAN sessions and shared objectives | [Client](src/cooperative.js), [server](server/cooperative.js) |
| Offline distribution | [Pack script](scripts/pack.js) |
| Player and agent controls | [Playwright driver](tests/play.js), [testing guide](TESTING.md) |

## Before submitting

1. Reproduce the issue with the smallest useful input sequence. Add an assertion that checks the resulting state.
2. For sprite changes, update the source designs and run `npm run sprites`. Include the corresponding manifest changes.
3. Run `npm run bundle` and commit the generated `public/index.html` and `src/utilities.css` alongside their source changes. Keep the offline game self-contained.
4. Run `npx playwright install chromium` once, then `npm run test:all`. Keep test captures, local saves and beacon data out of commits.
5. Describe the player-visible change and how you verified it. Include a screenshot for visual changes. Document the source and redistribution terms of new art or audio.

Run `npm run test:site` to build and check the landing page and offline download. Vercel builds `dist/` with `npm run site`. GitHub Pages serves a standalone copy on the gh-pages branch. The root opens the field guide and landing page. The historical `/game/` path opens the solo game. The optional Express host enables LAN sessions. The Remotion files are trailer source material and require a separate editing setup.
