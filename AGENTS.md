# Repository Guidelines

## Project Structure

- `index.js` is the CommonJS entry point for the Node.js and Express proxy. It forwards requests to the school portal, rewrites redirects and response content, and injects browser assets.
- `src/index.js` is the Cloudflare Worker entry point. `wrangler.toml` configures the Worker and its asset binding.
- `public/` contains browser assets served at `/plus/`, including `skin.js`, `skin.css`, and `early.js`.
- `package.json` declares dependencies and the start command. `README.md` describes usage, hosting, and privacy.

## Local Development

Run `npm install` from the repository root to install dependencies, then run `npm start` to start the proxy at `http://localhost:3000`. Set a different port with `PORT=3001 npm start`. Browsing proxied pages requires connectivity to the upstream portal. The project has no separate build step.

## Coding Style

Use four-space indentation, double quotes, and semicolons in JavaScript. Keep server code in CommonJS and browser assets in plain JavaScript. Name functions and variables in camelCase and use descriptive filenames for new assets. Match the surrounding code and keep formatting changes scoped to the lines you edit. The project has no configured linter or formatter.

## Testing

There is no automated test suite or coverage threshold. Run `node --check index.js` and `node --check public/skin.js` for syntax checks. With the server running, verify that `/plus/skin.js` returns HTTP 200. For proxy changes, manually check redirects and asset loading on affected pages. For UI changes, check browser behavior on the affected page. Keep credentials, session cookies, and student data out of logs, fixtures, and screenshots.

## Commits and Pull Requests

Recent commits use short, plain summaries such as `edit readme.md` and `bugfix #3`. Describe the specific change in the subject and reference the issue when applicable. In the pull request, describe the affected behavior, link related issues, and list the checks you ran. Include redacted before-and-after screenshots for visible changes when helpful.
