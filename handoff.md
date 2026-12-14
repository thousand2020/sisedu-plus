# Sisedu Plus handoff

Updated December 14, 2026. The latest application commit is `5a946a9` on `master`. It adds WebRacing multiplayer and fixes dark mode on the student dashboard.

## Start locally

Use Node.js 22 and run `npm ci` in a fresh checkout. Run `npm start` for Express at `http://localhost:3000` or `npx wrangler dev --local` for the Cloudflare Worker. There is no build step. Open `/games` without signing in. Portal checks require upstream connectivity and a school account.

Keep credentials, session cookies and student data out of logs, fixtures and screenshots. Sign in separately on each host.

## Portal and settings

- `index.js` serves Express on Render. `src/index.js` handles Cloudflare requests. Keep redirects, injected assets and game routes consistent across both.
- `public/early.js` applies preferences before portal scripts run. `public/skin.js` inserts the Plus settings panel and editor Games category after Svelte navigation. `public/skin.css` contains the theme overrides.
- Open `/settings/plus` to reach `/settings?sisedu-plus=1`. Preferences use the `sisedu-plus:` prefix in local storage. Defaults are light mode, 100% scale, editor Games on, browser Back enabled and unsaved-work warnings off. Scale ranges from 25% to 400% in 5% steps.
- Match `/student/classroom/{classroom}/{subject}/{document}/editor` dynamically. Avoid generated Svelte class names. If Back or warnings regress after a portal update, check the navigation hook pattern in `src/editor-navigation.cjs`.

## Games and multiplayer

`public/games/index.html` serves both the standalone catalog and editor iframe. Keep games playable inline. Check mute, restart, fullscreen and touch controls. Keep game credits and licenses alongside the assets. Mirror sandbox policies in `index.js` and `public/_headers`.

WebRacing uses `/games/webracing/relay` and shared room logic in `src/webracing.cjs`. Express uses `ws`. Cloudflare uses the `RACING_ROOMS` Durable Object binding and `webracing-v1` migration in `wrangler.toml`. Players need the same host and a four-character room code. Rooms are temporary. Lap records stay in the browser.

## Verification and next checks

Run `node --check index.js`, `node --check public/skin.js` and `git diff --check`. Confirm `/plus/skin.js` returns HTTP 200. There is no automated test suite in the repository.

- Firefox checks covered signed-in `/student` text contrast and WebRacing in an editor-sized player. Recheck the clock, schedule, announcements and cards in both themes after portal changes.
- Four simulated clients stayed synchronized for 45 seconds at normal speed on Express and local Wrangler. An accelerated Wrangler run missed a scripted lap. Lobby departures and mid-race disconnects passed separately.
- Production verification is pending. On [Cloudflare](https://sisedu-plus.thousandguy.fyi/games) and [Render](https://sisedu-plus.onrender.com/games), open WebRacing in two browsers, create and join a room on the same host, then start a race. Check that the remaining player can continue after the other disconnects.
