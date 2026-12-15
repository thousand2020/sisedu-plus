<h1 align="center">
  <img src="assets/readme-banner.svg" alt="sisedu-plus" width="600">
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

Connect Four, DelCard and WebRacing use temporary rooms on the site you opened. Everyone in a room needs to use the same host, even on different networks. The server relays game messages, including DelCard nicknames and chat, without saving them to a database. Share your room code only with people you want to play with.

## Games

Open [the games catalog](https://sisedu-plus.thousandguy.fyi/games/) without signing in, or choose Games in the editor settings. Select **Browse games** to close the current game. Credits and instructions open inside the catalog.

The daily chess puzzle, Lichess TV and the blitz replay request data directly from [Lichess](https://lichess.org/api) when selected. Those requests omit cookies and the page address. [Simon Tatham’s 40 puzzles](https://www.chiark.greenend.org.uk/~sgtatham/puzzles/) run locally from the site's own assets. Games marked **includes ads** load inside the player from HTMLGames or GameMonetize only when selected. These providers may collect data and serve ads. The player blocks popups and top-level navigation.

## Get started

Choose a host to open sisedu-plus.

- [Open sisedu-plus](https://sisedu-plus.thousandguy.fyi)
- [Open on Render](https://sisedu-plus.onrender.com)

Sign in with your school account and password. To change your password, use the [official school portal](https://www.sisedu.org).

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
