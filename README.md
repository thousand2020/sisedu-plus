<h1 align="center">
  <img src="assets/readme-banner.svg" alt="sisedu plus — games, dark mode, youtube, more" width="880">
</h1>

<p align="center">
  An unofficial proxy for the SIS Education school portal.
</p>

<p align="center">
  <a href="https://sisedu-plus.thousandguy.fyi"><img alt="Website" src="https://img.shields.io/badge/website-sisedu--plus-blue"></a>
  <a href="https://github.com/thousand2020/sisedu-plus/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/thousand2020/sisedu-plus"></a>
  <a href="https://github.com/thousand2020/sisedu-plus/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/thousand2020/sisedu-plus"></a>
  <a href="LICENSE"><img alt="License" src="https://img.shields.io/github/license/thousand2020/sisedu-plus"></a>
</p>

<p align="center">
  <a href="#privacy">Privacy</a> ·
  <a href="#get-started">Get started</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

## Privacy

**Your username, password, and session cookies pass through the proxy** on their way to the school portal. The proxy code does not log or store them. Render and Cloudflare may keep basic request logs.

Connect Four, DelCard, WebRacing, Sketch Relay and Odd One In use temporary rooms on the site you opened. Everyone in a room needs to use the same host, even on different networks. The server relays game messages, including drawings, answers, DelCard nicknames and chat, without saving them to a database. Share your room code only with people you want to play with.

## Games

