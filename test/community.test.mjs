import test from "node:test";
import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import chat from "../src/chat.cjs";
import feedback from "../src/feedback.cjs";
import { Community, routeCommunity } from "../src/community.mjs";

const origin = "https://example.test";

test("chat uses a separate room per public channel and drops portal headers", async () => {
    const env = {
        COMMUNITY: {
            idFromName: (name) => name,
            get: (name) => ({ fetch: (url, { headers }) => ({ name, url, headers }) }),
        },
    };
    const connect = (protocol, caller = origin) => routeCommunity(new Request(origin + chat.path, {
        headers: { Upgrade: "websocket", Origin: caller, "Sec-WebSocket-Protocol": protocol, "X-Test": "omit" },
    }), env);
    assert.equal((await connect("chat.A", "null")).status, 403);
    assert.equal((await connect("chat.invalid")).status, 400);
    for (const name of "ABCDEF") {
        const result = await connect("chat." + name);
        assert.equal(result.name, "chat/" + name);
        assert.equal(result.headers["X-Test"], undefined);
    }
    for (const name of ["new", "ABCDEF2345", "G"]) {
        assert.equal((await connect("chat." + name)).status, 400);
    }
});

function room() {
    const sockets = [];
    const runtime = () => new Community({ getWebSockets: () => sockets });
    return () => {
        const socket = {
            readyState: 1,
            received: [],
            serializeAttachment(data) { this.state = structuredClone(data); },
            deserializeAttachment() { return structuredClone(this.state); },
            send(raw) { this.received.push(JSON.parse(raw)); },
            close(status) { this.readyState = 3; this.status = status; },
            receive(data) { runtime().webSocketMessage(this, JSON.stringify(data)); },
            leave() { this.readyState = 2; runtime().webSocketClose(this); },
        };
        chat.join(socket, runtime().peers(), "A");
        sockets.push(socket);
        return socket;
    };
}

test("live messages survive object reconstruction without replay or sender spoofing", () => {
    const connect = room();
    const first = connect();
    const guest = connect();
    guest.receive({ text: "  Hello  ", id: "Host" });
    assert.deepEqual(first.received.at(-1), { type: "message", id: guest.state.id, text: "Hello" });
    guest.receive({ text: "second" });
    assert.equal(guest.received.at(-1).type, "error");
    assert.equal(first.received.at(-1).text, "Hello");
    const later = connect();
    assert.equal(later.received.some((event) => event.type === "message"), false);
    later.receive({ text: "x".repeat(301) });
    assert.equal(later.received.at(-1).type, "error");
    first.leave();
    assert.equal(first.status, 1000);
    assert.equal(guest.readyState, 1);
    assert.equal(later.readyState, 1);
    assert.deepEqual(later.received.at(-1).users, [guest.state.id, later.state.id]);
    assert.equal(connect().readyState, 1);
});

test("public rooms have no host privileges and release capacity on exit", () => {
    const connect = room();
    const users = Array.from({ length: 24 }, connect);
    assert.equal(connect().status, 1008);
    users[0].receive({ remove: users[1].state.id });
    assert.equal(users[1].readyState, 1);
    users[0].leave();
    assert.equal(connect().readyState, 1);
});

test("feedback is bounded, rate limited and excludes extra fields", () => {
    assert.equal(feedback.parse({ kind: "Issue", text: " " }), null);
    assert.equal(feedback.parse({ kind: "Suggestion", text: "x".repeat(1501) }), null);
    assert.equal(feedback.parse({ kind: "other", text: "test" }), null);
    const item = feedback.parse({ kind: "Issue", text: " test ", extra: 1 });
    assert.equal(item.text, "test");
    assert.equal(item.extra, undefined);
    const sources = new Map();
    assert.ok(feedback.allow(sources, "local"));
    assert.equal(feedback.allow(sources, "local"), false);
    assert.ok(feedback.allow(sources, "other"));
});

test("inbox access fails closed and cross-origin submissions are rejected", async () => {
    const token = crypto.randomUUID();
    assert.ok(feedback.authorized("Bearer " + token, token, timingSafeEqual));
    assert.equal(feedback.authorized("Bearer " + crypto.randomUUID(), token, timingSafeEqual), false);
    for (const method of ["GET", "POST", "DELETE"]) {
        const response = await routeCommunity(new Request(origin + feedback.path, {
            method, headers: { Origin: "https://other.test", "Content-Type": "application/json" },
        }), {});
        assert.equal(response.status, 403);
    }
});
