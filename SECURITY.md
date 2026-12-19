# Security and privacy

Security fixes target the current Skyhaven code on the main branch.

## Where data lives

- Solo progress is stored in the browser. Anyone with access to an exported world can read its contents. Keep personal saves out of public issues and pull requests.
- The website serves the static game. It does not need credentials or a database.
- The optional Express server trusts the players on its network. Room codes select a shared beacon. They provide no authentication. Players share their chosen names, positions, greetings and goal progress. Beacon milestones are written to the host’s data directory.
- The server also provides unauthenticated world and crest endpoints. Run it only on a trusted private network. For public hosting, serve only the contents of the public directory.

## Report a problem

Use GitHub’s private vulnerability reporting option when available, or contact a maintainer privately. Include the affected version, browser, steps to reproduce and expected behavior. Remove credentials, personal data and private network addresses.
