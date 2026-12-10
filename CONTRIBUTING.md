# Contributing to sisedu-plus

Issues and pull requests are welcome.

## Report an issue

Include the deployment you used (Render or Cloudflare Workers), the affected page, steps to reproduce the problem, and what you expected to happen. Remove credentials, session cookies, and student information from logs and screenshots.

## Run locally

Use `npm install` to install the Node.js dependencies, then run `npm start` and open `http://localhost:3000`. The Node proxy used by Render starts from `index.js`. The Cloudflare Worker starts from `src/index.js` and uses `wrangler.toml`. Both serve assets from `public/`.

## Submit a pull request

Keep each pull request focused on one change. Describe what changed and why, link any related issue, and list the checks you ran. Include redacted screenshots when they help explain a visual change.

For JavaScript changes, run `node --check` on the files you edited and verify the affected behavior in a browser. If a change affects shared assets or proxy behavior on both deployments, check both targets and mention any verification you could not complete.
