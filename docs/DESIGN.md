# What a satisfying farm session needs

The [archived order board](https://github.com/katsugtgz/open-pixel/blob/3f57104/apps/game/src/modules/village/orders.ts) offered two orders for points. Today's game has more choices. The question for a playtest is whether the player cares which choice they make.

## What the sources establish

Published guides describe particular versions of Pixels. They can document a rule without establishing how it felt to play, how long a modern action takes or what a returning player remembers. The following Skyhaven rules are original design choices.

| Decision | Historical evidence | Skyhaven implementation | Still unknown |
| --- | --- | --- | --- |
| Where do I go while a crop grows? | The [April 2024 beginner guide](https://www.coingecko.com/learn/definitive-beginners-guide-pixels-web3-game) mentions bookmarking land and visiting farms. | Star a ferry stop. A free return ticket remembers the last room. The first letter opens two trails. | Whether a player returns voluntarily after gathering the daily ingredients. |
| How much work does a tree take? | The same guide lists tree and stump work separately, each using energy. | Three blows fell a tree. The stump remains until dawn. | Whether the tool feels heavy, the impact sounds right and the walk takes too long. |
| Why keep a bottle? | A [November 2023 walkthrough](https://urgametips.com/pixels-wine-not-popberry-wine-quest-how/) lists 24 fruit, 3 honey and 10 cooking mix for one bottle. It recommends saving a reward for a later quest. | Two berries and one honey ferment in eight seconds. Pip unlocks Reserve after a delivery. A separate barrel lets a player wait until dawn. | Whether the short batch removes the reason to leave and come back. These times and prices are experimental. |
| What can a visitor do? | A [March 2024 Chapter 2 preview](https://playcore.substack.com/p/unfolding-chapter-2-whats-new-in) discussed competition for equipment and soil. It describes planned behavior. | Each invited helper may water one dry crop. The owner keeps control of the harvest. | Whether helping another farmer creates a reason to stay or return. |
| How do I find work again? | [Published update notes](https://ronintelegraph.com/pixels/news/massive-qol-update) describe tracking production across locations and starring recipes. | The harvest clock, favorites and batch shortcut can remain visible while exploring. | Whether a newcomer discovers them unaided. |

## Four reasons to come back

The same trip can cover several motivations. The tests establish what is possible. The last column needs someone who actually plays.

| Moment | Reproducible check | Human question |
| --- | --- | --- |
| Plant and roam | Water a Pop Berry once, leave for both wharfs, notice the pinned clock change in the forge and pick the berry without advancing the day. | Did the trip feel like a choice, or did you run out of things to do? |
| See people and visit | Join a LAN room, wave, accept an invitation, water a dry crop and revoke access. The public site has NPCs only. | Who did you want to meet again? Was there a reason to stay? |
| Gather for a recipe | Track the first vintage, gather fruit and honey, ferment, deliver and unlock Reserve. | Did you care what the next bottle would be for? |
| Choose when to sell | Compare a stall, the ferry book, Pip and the cook. Check each debit and the price history. | What made you wait or sell? |

## Next Day and dawn

**Current rule:** The player can choose when to end the day. Every accepted Next Day click advances one day, with no wait, energy cost or bedtime requirement. Repeating the action is allowed today; it is not a required way to progress.

Dawn restores energy, resets daily purchases, shipments and orders, advances Home crop stages, and refreshes daily chests and treasures. Upgraded windmills grant one bread at dawn. Real-time gathering cooldowns are separate; skipping days does not refill them.

**Design decision:** Keep manual dawn for pacing and recovery. The balance of repeated skipping is still under review. Prefer one transition per deliberate click or tap and guard against accidental doubles, without adding a long cooldown. Playtest normal recovery and rapid repeated dawns, then compare the economy with the baseline below before changing rewards or timing.

## Economy experiment

Run `npm run test:prices` to compare six fixed policies over 28 farm days. Each farmer gathers the same two free berries and one honey every day, starts without upgrades and closes day 28 with no bottle in storage. Energy counts work before regeneration. The run excludes real player time, travel friction, other orders and the future value of unlocking Reserve.

| What happens to each day's ingredients | Gold | Energy spent | Festival medals |
| --- | ---: | ---: | ---: |
| Sell the raw ingredients to Mira | 2,158 | 112 | 0 |
| Ferment and sell to Mira | 3,220 | 144 | 0 |
| Take a ferry offer when available, otherwise sell to Mira | 3,670 | 144 | 0 |
| Deliver to Pip | 4,620 | 143 | 0 |
| Age only on festival eves, sell the rest to Mira | 4,885 | 144 | 9 |
| Age every night, serve at dawn, sell the last bottle to Mira | 7,045 | 144 | 9 |

Daily aging dominates these policies for gold, especially because advancing the day is free. The 2,425G lead over Pip is a balance concern. It does not measure enjoyment or prove optimality across mixed strategies. Test whether a player feels forced to skip days. Try limiting demand or adding alternative uses for the barrel only after observing that behavior.

## What completion means

1. The reproducible checks in [TESTING.md](../TESTING.md) cover state changes, costs, navigation, duplicate inputs and persistence.
2. The optional [playtest farm](https://katsugtgz.github.io/open-pixel/game/?playtest) lets a person record an expectation and flag the moment an action felt right, confusing, fast or slow. It has its own save. Notes stay in that browser until the player chooses to export them.
3. A human evaluation remains open until someone plays without coaching, returns after a break and reports what they expected. A passing browser run provides no human verdict.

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
