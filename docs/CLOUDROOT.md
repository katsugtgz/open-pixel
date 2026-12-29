# Cloudroot Reserve

From the home farm, look for the **Cloudroot lift** on the western edge. The camera shortcut shows the boarding platform; it does not transport you. Walk up and interact or tap the platform to board. If trees from an old save cover the platform, choose its camera view and use **Walk to lift & board**; the farmer still walks the same route. The trip is free, including on day one. The **Home lift** returns you to the same trailhead.

Three walking trails connect Timber Grove, Honeycap Glade and Prism Ridge. Tap an object in the world or approach it and interact. The trail map walks the farmer across the actual bridges; it never collects items.

| Here | What you do | What you earn |
|---|---|---|
| Timber Grove | Chop an oak 3 times; wait 75 seconds for regrowth | 3 wood and normal chopping credit |
| Prism Ridge | Break a vein with 2 pickaxe strikes; wait 90 seconds | 2 ore and normal mining credit |
| Honeycap Glade | Collect from a hive or moon cap | Honey (90s) or mushroom (60s) in bag or overflow chest |
| Grove brook / Prism spring | Cast and time a reel at the docks | Original pier rules: trout normally, koi in rain at the brook, squid after sunset at the spring |

Gathering contributes to existing objectives and recipes. It does **not** give finished planks, lenses, jam, letters or a free quest completion. Seasonal crops grow in the farm, and one-off treasures, neighbour gifts and story requirements stay where they belong. Nothing awards inventory simply for arriving.

Optional save fields preserve new resource HP by ID and the farmer’s position in the reserve. Existing indexed tree/ore data (including items a player placed) retain their original ordering. Stock, skill/energy, countdowns and depletion always use the original game systems. Existing saves without reserve data start at home with an unharvested reserve.

Run `npm run bundle && npm run test:cloudroot` for a browser walkthrough with real actions, independent historical custom-tree/ore fixture and state checks. All runs use disposable browser progress.

## Scenery

Each clearing has three original decorations. Timber Grove has a log buck, fern stump and cairn; Honeycap Glade has clover, a closed wicker basket and stepping stones; Prism Ridge has an empty cart, tool roll and shale with weeds. These are transparent ImageGen PNG cutouts, not replacements for harvest targets. They neither collide with the farmer nor add an interaction, reward or save field. The nine 72 × 72 PNGs stay embedded in the same single-file offline bundle.

The scenery regression verifies the packed raster, renders each sprite from the actual game trail, checks the farmer's head and resource click targets, and uses the lift to return. Run `npm run test:cloudroot-art` for mouse input and `SCENERY_PHONE=1 npm run test:cloudroot-art` for a 390 px touch session.
