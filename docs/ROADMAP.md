# From a first crop to a neighbourhood

[Play](https://katsugtgz.github.io/open-pixel/game/) · [Field guide](PLAYING.md) · [Research notes](DESIGN.md) · [How to test](../TESTING.md)

The goal is a farm worth visiting after the last letter. A feature counts as playable when a new player can find it, use it, leave, and return to the right state. Each milestone below has a concrete playtest.

## Solo MVP · From the first seed to the Skywhale

A new solo player can start a farm, find and gather supplies (including the Cloudroot lift), deliver all nine letters, take the Skywhale to a natural landing, then close and reopen the game with progress and rewards intact.

- [ ] **First minute:** With no instructions, a new player finds a seed, starts the first crop and can explain the next goal.
- [ ] **Explore and return:** From Home, the player can find and use the Cloudroot lift, gather a resource and return without getting stuck or losing supplies.
- [ ] **Finish and resume:** Starting from a blank save, deliver nine letters and let the Skywhale land without skipping. Close and reopen the game. Verify the completed story, inventory and gold persist, with no duplicate rewards.
- [ ] **Controls and saves:** Verify normal mouse and keyboard play and emulated touch on the same build. Record a physical phone and controller check separately; simulation is not device coverage. Use a disposable save for testing.

Public multiplayer and post-story Skywhale Expeditions are outside this MVP.

## Available now

- [x] Nine crops, including a regrowing Pop Berry. Eat a harvest, sell it, store it or spend it on a recipe or an order.
- [x] Three villagers, nine letters, daily orders and a festival. Track one exact quest or clear the HUD. A new day retires the old order.
- [x] Cast from either pier, watch the float and time a strike. A trout can become supper for Pip.
- [x] Ride the ferry to two 3D wharfs. Gather a daily gift, make Pop Berry Wine and unlock Starlight Reserve.
- [x] Run a private LAN session. Invite a neighbour to water one bed and finish a beacon with another farmer.

### 1 · More reasons to come home

- [x] Walk into the cottage kitchen and cellar. Make a batch, leave, reload and collect it exactly once across the stove, barrel and workshop.
- [x] Sell a bottle, deliver to Pip, or age it across dawn. Check the visiting cook and festival prices before committing.
- [x] Rotate four seasons with a bonus row and a seed pouch. Recover from zero energy and gold, farm for seven dawns without a purchase, and sell after the season changes.
- [x] Change catches by pier, light and weather. Verify automatic and timed catches and a night scene in rain at phone width.
- [x] Find recipes by ingredient, star goods and pin a field clock. Plant six plots in succession and reconcile gold and seeds.

## Milestones in progress

### 2 · A neighbourhood with memory

- [x] Walk around a 3D cottage, two workshops, two wharfs and two scenic trails, star a stop and take a return ticket. Exercise keyboard, emulated touch and simulated gamepad input.
- [x] Choose a permanent gift for Nell and Sol. Check the new dialogue and scenery. Deliver the first letter to open both trails.
- [x] Invite two helpers to water one dry bed each. Check simultaneous requests, retries, revocation, a lost connection and a host restart.
- [x] Preview one bottle against three consecutive batches. Check costs, supplies, brewing time and XP without spending anything.
- [x] Record optional feedback in a [separate farm](https://katsugtgz.github.io/open-pixel/game/?playtest). Offer prompts for the garden, other farmers, the wine quest and timing a sale.
- [ ] Observe a full week with a first-time player. Record expectations for seeds, timers and aging. Leave unanswered questions open.
- [ ] Try the same route with a physical controller and touch device. Check if the harvest clock helps the player leave the farm without worrying about missing a crop.
- [x] Show daily ferry demand, seven days of quotes and production costs. [Compare six strategies across four seasons](DESIGN.md#economy-experiment).
- [ ] Check whether the gold advantage of aging every night encourages players to skip days. Observe when they choose to sell, serve the cook or keep the bottle.
- [ ] Test a return visit with friends on a LAN. Record who chose to stay or come back, and why. A simulated room cannot answer that question.

### 3 · Public worlds, only after the private host is ready

- [ ] Separate online characters from editable offline saves. The server should own movement limits, inventory, timers, prices, guest permissions and rewards.
- [ ] Add private invitations, world discovery, reconnects, blocking and moderation. Repeat the LAN checks on a public server with authenticated players, including a full room, multiple rooms, host restart and removal of an invitation.
- [ ] Make trades transactional. Cancel or interrupt every step of a two-player exchange and reconcile both inventories, including retries.
- [ ] Put the public service behind HTTPS and managed network protection. Apply admission limits, per-action budgets and verified challenges to suspicious joins. Keep them off ordinary movement. See [hosting boundaries](../SECURITY.md).
- [ ] Measure latency, memory, save recovery and accessible controls on real phones and a low-end laptop. Publish reproducible hardware details and results before claiming a supported concurrency level.

## Release checklist

- [ ] New-player session without instructions. Can someone explain the next goal and the cost of each action in the first minute?
- [ ] Continue an old save, export and import it, fill a bag, disconnect mid-visit and repeat a reward click.
- [ ] Run the full local suite and the landing page test. Verify the deployed HTML matches the tested standalone file.
- [ ] Resolve the required GitHub build before merging. Recheck the production domain, both routes, offline download and the source links.
