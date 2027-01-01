const express = require("express");
const { join, sep } = require("node:path");
const { readFileSync } = require("node:fs");
const routes = require("./routes.cjs");
const { route: tableRoute } = require("./table-relay.cjs");

const publicRoot = join(__dirname, "..", "public");
const gamesRoot = join(publicRoot, "games");
const defaultSandbox = "sandbox allow-scripts; connect-src 'self'";

// Cloudflare reads public/_headers directly. Reuse its per-game sandbox policies.
const policies = new Map();
const headers = readFileSync(join(publicRoot, "_headers"), "utf8");
for (const block of headers.split(/\r?\n\s*\r?\n/)) {
    const game = block.match(/^\/games\/([\w-]+)\/\*\s*$/m)?.[1];
    const policy = block.match(/^ +Content-Security-Policy: (.+)$/mi)?.[1];
    if (game && policy) policies.set(game, policy);
}

function mountStaticRoutes(app) {
    app.get("/googlee31b11090d263f9c.html", (req, res) => {
        res.sendFile(join(__dirname, "googlee31b11090d263f9c.html"));
    });

    app.get("/robots.txt", (req, res) => {
        res.sendFile(join(publicRoot, "robots.txt"));
    });

    app.get("/sitemap.xml", (req, res) => {
        res.sendFile(join(publicRoot, "sitemap.xml"));
    });

    for (const [path, status, target] of routes.redirects) {
        app.get(path, (req, res) => res.redirect(status, target));
    }

    app.get("/games", (req, res) => {
        res.sendFile("games/index.html", { root: publicRoot });
    });

    app.all(tableRoute, (req, res) => res.sendStatus(426));
    app.all("/games/chat/socket", (req, res) => res.sendStatus(426));
    app.all("/games/webracing/relay", (req, res) => res.sendStatus(426));

    app.use("/games", express.static(gamesRoot, {
        setHeaders(res, file) {
            const game = file.slice((gamesRoot + sep).length).split(sep)[0];
            res.setHeader("Access-Control-Allow-Origin", "*");
            res.setHeader("Content-Security-Policy", policies.get(game) || defaultSandbox);
        },
    }));

    app.get(routes.delcard, (req, res) => {
        res.set("Content-Security-Policy", policies.get("delcard"));
        res.sendFile("games/delcard/index.html", { root: publicRoot });
    });

    // Keep the existing Express static aliases available to older clients.
    app.use("/plus", express.static(publicRoot, {
        setHeaders(res, file) {
            if (file.startsWith(gamesRoot + sep)) {
                res.setHeader("Content-Security-Policy", defaultSandbox);
            }
        },
    }));
}

module.exports = { mountStaticRoutes, policies };
