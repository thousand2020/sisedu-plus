import test from "node:test";
import assert from "node:assert/strict";
import { GameRoom, routeRoom } from "../src/game-room.mjs";

const alice = "aaaaaaaaaaaaaaaa";
const bob = "bbbbbbbbbbbbbbbb";
const racing = "/games/webracing/relay";
const table = "/games/connect-four/relay/ABC234";

test("upgrades route by game and room only, without forwarding browser headers", () => {
    const origin = "https://proxy.example";
    const env = {
        GAME_ROOMS: {
            idFromName: (name) => name,
            get: (name) => ({ fetch: (url, { headers }) => ({ name, url, headers }) }),
        },
    };
    function request(path, protocol, caller = origin) {
        const headers = { Origin: caller, Upgrade: "websocket", "X-Test": "omit" };
        if (protocol) headers["Sec-WebSocket-Protocol"] = protocol;
        return routeRoom(new Request(origin + path, { headers }), env);
    }
    assert.equal(request(table + "?ignored=1").name, table);
    for (const game of ["sketch", "rare"]) {
        const path = `/games/party/${game}/relay/ABC234`;
        assert.equal(request(path).name, path);
        assert.equal(request(path + "X"), null);
    }
    assert.equal(request("/games/delcard/relay/ABCD-m1").name, "/games/delcard/relay/ABCD-m1");
    const result = request(racing, "webracing.ABCD");
    assert.equal(result.name, racing + "/ABCD");
    assert.equal(result.headers.get("Sec-WebSocket-Protocol"), "webracing.ABCD");
    assert.equal(result.headers.has("X-Test"), false);
    assert.equal(request(racing, "invalid").status, 400);
    assert.equal(request(table, null, "https://other.example").status, 403);
    assert.equal(routeRoom(new Request(origin + table, { headers: { Upgrade: "websocket" } }), env).status, 403);
    assert.equal(routeRoom(new Request(origin + table), env).status, 426);
    assert.equal(request("/games/"), null);
});

// Reconstruct the object on every event. Only live sockets and their cloned
// attachments survive, as they do when workerd evicts an idle object.
function room(game, code) {
    const sockets = [];
    const ctx = { getWebSockets: () => sockets.filter((s) => s.readyState === 1).reverse() };
    return function connect(first) {
        let attachment = { game, code, pending: Date.now() };
        const client = {
            readyState: 1,
            received: [],
            serializeAttachment(value) { attachment = structuredClone(value); },
            deserializeAttachment() { return structuredClone(attachment); },
            send(data) { this.received.push(JSON.parse(data)); },
            receive(data) { new GameRoom(ctx).webSocketMessage(this, JSON.stringify(data)); },
            close(status) { this.readyState = 3; this.status = status; },
            disconnect() {
                this.readyState = 3;
                new GameRoom(ctx).webSocketClose(this);
            },
        };
        sockets.push(client);
        if (first) client.receive(first);
        return client;
    };
}

test("Connect Four preserves seats across wakeups and releases closed rooms", () => {
    const connect = room("connect-four");
    assert.deepEqual(connect(["join", alice]).received, [["error", "peer-unavailable"]]);
    const host = connect(["host"]);
    assert.deepEqual(connect(["host"]).received, [["error", "unavailable-id"]]);
    const guest = connect(["join", alice]);
    assert.deepEqual(host.received, [["open"], ["join", alice]]);
    assert.deepEqual(connect(["join", bob]).received, [["error", "room-full"]]);
    guest.receive(["data", bob, { column: 1 }]);
    assert.deepEqual(host.received.at(-1), ["data", alice, { column: 1 }]);
    guest.disconnect();
    assert.deepEqual(host.received.at(-1), ["leave", alice]);
    const replacement = connect(["join", bob]);
    host.disconnect();
    assert.equal(replacement.readyState, 3);
    assert.deepEqual(connect(["host"]).received, [["open"]]);
});

test("DelCard routes individual messages, never attaching chat or game state", () => {
    const connect = room("delcard");
    const host = connect(["host"]);
    const a = connect(["join", alice]);
    const b = connect(["join", bob]);
    assert.deepEqual(connect(["join", alice]).received, [["error", "unavailable-id"]]);
    host.receive(["data", alice, { chat: "hello" }]);
    assert.deepEqual(a.received.at(-1), ["data", null, { chat: "hello" }]);
    assert.deepEqual(b.received, [["open"]]);
    assert.deepEqual(a.deserializeAttachment(), { game: "delcard", id: alice });
    assert.deepEqual(host.deserializeAttachment(), { game: "delcard", host: true });
    a.receive(["leave", bob]);
    assert.equal(b.readyState, 1);
    host.receive(["leave", bob]);
    assert.equal(b.readyState, 3);
});

test("WebRacing compacts lobby gaps and preserves car numbers through hibernation and host loss", () => {
    const connect = room("webracing", "ABCD");
    const join = { t: "join", code: "ABCD" };
    const host = connect({ t: "create" });
    const first = connect(join);
    const second = connect(join);
    const third = connect(join);
    assert.equal(connect(join).received[0].msg, "Room is full");
    first.disconnect();
    second.receive({ t: "start" });
    assert.equal(host.received.at(-1).t, "peerleft");
    host.receive({ t: "start", seed: 42, cars: 99 });
    assert.deepEqual(second.received.at(-1), { t: "start", seat: 0, car: 1, seed: 42, cars: 3 });
    assert.equal(third.received.at(-1).car, 2);
    assert.equal(connect(join).received[0].msg, "Room unavailable");
    host.disconnect();
    assert.deepEqual(third.received.at(-1), { t: "peerleft", seat: 0, seats: [false, true, true] });
    for (const t of ["input", "hash", "ping", "pong"]) {
        third.receive({ t, seat: 0 });
        assert.deepEqual(second.received.at(-1), { t, seat: 2 });
    }
    assert.deepEqual(third.deserializeAttachment(), { game: "webracing", code: "ABCD", seat: 2, cars: 3 });
});

test("legacy WebRacing clients cannot cross rooms", () => {
    const connect = room("webracing");
    const a = connect({ t: "create" });
    const b = connect({ t: "create" });
    const code = a.received[0].code;
    connect({ t: "join", code });
    assert.equal(a.received.at(-1).t, "peer");
    assert.equal(b.received.length, 1);
    assert.equal(connect({ t: "join" }).received[0].t, "error");
});

test("only opted-in DelCard guests use automatic heartbeat responses", () => {
    const connect = room("delcard");
    connect(["host"]);
    assert.deepEqual(connect(["join", alice, "auto-pong"]).received, [["open", "auto-pong"]]);
    assert.deepEqual(connect(["join", bob]).received, [["open"]]);
});

test("malformed, oversized and expired handshakes cannot become room members", () => {
    const connect = room("connect-four");
    const bad = connect();
    new GameRoom({}).webSocketMessage(bad, "{");
    assert.equal(bad.status, 1007);
    const big = connect();
    new GameRoom({}).webSocketMessage(big, "x".repeat(262145));
    assert.equal(big.status, 1009);
    const expired = connect();
    expired.serializeAttachment({ game: "connect-four", pending: Date.now() - 12000 });
    expired.receive(["host"]);
    assert.equal(expired.status, 1008);
    assert.deepEqual(connect(["host"]).received, [["open"]]);
});
