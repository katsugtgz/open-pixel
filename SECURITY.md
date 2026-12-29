# Security and privacy

Security fixes target the current Skyhaven code on the main branch.

## Where data lives

- Solo progress is stored in the browser. Anyone with access to an exported world can read its contents. Keep personal saves out of public issues and pull requests.
- The optional playtest URL uses a separate local farm, preferences and notes. Only explicitly saved notes include the selected tool, location, day, gold, energy, seed counts, ripe count, pinned clock, wine and delivery counts, selected market quote, batch names, cellar deadline, recent sound cue and player feedback. Review downloaded notes for personal information before sharing.
- The website serves the static game. It does not need credentials or a database.
- The optional Express server trusts the players on its network. Room codes select a shared beacon. They provide no authentication. Players share their chosen names, positions, greetings and goal progress. Beacon milestones are written to the host’s data directory.
- The public deployment contains only static files built in `dist/`. It has no room, world or crest API.

## Report a problem

Use GitHub’s private vulnerability reporting option when available, or contact a maintainer privately. Include the affected version, browser, steps to reproduce and expected behavior. Remove credentials, personal data and private network addresses.

## Hosting boundaries

The LAN service accepts same-origin browser updates, caps beacon JSON at 2 KiB and limits POSTs per client address. These limits help with accidental bursts. A room code does not prove identity. Keep the host on a trusted LAN or private network. Never forward this service directly to the internet.

Garden invitations start off. Each invited connection receives the 25 plot states and temporary bed identifiers, and can request one watering. The owner rechecks the crop before applying it. Invitations are held in memory and end on revocation, leave, connection expiry or server restart. This convenience for trusted players does not establish identity. Gold, inventory and save files stay local. The legacy editor routes are disabled by default. Only enable `SKYHAVEN_LEGACY_EDITOR=1` for a trusted development session.

### Future public hosting

A public service needs server-owned game state, authenticated players, scoped guest access, quotas and moderation. For higher-risk joins, [Turnstile's free plan](https://developers.cloudflare.com/turnstile/plans/) is a possible challenge provider. Enforce [server-side verification](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) before admission, handle expiry and retries and keep secrets on the host. Never challenge a movement tick. A challenge alone cannot handle traffic floods. Plan [network DDoS protection](https://developers.cloudflare.com/ddos-protection/about/) and [request limits](https://developers.cloudflare.com/waf/rate-limiting-rules/) separately. No public multiplayer endpoint or challenge provider is enabled in this release.
