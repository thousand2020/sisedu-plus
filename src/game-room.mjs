import tables from "./table-relay.cjs";

const racingPath = "/games/webracing/relay";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// The subprotocol carries the room code before the upgrade, without changing
// the URL or the first JSON packet understood by the Render fallback.
export function routeRoom(request, env) {
    const { pathname, origin } = new URL(request.url);
    const racing = pathname === racingPath;
    if (!racing && !tables.route.test(pathname)) return null;
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
        return new Response(null, { status: 426 });
    }
    const caller = request.headers.get("Origin");
    if (caller && caller !== origin) return new Response(null, { status: 403 });

    const headers = new Headers({ Upgrade: "websocket" });
    let name = pathname;
    const protocol = request.headers.get("Sec-WebSocket-Protocol");
    if (racing && protocol) {
        if (!/^webracing\.[A-HJ-NP-Z2-9]{4}$/.test(protocol)) return new Response(null, { status: 400 });
        headers.set("Sec-WebSocket-Protocol", protocol);
        name += "/" + protocol.slice(-4);
    }
    const id = env.GAME_ROOMS.idFromName(name);
    return env.GAME_ROOMS.get(id).fetch(origin + pathname, { headers });
}

function send(socket, message) {
    if (socket?.readyState !== 1) return;
    if (socket.bufferedAmount > 1048576) return socket.close(1008, "Slow connection");
    socket.send(JSON.stringify(message));
}

function reject(socket, type) {
    send(socket, ["error", type]);
    socket.close(1008, type);
}

export class GameRoom {
    constructor(ctx) {
        this.ctx = ctx;
    }

    fetch(request) {
        const path = new URL(request.url).pathname;
        const protocol = request.headers.get("Sec-WebSocket-Protocol");
        const [client, server] = Object.values(new WebSocketPair());
        if (path.startsWith("/games/delcard/")) {
            // DelCard checks the connection every five seconds, even in a quiet lobby.
            this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair("ping", "pong"));
        }
        this.ctx.acceptWebSocket(server);
        server.serializeAttachment({
            game: path.split("/")[2],
            code: protocol?.slice(-4),
            pending: Date.now(),
        });
        const headers = protocol ? { "Sec-WebSocket-Protocol": protocol } : {};
        return new Response(null, { status: 101, webSocket: client, headers });
    }

    // The runtime retains the sockets and their small attachments during
    // hibernation. No in-memory registry, interval or storage read is needed.
    members(code) {
        const members = [];
        for (const socket of this.ctx.getWebSockets()) {
            if (socket.readyState !== 1) continue;
            const state = socket.deserializeAttachment();
            if (!state || state.pending) continue;
            if (code && code !== state.code) continue;
            members.push({ socket, state });
        }
        return members;
    }

    webSocketMessage(socket, data) {
        const state = socket.deserializeAttachment();
        if (!state || socket.readyState !== 1) return;
        const racing = state.game === "webracing";
        if (typeof data !== "string" || data.length > (racing ? 16384 : 262144)) return socket.close(1009);
        if (state.pending && Date.now() - state.pending > 10000) return socket.close(1008, "Join timeout");
        let message;
        try {
            message = JSON.parse(data);
        } catch {
            return socket.close(1007);
        }
        if (racing) this.race(socket, state, message);
        else this.table(socket, state, message);
    }

    table(socket, state, packet) {
        if (!Array.isArray(packet)) return socket.close(1008);
        const [action, key, payload] = packet;
        const members = this.members();
        const host = members.find((peer) => peer.state.host);
        if (state.pending) {
            if (action === "host") {
                if (host) return reject(socket, "unavailable-id");
                socket.serializeAttachment({ game: state.game, host: true });
            } else {
                if (action !== "join" || typeof key !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(key)) {
                    return reject(socket, "invalid-id");
                }
                if (!host) return reject(socket, "peer-unavailable");
                if (members.some((peer) => peer.state.id === key)) return reject(socket, "unavailable-id");
                if (members.length - 1 >= (state.game === "connect-four" ? 1 : 32)) return reject(socket, "room-full");
                socket.serializeAttachment({ game: state.game, id: key });
                send(host.socket, ["join", key]);
            }
            const autoPong = state.game === "delcard" && action === "join" && payload === "auto-pong";
            return send(socket, autoPong ? ["open", "auto-pong"] : ["open"]);
        }

        if (state.host) {
            const guest = members.find((peer) => !peer.state.host && peer.state.id === key);
            if (action === "data") send(guest?.socket, ["data", null, payload]);
            if (action === "leave") guest?.socket.close(1000);
        } else if (action === "data") {
            send(host?.socket, ["data", state.id, payload]);
        }
    }

    race(socket, state, message) {
        if (typeof message?.t !== "string") return;
        if (state.pending) {
            const host = message.t === "create";
            if (!host && message.t !== "join") return;
            // Old clients without a subprotocol share a separate legacy lobby.
            if (!host && (typeof message.code !== "string" || !/^[A-HJ-NP-Z2-9]{4}$/.test(message.code))) {
                return send(socket, { t: "error", msg: "Room unavailable" });
            }
            let code = state.code || message.code;
            if (!state.code && host) {
                do {
                    code = Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => alphabet[b % 32]).join("");
                } while (this.members(code).length);
            }
            const members = this.members(code);
            const seats = seatMap(members, 4);
            if (host ? members.length : !seats[0] || code !== message.code || members.some((peer) => peer.state.cars)) {
                return send(socket, { t: "error", msg: "Room unavailable" });
            }
            const seat = seats.indexOf(false);
            if (seat < 0) return send(socket, { t: "error", msg: "Room is full" });
            seats[seat] = true;
            socket.serializeAttachment({ game: state.game, code, seat });
            send(socket, { t: "room", code, role: host ? "host" : "guest", seat, seats });
            for (const peer of members) send(peer.socket, { t: "peer", seat, seats });
        } else if (message.t === "start" && state.seat === 0 && !state.cars) {
            // Close gaps left by lobby departures, then keep car numbers stable.
            const members = this.members(state.code).sort((a, b) => a.state.seat - b.state.seat);
            const cars = members.length;
            members.forEach((peer, car) => {
                peer.socket.serializeAttachment({ ...peer.state, seat: car, cars });
                if (car) send(peer.socket, { ...message, seat: 0, car, cars });
            });
        } else if (state.cars && ["input", "hash", "ping", "pong"].includes(message.t)) {
            for (const peer of this.members(state.code)) {
                if (peer.socket !== socket) send(peer.socket, { ...message, seat: state.seat });
            }
        }
    }

    leave(socket) {
        const state = socket.deserializeAttachment();
        if (!state || state.pending) return;
        socket.serializeAttachment(null);
        const peers = this.members(state.code);
        if (state.game === "webracing") {
            const seats = seatMap(peers, state.cars || 4);
            for (const peer of peers) send(peer.socket, { t: "peerleft", seat: state.seat, seats });
        } else if (state.host) {
            for (const peer of peers) peer.socket.close(1000);
        } else {
            send(peers.find((peer) => peer.state.host)?.socket, ["leave", state.id]);
        }
    }

    webSocketClose(socket) {
        this.leave(socket);
        socket.close();
    }

    webSocketError(socket) {
        this.leave(socket);
        socket.close(1011, "Connection error");
    }
}

function seatMap(members, size) {
    const seats = Array(size).fill(false);
    for (const { state } of members) seats[state.seat] = true;
    return seats;
}
