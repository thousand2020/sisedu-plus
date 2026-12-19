# Sisedu Plus handoff

Updated December 16, 2026. Added arcade embeds, local games, two party rooms and editor pause on X. Changes are local. Cloudflare Workers is primary and Render is fallback.

## Start locally

Use Node.js 22 or later. Run `npm test` or `node --test` without dependencies. For local servers, run `npm ci` in a fresh checkout. Run `npm start` for Express at `http://localhost:3000` or `npx wrangler dev --local` for the Cloudflare Worker. There is no build step. Open `/games` without signing in. Portal checks require upstream connectivity and a school account.

Keep credentials, session cookies and student data out of logs, fixtures and screenshots. Sign in separately on each host.

## Portal and settings

- Both proxies use `src/portal.cjs` for HTML and JavaScript patches. Unexpected head or editor hook structures skip the affected injection. Keep mock fixtures in `test/fixtures/`.
- Resolve relative redirects against the full upstream request URL. A trailing slash on a classroom URL produces a relative 308. Both local proxies preserved the prefix and query in anonymous tests.
- All portal routes scale rem-based controls via the root font size and dispatch resize for renderers. White-to-white Tailwind gradients are disabled.

- `index.js` serves Express on Render. `src/index.js` handles Cloudflare requests. Keep redirects, injected assets and game routes consistent across both.
- `public/early.js` applies preferences before portal scripts run. `public/skin.js` inserts the Plus settings panel and editor Games category after Svelte navigation. `public/skin.css` contains the theme overrides.
- Open `/settings/plus` to reach `/settings?sisedu-plus=1`. Preferences use the `sisedu-plus:` prefix in local storage. Defaults are light mode, 100% scale, editor Games on, browser Back enabled and unsaved-work warnings off. Scale ranges from 25% to 400% in 5% steps.
- Match `/student/classroom/{classroom}/{subject}/{document}/editor` dynamically. Avoid generated Svelte class names. If Back or warnings regress after a portal update, check the navigation hook pattern in `src/editor-navigation.cjs`.

## Games and multiplayer

YouTube uses public channel feeds via `src/youtube.cjs` on Express and Workers. Search covers the loaded channels unless the optional server secret `YOUTUBE_API_KEY` is configured. No key was available during testing. Jinxed uses an isolated guest relay. See README.md for setup and privacy details.

Sketch Relay and Odd One In use separate six-character room paths and host-managed round state. These games, Connect Four and DelCard use `public/games/table-peer.js`. The Cloudflare relay negotiates automatic DelCard heartbeat replies, so quiet lobbies can hibernate. Preserve the DelCard constructor substitution documented in its credits when rebuilding.

Editor X parks the local catalog with moveBefore and restores it on reopening Games in the same document. Solo games use editor-clock.js or game-specific pause handling. Online sessions continue. External players and browsers without moveBefore close the game. Test in a signed-in editor before deployment.

TwoPlayerGames titles reached their menus. Krunker stalled and the Neal.fun embed returned 403 in Chromium. Both have local alternatives. Chess bots run locally.

Narrow editor panels use compact controls. WBWWB and Trust use `fit-stage.js` for fixed-size layouts. Open Golf converts touch gestures into mouse input.

`public/games/index.html` serves both the standalone catalog and editor iframe. Keep games playable inline. Check mute, restart, fullscreen and touch controls. Keep game credits and licenses alongside the assets. Mirror sandbox policies in `index.js` and `public/_headers`.

The Worker routes each game and code to `GAME_ROOMS` in `src/game-room.mjs`. WebRacing uses the `webracing.CODE` subprotocol on `/games/webracing/relay`. Legacy clients without that header share an isolated lobby. Refresh all clients together. Live socket attachments carry room membership, seats and race size. No game or chat history goes to storage. Render still uses `src/table-relay.cjs` and `src/webracing.cjs` in memory.

## Cloudflare deployment

1. Run `npm test`, `npx wrangler deploy --dry-run` and `npx wrangler whoami` from the project root. Use `npx wrangler login` if required.
2. Keep `webracing-v1` before `game-rooms-v2` in `wrangler.toml`. The new migration creates SQLite-backed `GameRoom` and retires the old ephemeral `RacingRooms` namespace. Deploy with `npx wrangler deploy` during a quiet period because active sockets can disconnect.
3. Check [production health](https://sisedu-plus.thousandguy.fyi/health), `/plus/skin.js`, and two-browser play after an idle period for each game. Verify the editor on a signed-in device. Do not mix hosts.

## Verification and next checks

All 28 automated tests passed. Live YouTube feeds, filtering, pagination and returning from video selection worked on Express and local Wrangler, including narrow editor frames. The optional API search used mocked responses. WebKit and Chromium verified chess, scale fixtures and golf pointer coordinates. A simulated touch shot worked in Chromium. Express and local Wrangler returned the expected health JSON, served the skin, injected all three assets on the anonymous login page and preserved a classroom redirect with its query. WebSockets exchanged messages after 12 seconds idle on both servers. Cloudflare automatic pongs, lobby departures and race seat compaction passed. Local tests simulate eviction and cannot verify production billing or edge failover.

Local Chromium verified both new party rooms and solo games on Express and Wrangler. A synthetic editor test covered X, reopening in compact and wide layouts, and document changes. Earlier mobile Chromium checks covered touch aiming, sliders, golf shots, all 40 puzzles and a synthetic editor. An earlier accelerated WebRacing test missed one scripted lap, while normal-speed checks passed. Production multiplayer and physical-device checks remain pending.
