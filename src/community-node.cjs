const { createInboxStore } = require("./inbox-store.cjs");
const { timingSafeEqual } = require("node:crypto");
const { WebSocketServer } = require("ws");
const chat = require("./chat.cjs");
const feedback = require("./feedback.cjs");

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
        if (method === "DELETE" && typeof body?.id !== "string") return res.sendStatus(400);
        const item = method === "POST" ? feedback.parse(body) : null;
        if (method === "POST") {
            if (!item) return res.sendStatus(400);
            const source = req.get("x-forwarded-for")?.split(",").at(-1).trim() || req.ip;
            if (!feedback.allow(cooldowns, source)) return res.sendStatus(429);
        }
        try {
            const result = await store(method, item || body);
            if (method === "GET") return res.json(result);
            res.sendStatus(result);
        } catch {
            res.sendStatus(503);
        }
    };
}

const history = require("./chat-history.cjs");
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

module.exports = { inbox, upgrade };
