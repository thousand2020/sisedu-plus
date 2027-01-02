# Contributing to sisedu-plus

[Report an issue](#report-an-issue) · [Run locally](#run-locally) · [Submit a pull request](#submit-a-pull-request) · [Deploy the Worker](#deploy-the-cloudflare-worker)

## Report an issue

**Remove credentials, session cookies, and student information** from examples, logs, and screenshots before sharing them.

[Open an issue](https://github.com/thousand2020/sisedu-plus/issues) and include the following details.

- Which host you used (Cloudflare Workers, Render, or a local server)
- The affected page and steps to reproduce the problem
- What you expected and what happened instead

## Run locally

Use Node.js 22 or later. From the repository root, run the tests with `npm test` or `node --test`. They use Node built-ins, synthetic portal fixtures, and simulated sockets. They run offline without credentials or installed dependencies.

Choose the server that matches your change. Both serve files from `public/`. Proxied school pages require access to the upstream portal.

### Express on Render

```sh
npm ci
npm start
```

Open [localhost:3000](http://localhost:3000). To use another port, run `PORT=3001 npm start`. The entry point is `index.js`.

### Cloudflare Worker

```sh
npx wrangler dev --local
```

Open [localhost:8787](http://localhost:8787). The Worker starts in `src/index.js` and uses the bindings in `wrangler.toml`.

### Check your changes

1. Open `/health` on the local server. Expect `{"status":"ok"}`. This checks the server without contacting the portal.
2. Verify that `/plus/skin.js` returns HTTP 200. For proxy changes, check redirects and asset loading on the affected page.
3. For multiplayer changes, open `/games/` in two browsers on the same host. Create a room in one and join it in the other.

Both servers use `src/portal.cjs` for URL rewrites and asset injection and `src/editor-navigation.cjs` for the editor guard. When portal markup changes, add a sanitized example under `test/fixtures/` before updating the matchers.

### Automated checks

Run `npm test` for the offline unit suite. CI also uses Node 24 with `npm ci --ignore-scripts` and the following checks.

- `npm run lint` runs a pinned ESLint version through npx, including semicolon and whitespace checks. First use requires registry access.
- `npm run test:hosts` checks Express on a temporary port and imports the Worker with a local assets binding. Run `node scripts/check-hosts.mjs --worker-only` to check just the Worker routes. These checks do not start Durable Objects.
- `npm run test:browser` needs Firefox on PATH and local loopback access. It uses a disposable profile and synthetic login and settings markup. It never signs in.

Keep shared redirects, the DelCard matcher and Worker asset list in `src/routes.cjs`. Express reads the game sandbox directives from `public/_headers` on startup. Use a separate block for each game and restart Express after edits. Portal settings live in `public/plus-settings.js`, which loads before `skin.js`.

## Submit a pull request

Keep each pull request focused on one change.

- Describe what changed and why. Link any related issue.
- Run `node --check` on each edited JavaScript file and verify the affected behavior in a browser.
- Check both deployments when shared assets or proxy behavior affect both. List the checks you ran and any you couldn’t complete.
- Include redacted before-and-after screenshots when they help explain a visual change.

## Configure YouTube search

Without a key, search covers recent uploads from ten channels. Each instance caches feeds in memory for 15 minutes and shares concurrent refreshes. A failed refresh retains older uploads and delays the next attempt for 30 seconds. Search queries are not cached here.

1. Enable the [YouTube Data API v3](https://developers.google.com/youtube/v3/docs/search/list) in a Google Cloud project. Restrict the API key to that API.
2. Set `YOUTUBE_API_KEY` for your environment using the instructions below.
3. Restart locally or deploy the updated app. Open YouTube in the catalog and check for **Search across YouTube**.

**Keep the key out of client scripts, commits, and URLs.**

- **Local development** — Put `YOUTUBE_API_KEY` in the untracked `.dev.vars` file at the repository root. Both Express and Wrangler read it.
- **Cloudflare** — Sign in to Wrangler, run `npx wrangler secret put YOUTUBE_API_KEY`, and enter the key at the prompt.
- **Render** — Set the service environment variable `YOUTUBE_API_KEY`. It takes precedence over the file.

Search uses strict SafeSearch and filters for embeddable videos. Monitor API quota and rate-limit the public `/games/youtube/browse` route. Keep playback inline and preserve YouTube’s links. Review the [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies), including requirements for child-directed sites, before deploying.

## Manage feedback

Open `/games/chat/inbox.html` on your deployment to review or delete feedback. Set a random `FEEDBACK_TOKEN` of at least 24 characters first. Keep the token out of URLs, source files, and logs. Only use HTTPS or localhost.

- **Cloudflare** — Run `npx wrangler secret put FEEDBACK_TOKEN`. The inbox uses SQLite in a dedicated `Community` Durable Object.
- **Express** — Set the service environment variable. The inbox uses a private `.feedback.json` file outside the public directory. Operations are queued per process. Use a single writer per file. An ephemeral filesystem can lose entries on restart or redeploy.
- **Local development** — Set the token in the untracked `.dev.vars` file and restart the server.

Each host accepts submissions even before a token is configured. Reading and deleting require the token. Review and delete resolved entries regularly. At 200 entries the inbox stops accepting new submissions. The server temporarily tracks source addresses in memory to limit submissions.

### Sync feedback to a private Google Sheet

The optional [Google Apps Script](integrations/feedback.gs) copies feedback from the primary Cloudflare site. It uses the existing inbox endpoint and requires no public webhook. For Render, use a separate sheet and change `inboxUrl` to the Render origin with the same path.

1. Configure `FEEDBACK_TOKEN` on the site as described above. Confirm the maintainer inbox opens with that token.
2. [Create a Google Sheet](https://sheets.new) in a private folder. Keep **General access** set to **Restricted**. Only the owner should have edit access because spreadsheet editors can access the bound script and its secrets.
3. Open **Extensions → Apps Script**. Replace the starter code with the full contents of [feedback.gs](integrations/feedback.gs) and save.
4. In **Project Settings → Script Properties**, add `FEEDBACK_TOKEN` with the same value as the site's secret. Keep it out of the script and sheet cells.
5. Return to the editor, choose `installFeedbackSync`, click **Run**, and authorize the script. The first successful run creates a **Feedback** tab with the current inbox entries. A timer then checks for new submissions every five minutes.
6. Submit a test suggestion without personal details. Run `syncFeedback` manually or wait for the timer. Check that the entry appears once. Review **Executions** if a sync fails.

Keep the first four headings and submission IDs intact. Received times use Malaysia time (UTC+8). The script appends new IDs and preserves your private notes in column E. After confirming entries have synced, delete resolved items in the site inbox to stay below its 200-entry limit. To remove an entry from both places, delete it in the inbox first, then remove its row. Otherwise the next sync restores the row.

To stop syncing, remove the `syncFeedback` trigger in Apps Script and delete the script property. Existing spreadsheet rows remain until you delete them.

### Track feedback in GitHub Issues

The Feedback tab uses column F for **Status** and column G for **GitHub issue**. If you already use these columns, move your data before updating the script.

- **New** — Select **Create issue** to open a draft in the public [sisedu-plus repository](https://github.com/thousand2020/sisedu-plus/issues). Write a public title and summary without student information. Leave the hidden reference comment in the body. The draft contains only a random reference. You decide whether to submit it.
- **Open** or **Closed** — The next sync replaces the draft link with the matching issue number and refreshes its state every five minutes. To link an existing issue or repair a missing reference, paste its number or full repository issue URL into column G.
- **Not found** or **Check link** — Verify the issue belongs to this repository and isn’t a pull request. Clear the cell to generate a fresh draft.

The sync reads public GitHub issues without sending feedback or the inbox token. If GitHub rate limits requests, set an optional `GITHUB_READ_TOKEN` in Script Properties with read-only Issues access to this repository. A GitHub lookup failure leaves the previous statuses intact. The inbox import runs first.

## Deploy the Cloudflare Worker

**Active rooms can disconnect during deployment.** Choose a quiet period and ask players to refresh before creating or joining a room afterward.

1. Run `npm test` and `npx wrangler deploy --dry-run`. Check for the `GAME_ROOMS` binding to `GameRoom`, the `COMMUNITY` binding to `Community`, and the `ASSETS` binding.
2. Run `npx wrangler login` if needed. Use `npx wrangler whoami` to confirm the account serving `sisedu-plus.thousandguy.fyi`.
3. Keep the migrations in order in `wrangler.toml` — `webracing-v1`, `game-rooms-v2`, then `community-v1`. The third migration creates the SQLite-backed `Community` namespace for feedback and public chatrooms. The first deployment of the second migration creates the SQLite-backed `GameRoom` namespace with `new_sqlite_classes` and deletes the old in-memory relay’s `RacingRooms` namespace.
4. Run `npx wrangler deploy` from the repository root. Wrangler applies pending migrations automatically. No separate database setup is needed.
5. Check the [production health endpoint](https://sisedu-plus.thousandguy.fyi/health). For each room game, create and join a room from two browsers on the primary host. Leave the lobby idle, resume play, and test disconnects.

Student chat uses one `Community` object per public chatroom (A–F). Verify that two people in the same room can exchange messages, that another room receives none, and that leaving doesn’t disconnect others. Chat messages stay out of storage. Express keeps chat rooms in process memory.

### How rooms recover

The Worker routes players to the same Durable Object by game and room code. WebRacing sends its code in the WebSocket handshake. Only live socket metadata survives [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). Room tests rebuild the object between events to verify recovery from socket attachments.

The Worker writes no chat, moves, or race logs to storage. Hibernating rooms incur no duration charges. Active traffic and requests count toward [Cloudflare usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/). Render keeps rooms in process memory.

### Keep Jinxed guest sessions isolated

The relay in `src/jinxed.cjs` serves the publisher’s live player at `/games/jinxed/`. Both hosts use an opaque sandbox and forward only guest routes to fixed destinations. Keep the frame isolated from portal cookies. Room responses, WebSocket protocols, and upstream URLs can contain guest reconnect tokens. Keep them out of logs.

## Theme catalog

Cloudflare stores the catalog in the existing Community Durable Object under the name `theme-catalog`. Render forwards catalog requests to the primary Worker. Set the same random `THEME_RELAY_KEY` (at least 32 characters) as a Worker secret and a Render environment variable. The relay sends a keyed visitor identifier for upload limits and strips portal cookies. It returns an error if the Worker is unavailable. Local Express uses `.themes.sqlite` or `THEME_DB` when the key is unset. The tables are created on first use.

The upload check runs locally without API keys. Each challenge allows one attempt in three minutes. Each network address can request 20 codes in three minutes and publish once every 30 seconds. The next challenge request clears expired records, including address hashes. The catalog holds up to 500 themes.

Run `node --test test/theme-catalog.test.mjs` for the Worker routing and SQLite tests. Run `npm run test:browser` for the Firefox upload, search, review and removal flow. The audio samples are bundled. To regenerate them, install eSpeak NG and FFmpeg and run `node scripts/theme-voices.cjs`.
