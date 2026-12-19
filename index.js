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
const localVars = __dirname + "/.dev.vars";
const localEnv = fs.existsSync(localVars) ? parseEnv(fs.readFileSync(localVars, "utf8")) : {};
const youtubeKey = process.env.YOUTUBE_API_KEY || localEnv.YOUTUBE_API_KEY;
const community = require("./src/community-node.cjs");
const app = express();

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

app.get("/plus/settings", (req, res) => {
    res.redirect(308, "/settings/plus");
});

app.get("/settings/plus", (req, res) => {
    res.redirect("/settings?sisedu-plus=1");
});

app.get("/games", (req, res) => {
    res.sendFile("games/index.html", { root: __dirname + "/public" });
});

const standaloneGameHeaders = {
    chat: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin allow-forms; default-src 'self'; connect-src 'self'; form-action 'none'; base-uri 'none'",
    },
    party: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; script-src 'self'; connect-src 'self'",
    },
    board: {
        "Content-Security-Policy": "sandbox allow-scripts; connect-src 'self' https://lichess.org/api/puzzle/daily https://lichess.org/api/tv/feed https://lichess.org/api/tv/blitz/feed https://lichess.org/game/export/MPJcy1JW",
    },
    puzzles: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin allow-downloads; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'",
    },
    webracing: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; script-src 'self'; connect-src 'self'",
    },
    "open-golf": {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; connect-src 'self'",
    },
    snake: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; script-src 'self'; connect-src 'none'",
    },
    "connect-four": {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; script-src 'self'; connect-src 'self'",
    },
    delcard: {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin; script-src 'self'; connect-src 'self'",
    },
    "clone-dash": {
        "Content-Security-Policy": "sandbox allow-scripts allow-same-origin allow-downloads; connect-src 'self'",
    },
};

app.all(tableRoute, (req, res) => res.sendStatus(426));
app.all("/games/chat/socket", (req, res) => res.sendStatus(426));
app.all("/games/webracing/relay", (req, res) => res.sendStatus(426));

app.use("/games", express.static(__dirname + "/public/games", {
    setHeaders(res, file) {
        const game = file.slice((__dirname + "/public/games/").length).split("/")[0];
        res.setHeader("Access-Control-Allow-Origin", "*");
        res.setHeader("Content-Security-Policy", "sandbox allow-scripts; connect-src 'self'");
        if (Object.hasOwn(standaloneGameHeaders, game)) {
            for (const [name, value] of Object.entries(standaloneGameHeaders[game])) {
                res.setHeader(name, value);
            }
        }
    },
}));

app.get(/^\/games\/delcard\/(?:join|stats|(?:game|games|decks|dice|lab)(?:\/[\w-]+)*)\/?$/, (req, res) => {
    res.set(standaloneGameHeaders.delcard);
    res.sendFile("games/delcard/index.html", { root: __dirname + "/public" });
});

app.use("/plus", express.static("public", {
    setHeaders(res, file) {
        if (file.startsWith(__dirname + "/public/games/")) {
            res.setHeader("Content-Security-Policy", "sandbox allow-scripts; connect-src 'self'");
        }
    },
}));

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
            proxyRes: responseInterceptor(async (buffer, proxyRes, req, res) => {
                res.removeHeader("content-security-policy");
                res.removeHeader("x-frame-options");
                const location = res.getHeader("location");
                if (location) res.setHeader("location", rewriteLocation(location, TARGET + req.originalUrl));

                const type = String(proxyRes.headers["content-type"] || "");
                if (!patchableType(type)) return buffer;
                return patchBody(buffer.toString("utf8"), type, "https://" + req.headers.host);
            }),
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
