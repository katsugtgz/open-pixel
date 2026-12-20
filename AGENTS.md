# Open Pixel development

- Work in src/, server/, scripts/ and tests/. Use Node.js 24 and npm ci.
- Keep solo play functional from a downloaded public/index.html without a network. Limit shared beacon functionality to the local Express host.
- Run npm run bundle after editing game sources. Include the updated public/index.html and src/utilities.css when they change.
- Use TESTING.md to exercise real browser inputs. Keep the campaign playable from an empty save. Test migrations when changing persisted fields.
- Run npm run test:all for release checks. Keep the bundled file stable while browser tests are running.
- Keep private saves, room data, local worktrees, test captures and configuration outside commits.
