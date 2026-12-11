<h1 align="center">
  <img src="assets/readme-banner.svg" alt="sisedu-plus" width="600">
</h1>

<p align="center">
  An unofficial proxy for the SIS Education school portal.
</p>

<p align="center">
  <a href="https://sisedu-plus.thousandguy.fyi">Open on Cloudflare Workers</a> ·
  <a href="https://sisedu-plus.onrender.com">Open on Render</a> ·
  <a href="https://sisedu-plus.thousandguy.fyi/games">Play browser games</a>
</p>

<p align="center">
  <a href="#screenshots">Screenshots</a> ·
  <a href="#features">Features</a> ·
  <a href="#privacy">Privacy</a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#faq">FAQ</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

> [!IMPORTANT]
> Your school credentials and session cookies pass through the proxy. Read [Privacy](#privacy) before signing in.

## Screenshots

| Games catalog | 2048 |
| :---: | :---: |
| <img src="assets/games-mobile.jpg" alt="Mobile games catalog with the game selector and open-source game links" width="270"> | <img src="assets/2048-mobile.jpg" alt="2048 on a phone with a four-by-four board, score, and New Game button" width="270"> |

## Features

- **School portal access.** Open either deployment and sign in with your school account and password.
- **Browser games.** Play 2048, Hextris, chess, and other games directly in the catalog, or open one of the locally hosted standalone games. [Open the games catalog](https://sisedu-plus.thousandguy.fyi/games)
- **Two hosting options.** The same project runs as a Cloudflare Worker and as a Node.js service on Render.

## Privacy

**Your username, password, and session cookies pass through the proxy** on their way to the school portal. The proxy code does not log or store them. Render and Cloudflare may keep basic request logs.

Use the official portal to sign in directly or change your school password. [Official SIS Education portal](https://www.sisedu.org)

## Run locally

From the repository root, install the dependencies and start the Node.js proxy.

```sh
npm install
npm start
```

The proxy listens on [http://localhost:3000](http://localhost:3000). The Cloudflare Worker entry point is in [src/index.js](src/index.js), with configuration in [wrangler.toml](wrangler.toml).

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
