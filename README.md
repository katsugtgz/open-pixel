# Open Pixel · Skyhaven

![Skyhaven gameplay: tending a floating farm, gathering mushrooms in Cloudroot, and rotating the camera above the islands](docs/images/skyhaven-showcase.gif)

Skyhaven is a free, open-source farming RPG. Grow crops on floating islands, trade with your neighbours, and deliver nine letters to bring the Skywhale mail route home.

**[Play online](https://katsugtgz.github.io/open-pixel/game/)** · [Offline HTML](public/index.html) · [Field guide](docs/PLAYING.md)

The online link opens the published solo build, which may be older than this branch. For an in-progress PR, use its Vercel **Preview** check. To play offline, use GitHub’s **Download raw file** on `public/index.html` and open the downloaded file in your browser. Solo saves are tied to the current browser and site. Storage for downloaded `file://` pages is browser-dependent and can disappear; export your world JSON for backup or use the online/local-server URL for a stable save origin.

## Run locally

From a checkout of this branch, install Node.js 24, then run:

```sh
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000/). To preview the landing page itself, run `npm run site` and serve the generated `dist/` directory with a static server.

## Play with friends on a LAN

Run the local server, then have friends on the same trusted network open the host’s address on port 3000. Use **Village → Co-op** and enter the same room code. Public and offline builds are solo; do not expose the LAN server to the internet. See [Security](SECURITY.md).

## Develop and contribute

Edit [`src/`](src/) and run `npm run bundle` to rebuild the offline game. Install Chromium once with `npx playwright install chromium`; run `npm run test:all` for game tests or `npm run test:site` for the landing page and offline download.

[Contributing guide](CONTRIBUTING.md) · [Test harness](TESTING.md) · [Roadmap](docs/ROADMAP.md) · [Artwork and footage](docs/ART.md) · [Credits](CREDITS.txt)

Licensed under the [MIT License](LICENSE).
