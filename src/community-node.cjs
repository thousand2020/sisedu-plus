const { createInboxStore } = require("./inbox-store.cjs");
const { timingSafeEqual, createHmac } = require("node:crypto");
const { WebSocketServer } = require("ws");
const history = require("./chat-history.cjs");
const chat = require("./chat.cjs");
const feedback = require("./feedback.cjs");

const pictures = require("./shared-pictures.cjs");
const themes = require("./theme-catalog.cjs");
const { publicOrigin } = require("./stream-node.cjs");

const marketplace = "https://sisedu-plus.thousand-ccd.workers.dev";

function pictureHandler(key) {
    let local;
    const localKey = crypto.randomUUID();
    async function store(command) {
        if (!key) {
            if (!local) {
                const { DatabaseSync } = require("node:sqlite");
                const db = new DatabaseSync(":memory:");
                local = pictures.storage((sql, ...args) => db.prepare(sql).all(...args));
            }
            return local(command);
        }
        // Only the verified command goes to Cloudflare. Keep the portal session on this host.
        const response = await fetch(marketplace + pictures.path, {
            method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
            headers: { Origin: marketplace, "Content-Type": "application/json", Authorization: "Bearer " + key,
                "X-Picture-Relay": "1", "User-Agent": "SiseduPlus-PictureRelay/1.0" },
            body: JSON.stringify(command),
        });
        if (!response.ok) throw new Error();
        return response.json();
    }
    return async (req, res) => {
        if (req.get("origin") !== publicOrigin(req) || !req.is("application/json")) return res.sendStatus(403);
        if (!key && req.hostname === "sisedu-plus.onrender.com") return res.sendStatus(503);
        const response = await pictures.handle(req.body, req.headers.cookie, key || localKey, store);
        res.status(response.status).set(Object.fromEntries(response.headers)).send(await response.text());
    };
}

async function forwardThemes(method, id, input, source, key, send) {
    const url = new URL(themes.path, marketplace);
    if (id) url.searchParams.set("id", id);
    const headers = { Accept: "application/json", "User-Agent": "SiseduPlus-ThemeRelay/1.0" };
    if (method === "POST") {
        if (!key || key.length < 32) throw new Error("Missing relay key");
        headers.Origin = marketplace;
        headers["Content-Type"] = "application/json";
        headers.Authorization = "Bearer " + key;
        headers["X-Theme-Visitor"] = createHmac("sha256", key).update(source).digest("hex");
    }
    const response = await send(url, {
        method, headers, redirect: "error", signal: AbortSignal.timeout(10000),
        body: method === "POST" ? JSON.stringify(input) : undefined,
    });
    if (response.headers.get("content-type")?.split(";")[0] !== "application/json") {
        throw new Error("Unexpected catalog response", { cause: { code: "HTTP_" + response.status } });
    }
    return response;
}

function themeHandler(filename, key, send = fetch) {
    let handle;
    return async (req, res) => {
        if (!themes.permitted(req.method, req.get("origin"), publicOrigin(req), req.get("content-type"))) {
            return res.sendStatus(403);
        }
        const source = req.get("x-forwarded-for")?.split(",").at(-1).trim() || req.ip;
        const id = new URL(req.originalUrl, publicOrigin(req)).searchParams.get("id");
        res.set("Cache-Control", "no-store").set("X-Content-Type-Options", "nosniff");
        try {
            let result;
            if (key || req.hostname === "sisedu-plus.onrender.com") {
                result = await forwardThemes(req.method, id, req.body, source, key, send);
            } else {
                if (!handle) {
                    const { DatabaseSync } = require("node:sqlite");
                    const db = new DatabaseSync(filename);
                    handle = themes.catalog((query, ...args) => db.prepare(query).all(...args));
                }
                result = await handle(req.method, id, req.body, source);
            }
            res.status(result.status).type("json").send(await result.text());
        } catch (error) {
            const code = error.cause?.code || error.code || error.name;
            if (/^[A-Za-z0-9_]{1,40}$/.test(code)) res.set("X-Catalog-Error", code);
            res.status(503).json({ error: "The theme catalog is unavailable. Try again later." });
        }
    };
}

const cooldowns = new Map();
const store = createInboxStore(__dirname + "/../.feedback.json");

function inbox(token) {
    return async (req, res) => {
        res.set("Cache-Control", "no-store");
        const origin = req.get("origin");
        // Render terminates TLS before forwarding requests to Express.
        const scheme = req.secure || origin?.startsWith("https://") ? "https" : "http";
        if (!feedback.permitted(req.method, origin, scheme + "://" + req.get("host"), req.get("content-type"))) {
            return res.sendStatus(403);
        }
        if (req.method !== "POST" && !feedback.authorized(req.get("Authorization"), token, timingSafeEqual)) {
            return res.sendStatus(403);
        }
        const { method, body } = req;
        const source = req.get("x-forwarded-for")?.split(",").at(-1).trim() || req.ip;
        const { item, error } = feedback.prepare(method, body, cooldowns, source);
        if (error) return res.sendStatus(error);
        try {
            const result = await store(method, item);
            if (method === "GET") return res.json(result);
            res.sendStatus(result);
        } catch {
            res.sendStatus(503);
        }
    };
}

const histories = new Map();

function roomHistory(room) {
    if (!histories.has(room)) {
        const { DatabaseSync } = require("node:sqlite");
        const db = new DatabaseSync(__dirname + "/../.chat-" + room + ".sqlite");
        histories.set(room, history((query, ...args) => db.prepare(query).all(...args)));
    }
    return histories.get(room);
}

const sockets = new WebSocketServer({ noServer: true, maxPayload: chat.maxPayload });

function upgrade(req, socket, head) {
    const room = chat.channel(req.headers["sec-websocket-protocol"]);
    if (!req.headers.origin || !room) return socket.destroy();
    let messages;
    try {
        messages = roomHistory(room);
    } catch {
        return socket.destroy();
    }
    sockets.handleUpgrade(req, socket, head, (client) => {
        client.room = room;
        client.serializeAttachment = (value) => { client.state = value; };
        client.deserializeAttachment = () => client.state;
        const peers = () => [...sockets.clients].filter((peer) =>
            peer.room === room && peer.readyState === 1 && peer.state);
        client.on("error", () => client.terminate());
        client.on("close", () => chat.leave(client, peers()));
        client.on("message", (data, binary) => {
            try {
                chat.message(client, peers(), binary ? null : data.toString(), messages);
            } catch {
                client.close(1011, "Chat storage unavailable.");
            }
        });
        try {
            chat.join(client, peers(), room, messages);
        } catch {
            client.close(1011, "Chat storage unavailable.");
        }
    });
}

module.exports = { inbox, upgrade, themeHandler, pictureHandler };