Open [the games catalog](https://sisedu-plus.thousandguy.fyi/games/) without signing in, or choose Games in the editor settings. Select **Browse games** to close the current game. Credits and instructions open inside the catalog.

### YouTube

Choose **YouTube · Browse and play**. The starting grid shows recent public uploads from ten channels, cached in server memory for 15 minutes. Search uses the [YouTube Data API v3](https://developers.google.com/youtube/v3/docs/search/list) with strict SafeSearch and embeddable video filters when configured. Without a key, search covers the starting grid only. You can also paste a video link, or paste an 11-character ID and select **Play ID**. Select **‹ Videos** to return to your results.

1. Enable **YouTube Data API v3** in a Google Cloud project. Create an API key restricted to that API.
2. From an authenticated Cloudflare account, run `npx wrangler secret put YOUTUBE_API_KEY` for this Worker and enter the key at the prompt. Both local Wrangler and Express read `YOUTUBE_API_KEY` from the untracked `.dev.vars` file at the project root. Restart after changing the file. On Render, set the service environment variable `YOUTUBE_API_KEY`, which takes precedence over the file.
3. Deploy the updated app and confirm the search message says **Search across YouTube**. Monitor the API project's quota and rate limit the public `/games/youtube/browse` route. Never include the key in a client script, commit or URL.

When configured, the server sends queries and selected video IDs to Google and checks video status before playback. Requests may appear in hosting logs. Thumbnails load from YouTube. The official privacy-enhanced player receives the site origin and selected video ID. Playback requires a user action. The catalog opens videos inline and leaves YouTube’s own links functional. Review the [YouTube developer policies](https://developers.google.com/youtube/terms/developer-policies), including child-directed site requirements, for your audience before deployment.

### Other players

Drift n Nitro and Flip Duel support touch controls. In Open Golf, drag back from the ball and release to shoot along the preview.

The daily chess puzzle, Lichess TV and the blitz replay request data directly from [Lichess](https://lichess.org/api) when selected. Those requests omit cookies and the page address. [Simon Tatham’s 40 puzzles](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/) run locally from the site's own assets.

Sketch Relay and Odd One In support 2–8 players. Choose the same game, create a room and share the six-character code. The host keeps the answers and drawings in browser memory. Leaving mid-game resets the round and closing the host ends the room. The Casual and Tactical chess bots play locally.

Choose **Jinxed.party · Original · Guest play** under Party rooms. Enter a nickname, create a room and share its code with friends. Select **Code only** to restrict access. Jinxed runs the game servers and receives game data such as nicknames and answers. Sign-in and payments are unavailable through this player. Restarting or closing the player clears its temporary guest storage.

The Jinxed relay in `src/jinxed.cjs` serves the publisher’s live player under `/games/jinxed/`. Both hosts use an opaque sandbox and forward only guest routes to fixed destinations. Keep the frame isolated from portal cookies. Avoid logging room responses, WebSocket protocols and upstream URLs because they can contain guest reconnect tokens.

TwoPlayerGames, skribbl.io, MooMoo.io, Krunker, Neal.fun, HTMLGames and GameMonetize load inside the player only when selected. These providers may collect data and serve ads. These game frames block popups and top-level navigation.

## Get started

Cloudflare Workers serves the primary site. Use Render as a fallback if Cloudflare is unavailable. Rooms and sign-in sessions are separate on each host.

- [Open sisedu-plus on Cloudflare](https://sisedu-plus.thousandguy.fyi)
- [Open the Render fallback](https://sisedu-plus.onrender.com)

Sign in with your school account and password. To change your password, use the [official school portal](https://www.sisedu.org).

## Local development and tests

Use Node.js 22 or later. Run `npm test` (or `node --test`) from the repository root. The tests use only Node built-ins, synthetic portal fixtures and simulated sockets. They need no credentials, network access or installed packages. The room tests rebuild the Durable Object between events to check recovery from socket attachments.

- Run `npm ci` and `npm start` for the Express fallback at `http://localhost:3000`.
- Run `npx wrangler dev --local` for the Worker at `http://localhost:8787`.
- On either server, `GET /health` returns `{"status":"ok"}` without contacting the portal. This checks the server only. Check that `/plus/skin.js` returns HTTP 200 and open `/games/` for a multiplayer test.

Both servers use `src/portal.cjs` for proxy URL rewrites and asset injection, and `src/editor-navigation.cjs` for the editor guard. If portal markup changes, add a sanitized example under `test/fixtures/` before changing the matchers.

## Deploy the Cloudflare Worker

1. Run `npm test` and `npx wrangler deploy --dry-run`. Check that the binding list includes `GAME_ROOMS (GameRoom)` and `ASSETS`.
2. Use `npx wrangler login` if needed and `npx wrangler whoami` to confirm the account serving `sisedu-plus.thousandguy.fyi`.
3. Keep both migration tags in order. The first deployment of `game-rooms-v2` creates the SQLite-backed `GameRoom` namespace using `new_sqlite_classes` and deletes the old `RacingRooms` namespace. The previous relay used memory only. **Active rooms can disconnect during deployment.** Deploy during a quiet period and have players refresh before creating or joining a room.
4. Run `npx wrangler deploy` from the repository root. Wrangler applies pending migrations from `wrangler.toml`. No separate database setup is needed. Check `https://sisedu-plus.thousandguy.fyi/health`, then create and join each game from two browsers on the primary host. Leave a lobby idle, resume play and check disconnect behavior.

The Worker routes both sides of a game to the same object by game and room code. WebRacing supplies its code in the WebSocket handshake. Only live socket metadata survives [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/). No chat, moves or race logs are written to storage. Hibernating rooms accrue no duration charges. Active traffic and requests still count toward [Cloudflare usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/). Render continues to use process-local rooms.

## FAQ

### Is sisedu-plus an official school service?

sisedu-plus is an independent project and has no affiliation with or endorsement from the school. Use the proxy at your own risk. See [Privacy](#privacy) for what passes through it when you sign in.

### Why is the first page load slow?

Render’s free instance can take a moment to wake up after being idle. The first request on Cloudflare Workers can also take longer. If Cloudflare Workers stays slow on later requests, [open an issue](https://github.com/thousand2020/sisedu-plus/issues).

### Can I sign in with Google?

Google sign-in is available through the [official school portal](https://www.sisedu.org). It doesn’t work through the proxy, so sisedu-plus hides that option. Sign in to the proxy with your school account and password.

## Contributing

Issues and pull requests are welcome. The [contributing guide](CONTRIBUTING.md) covers local setup, bug reports, and pull requests.

---

Parts of the code and documentation were written with AI assistance from Claude and Codex.

## Legal

This repository contains no copies of the official school portal’s website files. The proxy retrieves the portal’s pages when requested.

Released under the [MIT License](LICENSE) and provided as is, without warranty.
