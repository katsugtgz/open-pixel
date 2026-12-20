# Open Pixel · Skyhaven

**The Lost Airship** is a farming RPG set on floating islands. Grow carrots on your first patch of soil, trade with Mira at the Lantern Market, and help three villagers bring the Skywhale mail service back to life.

**[Play in your browser](https://katsugtgz.github.io/open-pixel/)** · [Offline game](public/index.html) · [Field guide](docs/PLAYING.md) · [Test harness](TESTING.md)

![A farm above the clouds, with a waterfall, a crystal quarry and bridges between islands](docs/images/homestead.png)

## Your first delivery

1. Press **V** and choose **Stories → Mira → Plant carrots**. The camera moves to the farm and equips your seeds.
2. Click an empty plot. Press **3** and water the same plot twice. Press **4** and click the ripe carrot.
3. Return to **V → Stories → Mira → Deliver**. Flowers appear at the stalls as your first letter arrives.

What happens to the next two carrots is up to you. Mira pays a premium for a different crop each morning. Pip needs ingredients for juice. You can also eat your harvest for energy or store it for a festival order.

| [Lantern Market](docs/images/market.png) | [Skywhale mail route](docs/images/skywhale.png) |
| --- | --- |
| ![Trading harvested carrots with Mira](docs/images/market.png) | ![Riding the Skywhale to Tidewatch Bay](docs/images/skywhale.png) |
| Craft eleven recipes, fill orders and upgrade the farm. | Deliver six letters to unlock flights. Finish nine to complete the story. |

## Take the ferry

Open **Village → Travel → The first vintage** and choose **Track**. Pick two Pop Berries in Bramblebank and gather honey in Copperwick. In **Workshop**, ferment a bottle of Pop Berry Wine. Sell it, drink it for energy, or take it to Pip in Copperwick for 165G and the Starlight Reserve recipe. Your choice uses the same bottle.

![A farmer visiting Pip at the Copperwick honey farm](public/site/neighbour.webp)

At **Falls & Pier** or **Tidewatch Bay**, tap the fishing rod. Watch the float dip and tap it or press **Space** for a timing bonus. The farmer still reels in a catch if you miss the cue. Try the falls in the rain for River koi and the bay at sunset for Lantern squid. Cook both into a Pier platter.

## Come home to the cottage

Walk through the cottage door or choose **Village → Farm → Enter cottage**. Try the stove or cellar, leave a batch running and follow its countdown from the field. Try **Make → Age 1** with a spare bottle. Serve the visiting cook after dawn for 235G or wait for a festival for 300G and a medal.

Each season lasts seven days. Visit **Trade → Fill pouch** for free seasonal seeds. Plant on the green row to double that crop at harvest. **Farm → Harvest clock → Pin** shows ripe crops and the next harvest while you explore.

Read the [design comparison](docs/DESIGN.md) and [playtest roadmap](docs/ROADMAP.md) for the remaining gaps, including public worlds, player trade and larger neighbour settlements.

## Play offline

Download [public/index.html](public/index.html) with GitHub’s **Download raw file** button and open it in Chrome. The game includes its art, sound and rendering code in one file. Click or press a key to enable sound. No account or server is needed for solo play.

**I** opens the bag, **B** folds the tool belt, and **H** hides the HUD. On a phone, swipe the tool belt or enable the touch pad in **Menu → Settings**. See the [field guide](docs/PLAYING.md) for controls, crafting, energy and island travel.

**Keep your save.** Progress lives in the current browser. Before moving between the website, a downloaded copy and a local server, export your world via **Menu → Studios → Island builder**. Importing replaces the farm at the destination.

## Play with friends on a LAN

With Node.js 24 and npm installed, run these commands from the repository root.

```sh
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000/) on the host. Friends on the same trusted network can use the host’s LAN address on port 3000. Choose **Village → Co-op** and enter the same four to eight character room code on separate devices or browser profiles.

Up to six farmers can meet, wave with **U**, and light the Twinflame beacon. One player fells a tree and another mines a crystal. The two helpers each earn 60G for their first beacon. Enable field sharing to let others view your 25 plots live. Visitors cannot change them. Everyone keeps their own farm, story and inventory. The host saves beacon progress in `data/beacons/`.

The public website and downloaded file are solo editions. Keep the [local server](SECURITY.md) on a trusted network.

## Develop and test

Edit [src/](src/) and open the [source version](http://localhost:3000/src/skyhaven_source.html) while the server is running. Rebuild the standalone file before testing.

```sh
npm run bundle
npx playwright install chromium
npm run play -- tests/example.json
npm run test:all
npm run test:site
```

The example plants a carrot, waters it, harvests it and fills an order through browser inputs. The [agent harness](TESTING.md) also accepts live commands and records actions for replay. The full suite plays all nine letters, exercises co-op with two browser profiles and runs 300 plot visits.

[Contributing](CONTRIBUTING.md) · [Security](SECURITY.md) · [MIT license](LICENSE) · [Credits](CREDITS.txt)
