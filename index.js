const anubis = require("./src/anubis.cjs");
const { permitsPortalRequest, portalHeaders } = require("./src/portal-security.cjs");
const { publicOrigin, streamResponse } = require("./src/stream-node.cjs");
const { mountStaticRoutes } = require("./src/static-node.cjs");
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
app.disable("x-powered-by");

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

const pictures = require("./src/shared-pictures.cjs");
app.post(pictures.path, express.json({ limit: pictures.maxBytes }), community.pictureHandler(process.env.THEME_RELAY_KEY));

const themes = require("./src/theme-catalog.cjs");
app.all(themes.path, express.json({ limit: themes.maxBytes }),
    community.themeHandler(process.env.THEME_DB || __dirname + "/.themes.sqlite", process.env.THEME_RELAY_KEY));

app.all("/plus/feedback", express.json({ limit: 10000 }), community.inbox(process.env.FEEDBACK_TOKEN || localEnv.FEEDBACK_TOKEN));

app.get("/games/youtube/browse", async (req, res) => {
    const url = new URL(req.originalUrl, "http://localhost");
    const result = await youtube.browse(url.searchParams, youtubeKey);
    res.set("Cache-Control", "no-store").status(result.error || 200).json(result);
});

app.use("/games/jinxed", express.raw({ type: "application/json", limit: "64kb" }), jinxed.handle);

app.get("/health", (req, res) => res.json({ status: "ok" }));

mountStaticRoutes(app);

const interceptText = responseInterceptor(async (buffer, proxyRes, req, res) => {
    const location = res.getHeader("location");
    if (location) res.setHeader("location", rewriteLocation(location, TARGET + req.originalUrl));
    return patchBody(buffer.toString("utf8"), proxyRes.headers["content-type"], publicOrigin(req));
});

app.use(
    "/",
    (req, res, next) => {
        if (!permitsPortalRequest(req.method, publicOrigin(req), req.get("origin"),
            req.get("referer"), req.get("sec-fetch-site"))) return res.sendStatus(403);
        next();
    },
    createProxyMiddleware({
        target: TARGET,
        changeOrigin: true,
        autoRewrite: true,
        cookieDomainRewrite: "",
        selfHandleResponse: true,
        on: {
            proxyReq: (proxyReq, req) => {
                if (req.headers.origin) proxyReq.setHeader("origin", TARGET);
                if (req.headers.referer) proxyReq.setHeader("referer", TARGET + req.url);
            },
            proxyRes(upstream, req, res) {
                const headers = upstream.headers;
                portalHeaders(name => headers[name], (name, value) => { headers[name] = value; },
                    name => { delete headers[name]; });
                if (req.method === "HEAD" || !patchableType(upstream.headers["content-type"] || "")) {
                    return streamResponse(upstream, req, res);
                }
                return interceptText(upstream, req, res);
            },
        },
    })
);

// Parser errors can contain submitted text. Keep them out of logs and responses.
app.use((error, req, res, next) => {
    if (res.headersSent) return res.destroy();
    const status = error.status;
    res.sendStatus(Number.isInteger(status) && status >= 400 && status < 500 ? status : 500);
});

const server = app.listen(process.env.PORT || 3000);
const racing = new WebSocketServer({ noServer: true, maxPayload: 16384 });
const tables = new WebSocketServer({ noServer: true, maxPayload: 262144 });
const connectTable = createTableRelay();
const connectRacer = createRelay();
server.on("upgrade", (req, socket, head) => {
    if (req.url.startsWith("/games/jinxed/")) return jinxed.upgrade(req, socket, head);
    const origin = req.headers.origin;
    if (origin !== publicOrigin(req)) {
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
