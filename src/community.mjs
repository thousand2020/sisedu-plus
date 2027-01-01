import pictures from "./shared-pictures.cjs";
import anubis from "./anubis.cjs";
import history from "./chat-history.cjs";
import chat from "./chat.cjs";
import themes from "./theme-catalog.cjs";
import feedback from "./feedback.cjs";

function object(env, name) {
    return env.COMMUNITY.get(env.COMMUNITY.idFromName(name));
}

export async function routeCommunity(req, env) {
    const { pathname, origin } = new URL(req.url);
    if (pathname === chat.path) {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response(null, { status: 426 });
        if (req.headers.get("Origin") !== origin) return new Response(null, { status: 403 });
        const protocol = req.headers.get("Sec-WebSocket-Protocol");
        const room = chat.channel(protocol);
        if (!room) return new Response(null, { status: 400 });
        return object(env, "chat/" + room).fetch(origin + pathname, {
            headers: { Upgrade: "websocket", "Sec-WebSocket-Protocol": protocol },
        });
    }
    const type = req.headers.get("Content-Type");
    if (pathname === pictures.path) {
        if (req.method !== "POST" || req.headers.get("Origin") !== origin ||
            type?.split(";")[0] !== "application/json") return pictures.reply({}, 403);
        const relay = req.headers.has("X-Picture-Relay");
        const length = Number(req.headers.get("Content-Length"));
        if (!length || length > (relay ? 50000 : pictures.maxBytes)) return pictures.reply({}, 413);
        const store = async command => {
            const result = await object(env, "portal-pictures").fetch(origin + pathname, {
                method: "POST", body: JSON.stringify(command),
            });
            if (!result.ok) throw new Error();
            return result.json();
        };
        const input = await req.json().catch(() => null);
        if (relay) {
            if (!feedback.authorized(req.headers.get("Authorization"), env.THEME_RELAY_KEY,
                (a, b) => crypto.subtle.timingSafeEqual(a, b))) return pictures.reply({}, 403);
            return pictures.reply(await store(input));
        }
        return pictures.handle(input, anubis.portalCookies(req.headers.get("Cookie") || ""), env.THEME_RELAY_KEY, store);
    }
    if (pathname === themes.path) {
        if (!themes.permitted(req.method, req.headers.get("Origin"), origin, type)) return new Response(null, { status: 403 });
        const length = Number(req.headers.get("Content-Length"));
        if (req.method === "POST" && (!length || length > themes.maxBytes)) return new Response(null, { status: 413 });
        let source = req.headers.get("CF-Connecting-IP") || "local";
        if (req.headers.has("X-Theme-Visitor")) {
            const visitor = req.headers.get("X-Theme-Visitor");
            if (!/^[a-f0-9]{64}$/.test(visitor) || !feedback.authorized(req.headers.get("Authorization"),
                env.THEME_RELAY_KEY, (a, b) => crypto.subtle.timingSafeEqual(a, b))) {
                return new Response(null, { status: 403 });
            }
            source = "render:" + visitor;
        }
        return object(env, "theme-catalog").fetch(req.url, {
            method: req.method,
            body: req.method === "POST" ? await req.text() : undefined,
            headers: { "X-Source": source },
        });
    }
    if (!feedback.permitted(req.method, req.headers.get("Origin"), origin, type)) return new Response(null, { status: 403 });
    if (req.method !== "POST" && !feedback.authorized(req.headers.get("Authorization"), env.FEEDBACK_TOKEN,
        (a, b) => crypto.subtle.timingSafeEqual(a, b))) return new Response(null, { status: 403 });
    let body;
    if (req.method !== "GET") {
        const length = Number(req.headers.get("Content-Length"));
        if (!length || length > 10000) return new Response(null, { status: 413 });
        body = await req.text();
    }
    // Never forward portal cookies, authorization or referrer to the object.
    return object(env, "feedback").fetch(origin + pathname, {
        method: req.method, body, headers: { "X-Source": req.headers.get("CF-Connecting-IP") || "local" },
    });
}

export class Community {
    constructor(ctx) {
        this.ctx = ctx;
        this.cooldowns = new Map();
    }

    get chatHistory() {
        return this.history ??= history((query, ...args) => this.ctx.storage.sql.exec(query, ...args).toArray());
    }

    async fetch(req) {
        if (req.headers.get("Upgrade") === "websocket") return this.acceptChat(req);
        const url = new URL(req.url);
        if (url.pathname === pictures.path) {
            this.portraits ??= pictures.storage((query, ...args) => this.ctx.storage.sql.exec(query, ...args).toArray());
            return pictures.reply(this.portraits(await req.json()));
        }
        if (url.pathname === themes.path) {
            this.catalog ??= themes.catalog((query, ...args) => this.ctx.storage.sql.exec(query, ...args).toArray());
            const input = req.method === "POST" ? await req.json().catch(() => null) : null;
            return this.catalog(req.method, url.searchParams.get("id"), input, req.headers.get("X-Source"));
        }
        return this.inbox(req);
    }

    acceptChat(req) {
        const protocol = req.headers.get("Sec-WebSocket-Protocol");
        const [client, server] = Object.values(new WebSocketPair());
        this.ctx.acceptWebSocket(server);
        chat.join(server, this.peers(server), chat.channel(protocol), this.chatHistory);
        return new Response(null, { status: 101, webSocket: client, headers: { "Sec-WebSocket-Protocol": protocol } });
    }

    async inbox(req) {
        const sql = this.ctx.storage.sql;
        sql.exec("CREATE TABLE IF NOT EXISTS inbox (id TEXT PRIMARY KEY, created INTEGER, kind TEXT, text TEXT)");
        if (req.method === "GET") {
            return Response.json(sql.exec("SELECT * FROM inbox ORDER BY created DESC").toArray(),
                { headers: { "Cache-Control": "no-store" } });
        }
        const input = await req.json().catch(() => null);
        const { item, error } = feedback.prepare(req.method, input, this.cooldowns, req.headers.get("X-Source"));
        if (error) return new Response(null, { status: error });
        if (req.method === "DELETE") {
            sql.exec("DELETE FROM inbox WHERE id = ?", item.id);
            return new Response(null, { status: 204 });
        }
        if (sql.exec("SELECT COUNT(*) AS n FROM inbox").one().n >= feedback.limit) return new Response(null, { status: 503 });
        sql.exec("INSERT INTO inbox VALUES (?, ?, ?, ?)", item.id, item.created, item.kind, item.text);
        return new Response(null, { status: 201 });
    }

    peers(except) {
        return this.ctx.getWebSockets().filter((peer) => peer !== except && peer.readyState === 1 && peer.deserializeAttachment());
    }

    webSocketMessage(socket, raw) {
        chat.message(socket, this.peers(), raw, this.chatHistory);
    }

    webSocketClose(socket) {
        chat.leave(socket, this.peers(socket));
        socket.close(1000, "You left the room.");
    }

    webSocketError(socket) {
        chat.leave(socket, this.peers(socket));
        socket.serializeAttachment(null);
        socket.close(1011, "Connection lost.");
    }
}
