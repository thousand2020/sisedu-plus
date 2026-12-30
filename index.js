const anubis = require("./src/anubis.cjs");
const { publicOrigin, streamResponse } = require("./src/stream-node.cjs");
const routes = require("./src/routes.cjs");
const { TARGET, patchableType, patchBody, rewriteLocation } = require("./src/portal.cjs");
const express = require("express");
const { WebSocketServer } = require("ws");
const createRelay = require("./src/webracing.cjs");
const { createProxyMiddleware, responseInterceptor } = require("http-proxy-middleware");
const { route: tableRoute, createTableRelay } = require("./src/table-relay.cjs");

const jinxed = require("./src/jinxed-node.cjs");
const youtube = require("./src/youtube.cjs");
const fs = require("node:fs");
const { parseEnv } = require("node:util");
const crawlers = anubis.crawlerPolicy(fs.readFileSync(__dirname + "/public/robots.txt", "utf8"));
const localVars = __dirname + "/.dev.vars";
const localEnv = fs.existsSync(localVars) ? parseEnv(fs.readFileSync(localVars, "utf8")) : {};
const youtubeKey = process.env.YOUTUBE_API_KEY || localEnv.YOUTUBE_API_KEY;
const community = require("./src/community-node.cjs");
const app = express();

if (!process.env.ANUBIS_URL) app.use(anubis.assets, express.static(__dirname + "/public/anubis"));

app.use(async (req, res, next) => {
    if (process.env.ANUBIS_SECRET || process.env.ANUBIS_URL || req.path.startsWith("/.within.website/")) {
        const url = new URL(publicOrigin(req) + req.originalUrl);
        const check = await anubis.handle(req.method, url, new Headers(req.headers), process.env, req.ip, undefined, crawlers);
        if (check) {
            for (const [key, value] of check.headers) {
                if (key !== "set-cookie") res.setHeader(key, value);
            }
            res.setHeader("Set-Cookie", check.headers.getSetCookie());
            return res.status(check.status).end(Buffer.from(await check.arrayBuffer()));
        }
    }
    if (req.headers.cookie) req.headers.cookie = anubis.portalCookies(req.headers.cookie);
    next();
});

app.all("/plus/feedback", express.json({ limit: 10000 }), community.inbox(process.env.FEEDBACK_TOKEN || localEnv.FEEDBACK_TOKEN));

app.get("/games/youtube/browse", async (req, res) => {
    const url = new URL(req.originalUrl, "http://localhost");
    const result = await youtube.browse(url.searchParams, youtubeKey);
    res.set("Cache-Control", "no-store").status(result.error || 200).json(result);
});

app.use("/games/jinxed", express.raw({ type: "application/json", limit: "64kb" }), jinxed.handle);

app.get("/health", (req, res) => res.json({ status: "ok" }));

app.get("/googlee31b11090d263f9c.html", (req, res) => {
    res.sendFile(__dirname + "/src/googlee31b11090d263f9c.html");
});

app.get("/robots.txt", (req, res) => {
    res.sendFile(__dirname + "/public/robots.txt");
});

app.get("/sitemap.xml", (req, res) => {
    res.sendFile(__dirname + "/public/sitemap.xml");
});

for (const [path, status, target] of routes.redirects) {
    app.get(path, (req, res) => res.redirect(status, target));
}

app.get("/games", (req, res) => {
    res.sendFile("games/index.html", { root: __dirname + "/public" });
});

// Cloudflare reads public/_headers directly. Reuse its per-game sandbox policies.
const policies = new Map();
const headers = fs.readFileSync(__dirname + "/public/_headers", "utf8");
for (const block of headers.split(/\r?\n\s*\r?\n/)) {
    const game = block.match(/^\/games\/([\w-]+)\/\*\s*$/m)?.[1];
    const policy = block.match(/^ +Content-Security-Policy: (.+)$/mi)?.[1];
    if (game && policy) policies.set(game, policy);
}

app.all(tableRoute, (req, res) => res.sendStatus(426));
app.all("/games/chat/socket", (req, res) => res.sendStatus(426));
app.all("/games/webracing/relay", (req, res) => res.sendStatus(426));

app.use("/games", express.static(__dirname + "/public/games", {
    setHeaders(res, file) {
        const game = file.slice((__dirname + "/public/games/").length).split("/")[0];
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Content-Security-Policy", policies.get(game) || "sandbox allow-scripts; connect-src 'self'");
    },
}));

app.get(routes.delcard, (req, res) => {
    res.set("Content-Security-Policy", policies.get("delcard"));
    res.sendFile("games/delcard/index.html", { root: __dirname + "/public" });
});

// Keep the existing Express static aliases available to older clients.
app.use("/plus", express.static(__dirname + "/public", {
    setHeaders(res, file) {
        if (file.startsWith(__dirname + "/public/games/")) {
            res.setHeader("Content-Security-Policy", "sandbox allow-scripts; connect-src 'self'");
        }
    },
}));

const interceptText = responseInterceptor(async (buffer, proxyRes, req, res) => {
    res.removeHeader("content-security-policy");
    res.removeHeader("x-frame-options");
    const location = res.getHeader("location");
    if (location) res.setHeader("location", rewriteLocation(location, TARGET + req.originalUrl));
    return patchBody(buffer.toString("utf8"), proxyRes.headers["content-type"], publicOrigin(req));
});

app.use(
    "/",
    createProxyMiddleware({
        target: TARGET,
        changeOrigin: true,
        autoRewrite: true,          //fix redirect location header(s)
        cookieDomainRewrite: "",
        selfHandleResponse: true,
        on: {
            proxyReq: (proxyReq, req) => {
                if (req.headers.origin) proxyReq.setHeader("origin", TARGET);
                if (req.headers.referer) proxyReq.setHeader("referer", TARGET + req.url);
            },
            proxyRes(upstream, req, res) {
                if (req.method === "HEAD" || !patchableType(upstream.headers["content-type"] || "")) {
                    return streamResponse(upstream, req, res);
                }
                return interceptText(upstream, req, res);
            },
        },
    })
);

const server = app.listen(process.env.PORT || 3000);
const racing = new WebSocketServer({ noServer: true, maxPayload: 16384 });
const tables = new WebSocketServer({ noServer: true, maxPayload: 262144 });
const connectTable = createTableRelay();
const connectRacer = createRelay();
server.on("upgrade", (req, socket, head) => {
    if (req.url.startsWith("/games/jinxed/")) return jinxed.upgrade(req, socket, head);
    const origin = req.headers.origin;
    if (origin && ![`http://${req.headers.host}`, `https://${req.headers.host}`].includes(origin)) {
        return socket.destroy();
    }
    if (req.url === "/games/chat/socket") return community.upgrade(req, socket, head);
    if (tableRoute.test(req.url)) {
        tables.handleUpgrade(req, socket, head, (client) => connectTable(client, req.url));
    } else if (req.url === "/games/webracing/relay") {
        racing.handleUpgrade(req, socket, head, connectRacer);
    } else {
        socket.destroy();
    }
});

module.exports = server;
