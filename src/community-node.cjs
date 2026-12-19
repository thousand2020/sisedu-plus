const fs = require("node:fs");
const { timingSafeEqual } = require("node:crypto");
const { WebSocketServer } = require("ws");
const chat = require("./chat.cjs");
const feedback = require("./feedback.cjs");

const cooldowns = new Map();
const file = __dirname + "/../.feedback.json";

function inbox(token) {
    return (req, res) => {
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
        try {
            const items = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : [];
            if (req.method === "GET") return res.json(items);
            if (req.method === "DELETE") {
                if (typeof req.body?.id !== "string") return res.sendStatus(400);
                const index = items.findIndex((item) => item.id === req.body.id);
                if (index !== -1) items.splice(index, 1);
            } else {
                const item = feedback.parse(req.body);
                if (!item) return res.sendStatus(400);
                if (!feedback.allow(cooldowns, req.get("x-forwarded-for")?.split(",").at(-1).trim() || req.ip)) {
                    return res.sendStatus(429);
                }
                if (items.length >= feedback.limit) return res.sendStatus(503);
                items.unshift(item);
            }
            fs.writeFileSync(file + ".tmp", JSON.stringify(items), { mode: 0o600 });
            fs.renameSync(file + ".tmp", file);
            res.sendStatus(req.method === "POST" ? 201 : 204);
        } catch {
            res.sendStatus(503);
        }
    };
}

const sockets = new WebSocketServer({ noServer: true, maxPayload: 2048 });
function upgrade(req, socket, head) {
    const room = chat.channel(req.headers["sec-websocket-protocol"]);
    if (!req.headers.origin || !room) return socket.destroy();
    sockets.handleUpgrade(req, socket, head, (client) => {
        client.room = room;
        client.serializeAttachment = (value) => { client.state = value; };
        client.deserializeAttachment = () => client.state;
        const peers = () => [...sockets.clients].filter((peer) =>
            peer.room === room && peer.readyState === 1 && peer.state);
        client.on("error", () => client.terminate());
        client.on("close", () => chat.leave(client, peers()));
        client.on("message", (data, binary) => chat.message(client, peers(), binary ? null : data.toString()));
        chat.join(client, peers(), room);
    });
}

module.exports = { inbox, upgrade };
