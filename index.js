const configureEditorNavigation = require("./src/editor-navigation.cjs");
const express = require("express");
const { WebSocketServer } = require("ws");
const createRelay = require("./src/webracing.cjs");
const { createProxyMiddleware, responseInterceptor } = require("http-proxy-middleware");
const { route: tableRoute, createTableRelay } = require("./src/table-relay.cjs");

const TARGET = "https://www.sisedu.org";
const app = express();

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
    cookieDomainRewrite: "",    //yummy cookies
    selfHandleResponse: true,   //need for editing responses
    on: {
        //tricks sveltekit into thinking its the portal
        proxyReq: (proxyReq, req) => {
            if (req.headers.origin) proxyReq.setHeader("origin", TARGET);
            if (req.headers.referer) proxyReq.setHeader("referer", TARGET + req.url);
        },

        proxyRes: responseInterceptor(async (buffer, proxyRes, req, res) => {
            //loose the headers that would block injected code
            res.removeHeader("content-security-policy");
            res.removeHeader("x-frame-options");

            //keep redirects inside the proxy
            const loc = res.getHeader("location");
            if (loc) {
                try {
                    // SvelteKit removes trailing slashes with relative redirects such as ../12345.
                    const u = new URL(String(loc), TARGET + req.originalUrl);
                    if (u.host === new URL(TARGET).host) {
                        res.setHeader("location", u.pathname + u.search + u.hash);
                    }
                } catch (e) {}
            }

            const type = String(proxyRes.headers["content-type"] || "");
            const isHtml = type.includes("text/html");
            const isJs = type.includes("javascript");
            if (!isHtml && !isJs) return buffer;

            const publicUrl = "https://" + req.headers.host;
            let body = buffer.toString("utf8");
            body = body.split(TARGET).join(publicUrl); //point absolute links at the proxy

            if (isJs) body = configureEditorNavigation(body);
            if (isHtml) {
                body = body.replace(/<head[^>]*>/, (tag) => tag + '<script src="/plus/early.js"></script>');
                const inject =
                '<link rel="stylesheet" href="/plus/skin.css">' +
                '<script src="/plus/skin.js" defer></script>';
                body = body.replace("</head>", inject + "</head>");
            }
            return body;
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
    const origin = req.headers.origin;
    if (origin && ![`http://${req.headers.host}`, `https://${req.headers.host}`].includes(origin)) {
        return socket.destroy();
    }
    if (tableRoute.test(req.url)) {
        tables.handleUpgrade(req, socket, head, (client) => connectTable(client, req.url));
    } else if (req.url === "/games/webracing/relay") {
        racing.handleUpgrade(req, socket, head, connectRacer);
    } else {
        socket.destroy();
    }
});
