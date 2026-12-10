# sisedu-plus handoff

sisedu-plus is an unofficial proxy for the SIS Education school portal. The Express entry point is `index.js` on Render. The Cloudflare Worker entry point is `src/index.js`, with static assets configured in `wrangler.toml`. The Worker maps `/plus/` asset URLs to `public/`, where `skin.js` hides the Google sign-in button.

## Games

`public/games/index.html` is the shared `/games` page. The switcher includes Chess, Checkers, 2048, Hextris, and three games by Nicky Case. Chess and Checkers support two players on one touchscreen. Players run in sandboxed frames. The Nicky Case games start muted and use the shared audio controls. Fullscreen keeps the player controls available and falls back to an expanded view if the browser declines fullscreen. Credits and licenses are in each game’s asset directory.

The latest games commit is `d676453`. Chromium tests on local Express and Wrangler covered chess checkmate, forced checkers captures, 2048 swipes, Hextris taps, and fullscreen. The audio test measured silence before unmuting and after muting, including when a game tried to resume sound.

## Deployment and pending work

- [Render games](https://sisedu-plus.onrender.com/games) showed both 2048 and Hextris in the live switcher on December 11, 2026.
- [Cloudflare Worker games](https://sisedu-plus.thousand-ccd.workers.dev/games) did not show both new options during the same check. Verify the deployed revision.
- README edits, legal copy, and the transparent IBM Plex Mono sequoia banner are uncommitted. The README references `assets/readme-banner.svg`, so include the banner if publishing those edits.
- uBlock Origin blocked requests to the upstream portal’s Sentry hostname during focus changes. The payload and its connection to portal breakage remain unverified.
