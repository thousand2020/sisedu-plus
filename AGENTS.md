# Repository guidelines

Keep credentials, session cookies, and student data out of logs, fixtures, and screenshots. Use synthetic data when reproducing portal issues.

## Find the relevant code

- **Express and Render** — `index.js` starts the CommonJS proxy and forwards requests to the school portal.
- **Cloudflare Workers** — `src/index.js` is the ES module entry point. `wrangler.toml` defines asset and game room bindings and migrations.
- **Shared portal behavior** — `src/portal.cjs` rewrites redirects and response content and injects browser assets. `src/editor-navigation.cjs` guards editor navigation.
- **Browser assets** — `public/` contains `skin.js`, `skin.css`, and `early.js`, served under `/plus/`. Games live in `public/games/`.
- **Tests** — `test/` contains Node tests. Add sanitized portal examples to `test/fixtures/` before changing markup matchers.
- **Documentation** — [README.md](README.md) covers usage and privacy. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, verification, and deployment.

## Run locally

Use Node.js 22 or later from the repository root. The project has no separate build step. See `package.json` for dependencies and scripts.

- **Express** — Run `npm install`, then `npm start`. Open [localhost:3000](http://localhost:3000). Use `PORT=3001 npm start` to change the port.
- **Worker** — Run `npx wrangler dev --local` and open [localhost:8787](http://localhost:8787).

Proxied pages require connectivity to the upstream portal. Tests run offline.

## Match the surrounding code

- Use four-space indentation, double quotes, and semicolons in JavaScript.
- Keep the Node server in CommonJS, the Worker entry point in ES modules, and browser assets in plain JavaScript.
- Use camelCase for functions and variables. Give new assets descriptive filenames.
- Limit formatting changes to edited lines. The project has no configured linter or formatter.

## Verify changes

Run the test suite and syntax checks from the repository root.

```sh
npm test
node --check index.js
node --check public/skin.js
```

Run `node --check` on any other JavaScript files you edited. There’s no coverage threshold.

- **Server** — With the server running, check that `/health` returns `{"status":"ok"}` and `/plus/skin.js` returns HTTP 200.
- **Proxy** — Check redirects and asset loading on affected pages. Verify shared behavior on both hosts.
- **Interface** — Open the affected page in a browser and exercise the changed controls.
- **Multiplayer** — Create and join a room from two browsers on the same host. Check idle recovery and disconnects.

## Commit and describe the change

Use a short, specific commit subject. Reference the issue when applicable.

In the pull request, describe the affected behavior, link related issues, and list checks you ran or couldn’t complete. Include redacted before-and-after screenshots for visible changes when helpful.
