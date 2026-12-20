# From a first crop to a neighbourhood

[Play](https://katsugtgz.github.io/open-pixel/game/) · [Field guide](PLAYING.md) · [Research notes](DESIGN.md) · [How to test](../TESTING.md)

The goal is a farm worth visiting after the last letter. A feature counts as playable when a new player can find it, use it, leave, and return to the right state. Each milestone below has a concrete playtest.

## Available now

- [x] Nine crops, including a regrowing Pop Berry. Eat a harvest, sell it, store it or spend it on a recipe or an order.
- [x] Three villagers, nine letters, daily orders and a festival. Track one exact quest or clear the HUD. A new day retires the old order.
- [x] Cast from either pier, watch the float and time a strike. A trout can become supper for Pip.
- [x] Ride the ferry to two small 2D neighbour scenes. Gather a daily gift, make Pop Berry Wine and unlock Starlight Reserve.
- [x] Run a private LAN session. Share a live, read-only view of the field by consent and finish a beacon with another farmer.

### 1 · More reasons to come home

- [x] Walk into the cottage kitchen and cellar. Make a batch, leave, reload and collect it exactly once across the stove, barrel and workshop.
- [x] Sell a bottle, deliver to Pip, or age it across dawn. Check the visiting cook and festival prices before committing.
- [x] Rotate four seasons with a bonus row and a seed pouch. Recover from zero energy and gold, farm for seven dawns without a purchase, and sell after the season changes.
- [x] Change catches by pier, light and weather. Verify automatic and timed catches and a night scene in rain at phone width.
- [x] Find recipes by ingredient, star goods and pin a field clock. Plant six plots in succession and reconcile gold and seeds.

## Next playtests

### 2 · A neighbourhood with memory

- [ ] Extend each ferry stop beyond its current short path. Add interiors, distinct residents, map landmarks, favoured stops and a return ticket. Check keyboard, touch and gamepad travel.
- [ ] Add branching relationships. A gift should change a later conversation and a visible scene detail. Finishing a letter should reveal a place or decision.
- [ ] Move from viewing a friend's field to invitation-only visits. Start with a guest watering one bed. Test two helpers, revoked consent, a dropped connection and a host restart. Deduplicate each action at the host.
- [ ] Test a full week with a first-time player. Record what they expect each seed badge, time estimate and aging choice to mean. Compare a single bottle with a batch preview before adding bulk processing.
- [ ] Show local demand, price history and costs before introducing player trade. Simulate a season and compare raw sales, quick processing, ageing and deliveries for dominant strategies.

### 3 · Public worlds, only after the private host is ready

- [ ] Separate online characters from editable offline saves. The server should own movement limits, inventory, timers, prices, guest permissions and rewards.
- [ ] Add private invitations, world discovery, reconnects, blocking and moderation. Test one full room, multiple rooms, host restart and removal of an invitation.
- [ ] Make trades transactional. Cancel or interrupt every step of a two-player exchange and reconcile both inventories, including retries.
- [ ] Put the public service behind HTTPS and managed network protection. Apply admission limits, per-action budgets and verified challenges to suspicious joins. Keep them off ordinary movement. See [hosting boundaries](../SECURITY.md).
- [ ] Measure latency, memory, save recovery and accessible controls on real phones and a low-end laptop. Publish reproducible hardware details and results before claiming a supported concurrency level.

## Release checklist

- [ ] New-player session without instructions. Can someone explain the next goal and the cost of each action in the first minute?
- [ ] Continue an old save, export and import it, fill a bag, disconnect mid-visit and repeat a reward click.
- [ ] Run the full local suite and the landing page test. Verify the deployed HTML matches the tested standalone file.
- [ ] Resolve the required GitHub build before merging. Recheck the production domain, both routes, offline download and the source links.
