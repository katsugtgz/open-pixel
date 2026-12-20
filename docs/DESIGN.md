# What a satisfying farm session needs

The early demo asked a player to talk to a guide and restore three nodes. It was easy to verify the counter and still miss the central question. Why would someone keep playing afterward? The archived village experiment added materials and two orders. The old smoke report recorded movement without confirming the production and delivery sequence.

The following comparison uses historical play footage and published guides. It describes the observed versions of Pixels. Live balance and interfaces can change. Reference art, footage and private development transcripts stay out of this repository.

| Player decision | Historical reference | Open Pixel today | Remaining gap |
| --- | --- | --- | --- |
| What should I work on? | A compact toolbar, energy counter and task board shared a persistent world. | A foldable belt, hover hints, pinned recipe, one tracked quest and a hideable HUD. | The home camera is much wider. Some controls are still buried in Village. |
| What does an action cost? | Seed stacks and energy ticked down while planting. Trunks became stumps. | A daily pouch covers seasonal seeds before spending gold. Energy funds work. Food, a fire, time and dawn restore energy. Hits move tools, play material sounds and change the target. | Check whether players notice the switch from free seeds to gold. |
| Why process a crop? | A historical [winemaking walkthrough](https://urgametips.com/pixels-wine-not-popberry-wine-quest-how/) describes fruit, honey, a winery, trade and a follow-up reason to save bottles. | Pick or grow two Pop Berries and find honey. A timed batch can be consumed, sold, delivered or used for Reserve after a first delivery. Age a bottle in the cottage cask across dawn. | Compare single-bottle and bulk production costs. |
| Where do I go? | Footage moves from farm to interior. The [beginner guide](https://www.coingecko.com/learn/definitive-beginners-guide-pixels-web3-game) describes land navigation and bookmarks. | A continuous 3D home archipelago, a walkable cottage, unlockable flights and two illustrated neighbour scenes. | The neighbours have short paths and no directory of persistent player worlds. |
| Who else lives here? | [Chapter 2 coverage](https://playcore.substack.com/p/unfolding-chapter-2-whats-new-in) discusses how production and access to resources affect other players. | Six LAN players can meet, wave, view shared fields and cooperate on one goal. Individual farms remain private by default. | Public worlds, guest roles, a shared market and player trades are future work. |
| What happens when I leave? | [Quality-of-life notes](https://ronintelegraph.com/pixels/news/massive-qol-update) describe a way to find jobs across locations. | Growth, rest and workshop deadlines continue. The batch timer opens Make. A pinned harvest clock shows the next crop. | Test discoverability and how many timers fit on small phones. |

## Design choices to test

At base prices, two berries and honey sell for 76G. A bottle sells for 115G. Delivering to Pip pays 165G and opens a second recipe. Starlight Reserve takes a bottle and a starberry. Its 295G price competes with selling the two ingredients. Check the current market premium before choosing. This intentionally short first batch lets someone try the whole route on day one.

A catch needs a readable start, a moment to act and an unmistakable result. The old inventory gave a fish but drew a rod. A test now observes the actual float and line, checks the leaping fish texture and compares the bag image after a reload. A different suite uses only player inputs to follow the first vintage from the ferry to a paid delivery.

## Open-source projects worth studying

| Reference | Question for a prototype |
| --- | --- |
| [Farmhand design document](https://github.com/jeremyckahn/farmhand/blob/develop/GAME_DESIGN_DOCUMENT.md) | How do changing prices make holding a harvest worthwhile? Run a deterministic season and compare simple selling strategies. |
| [Kaetram quests](https://github.com/Kaetram/Kaetram-Open/wiki/Quests) and [map data](https://github.com/Kaetram/Kaetram-Open/wiki/Game-Map) | Can a quest stage unlock a new route and change the scenery without special cases all over the renderer? |
| [Tuxemon](https://github.com/Tuxemon/Tuxemon) | How can map events, NPC scripts, data files and a debugging interface stay understandable to contributors? |
| [Plant and Prosper](https://github.com/nadia-nh/rc-godot-farm-rpg) | Where should field state end and tile rendering begin? Review its asset credits alongside its interaction structure. |
| [Roots](https://github.com/Roanger/Roots) | What makes a low-poly landscape readable when NPCs, farms and gathering nodes share a scene? |
| [Farm Together starter](https://github.com/multiplayeragent/farm-together) | Which tap and drag interactions carry over between offline play and co-op? Examine what depends on its hosted component. |

These are design references. No game code or asset packs from those projects are included. Use original sprites or check each asset's redistribution terms before contributing. See the [roadmap](ROADMAP.md) for the proposed experiments and completion criteria.
