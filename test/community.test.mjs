import test from "node:test";
import assert from "node:assert/strict";
import { timingSafeEqual } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import chat from "../src/chat.cjs";
import chatProtocol from "../public/games/chat/protocol.js";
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
    const db = new DatabaseSync(":memory:");
    const sql = {
        exec(query, ...args) {
            const rows = db.prepare(query).all(...args);
            return { toArray: () => rows };
        },
    };
    const runtime = () => new Community({ storage: { sql }, getWebSockets: () => sockets });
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
        chat.join(socket, runtime().peers(), "A", runtime().chatHistory);
        sockets.push(socket);
        return socket;
    };
}

test("history survives reconstruction and only reaches the joining socket", () => {
    const connect = room();
    const first = connect();
    const guest = connect();
    const before = Date.now();
    guest.receive({ text: "  Hello  ", id: "Host", sentAt: 1 });
    assert.ok(guest.state.last >= before && guest.state.last <= Date.now());
    assert.deepEqual(first.received.at(-1), { type: "message", id: guest.state.id, text: "Hello", sentAt: guest.state.last });
    guest.receive({ text: "second" });
    assert.equal(guest.received.at(-1).type, "error");
    assert.equal(first.received.at(-1).text, "Hello");
    const later = connect();
    assert.deepEqual(later.received.find(event => event.type === "history").entries,
        [{ type: "message", id: guest.state.id, text: "Hello", sentAt: guest.state.last }]);
    assert.equal(first.received.some(event => event.type === "history"), false);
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

test("invites only relay local game IDs and matching room codes", () => {
    const connect = room();
    const guest = connect();
    for (const [game, code] of [["delcard", "ABC2"], ["webracing", "ZZ22"], ["connect-four", "ABC234"],
        ["sketch", "ABCDEF"], ["rare", "789ABC"]]) {
        const host = connect();
        host.receive({ type: "invite", game, code, id: "Admin", url: "https://example.test" });
        assert.deepEqual(guest.received.at(-1), { type: "invite", game, code, id: host.state.id, sentAt: host.state.last });
    }
    const count = guest.received.length;
    for (const [game, code] of [["delcard", "ABCD12"], ["connect-four", "ABCD"], ["__proto__", "AA22"],
        ["https://example.test", "ABCD"], ["rare", "../ABC"], ["sketch", "OOOOOO"], ["webracing", ["ABC2"]]]) {
        guest.receive({ type: "invite", game, code });
        assert.equal(guest.received.at(-1).type, "error");
    }
    assert.equal(guest.received.slice(count).every(event => event.type === "error"), true);
});

test("attachments relay only text or bounded pixels, throttle and load saved data on demand", () => {
    const connect = room();
    const host = connect();
    const guest = connect();
    const data = "<b>plain text</b>\nsecond line";
    host.receive({ type: "file", kind: "text", data, name: "../example.html", mime: "text/html", id: "Host" });
    assert.deepEqual(guest.received.at(-1), { type: "file", kind: "text", data, id: host.state.id, sentAt: host.state.last });
    assert.deepEqual(Object.keys(host.state).sort(), ["id", "last", "lastFile"]);
    const image = { type: "file", kind: "pixels", width: 192, height: 144, data: "A".repeat(147456) };
    guest.receive(image);
    assert.equal(guest.received.at(-1).type, "error");
    host.state.last -= 3000;
    host.state.lastFile -= 3000;
    host.receive(image);
    assert.equal(host.received.at(-1).type, "error");
    guest.receive(image);
    assert.deepEqual(host.received.at(-1), { ...image, id: guest.state.id, sentAt: guest.state.last });
    const later = connect();
    const entries = later.received.find(event => event.type === "history").entries;
    assert.equal(entries.length, 2);
    assert.ok(entries.every(entry => !Object.hasOwn(entry, "data")));
    later.receive({ type: "load-file", seq: entries[1].seq });
    assert.equal(later.received.at(-1).data, image.data);
    assert.equal(later.received.at(-1).type, "stored-file");
    assert.equal(host.received.at(-1).type, "members");
});

test("malformed, oversized and unsupported files never reach other sockets", () => {
    const connect = room();
    const host = connect();
    const guest = connect();
    const count = guest.received.length;
    for (const file of [{ kind: "html" }, { kind: "svg" }, { kind: "text", data: "a\0b" },
        { kind: "text", data: "界".repeat(5500) }, { kind: "text", data: "\u202e" },
        { kind: "pixels", width: 1, height: 1, data: "!!!!!!!!" },
        { kind: "pixels", width: 1, height: 1, data: "AAAAAAAA" },
        { kind: "pixels", width: 1, height: 1, data: "====AAAA" },
        { kind: "pixels", width: 0.5, height: 2, data: "AAAAAA==" },
        { kind: "pixels", width: 193, height: 1, data: "AAAAAA==" }]) {
        host.receive({ type: "file", data: "sample", ...file });
        assert.equal(host.received.at(-1).type, "error");
    }
    host.receive({ type: "file", kind: "text", data: "a".repeat(chat.maxPayload) });
    assert.equal(host.status, 1008);
    assert.equal(guest.received.length, count);
});

test("empty rooms retain only the newest 100 saved posts in order and evict files", () => {
    const connect = room();
    const first = connect();
    first.receive({ type: "file", kind: "text", data: "old" });
    for (let i = 0; i <= 100; i++) {
        first.state.last = 0;
        first.receive({ text: String(i) });
    }
    first.state.last = 0;
    first.receive({ type: "invite", game: "delcard", code: "ABCD" });
    first.leave();
    const later = connect();
    const entries = later.received.find(event => event.type === "history").entries;
    assert.equal(entries.length, 100);
    assert.equal(entries[0].text, "2");
    assert.equal(entries[98].text, "100");
    assert.equal(entries[99].game, "delcard");
    assert.notEqual(later.state.id, first.state.id);
    later.receive({ type: "load-file", seq: 1 });
    assert.equal(later.received.at(-1).type, "error");
    assert.equal(room()().received.some(event => event.type === "history"), false);
});

test("disappearing posts reach current peers only and never enter storage", () => {
    const connect = room();
    const first = connect();
    const guest = connect();
    for (const event of [{ text: "temporary" }, { type: "invite", game: "rare", code: "ABCDEF" },
        { type: "file", kind: "text", data: "temporary" }]) {
        first.state.last = 0;
        first.receive({ ...event, disappearing: true });
        assert.equal(guest.received.at(-1).disappearing, true);
        assert.equal(guest.received.at(-1).sentAt, first.state.last);
    }
    const later = connect();
    assert.equal(later.received.some(event => event.type === "history"), false);
    later.receive({ type: "load-file", seq: 1 });
    assert.equal(later.received.at(-1).type, "error");
    first.state.last = 0;
    first.receive({ text: "saved", disappearing: false });
    assert.equal(connect().received.find(event => event.type === "history").entries.length, 1);
});

test("chat links only open public rooms and never consume game invites", () => {
    const roomFor = path => chatProtocol.roomFromUrl(new URL(path, origin));
    for (const room of "ABCDEF") {
        assert.equal(roomFor("/games/#chat=" + room), room);
        assert.equal(roomFor("/games/?chat=" + room.toLowerCase()), room);
        assert.equal(roomFor("/games/chat/?room=" + room), room);
        assert.equal(roomFor("/games/?game=chat&room=" + room), room);
    }
    for (const path of ["/games/", "/games/#chat=G", "/games/#chat=AA", "/games/?room=A",
        "/games/#game=delcard&code=ABCD", "/games/chat/#game=rare&code=ABC234",
        "/games/#chat=A%0A", "/games/#chat=../A", "/games/#chogan/dots"]) {
        assert.equal(roomFor(path), null);
    }
});

test("both feedback stores receive only validated operations", () => {
    const sources = new Map();
    const prepare = (method, input) => feedback.prepare(method, input, sources, "local");
    assert.deepEqual(prepare("GET"), {});
    assert.equal(prepare("DELETE", { id: 1 }).error, 400);
    assert.deepEqual(prepare("DELETE", { id: "one", text: "unused" }), { item: { id: "one" } });
    assert.equal(prepare("POST", { kind: "Issue", text: " " }).error, 400);
    const submission = { kind: "Issue", text: " example ", id: "untrusted" };
    const { item } = prepare("POST", submission);
    assert.equal(item.text, "example");
    assert.notEqual(item.id, submission.id);
    assert.equal(prepare("POST", submission).error, 429);
});

test("legacy picture sharing stays live only and ignores supplied guest IDs", () => {
    const connect = room();
    const first = connect();
    const viewer = connect();
    const portrait = "A".repeat(1600);
    first.receive({ type: "portrait", portrait: "data:image/svg+xml,..." });
    assert.equal(first.received.at(-1).type, "error");
    first.receive({ type: "portrait", portrait, id: viewer.state.id });
    const update = { type: "portrait", portrait, id: first.state.id };
    assert.deepEqual(viewer.received.at(-1), update);
    first.receive({ text: "Hello", portrait });
    assert.ok(JSON.stringify(first.state).length < 2048);
    const late = connect();
    assert.deepEqual(late.received.find(event => event.type === "portrait"), update);
    assert.deepEqual(late.received.find(event => event.type === "history").entries,
        [{ type: "message", id: first.state.id, text: "Hello", sentAt: first.state.last }]);
    first.receive({ type: "portrait", portrait: null });
    assert.equal(viewer.received.at(-1).portrait, null);
    assert.ok(!connect().received.some(event => event.type === "portrait"));
    viewer.receive({ type: "portrait", portrait });
    viewer.leave();
    assert.ok(!connect().received.some(event => event.type === "portrait"));
});

test("only opted-in saved posts keep their picture across empty rooms", () => {
    const connect = room();
    const first = connect();
    const portrait = "B".repeat(1600);
    first.receive({ type: "portrait", portrait, savePortrait: true });
    for (const post of [{ text: "first" }, { type: "invite", game: "rare", code: "ABCDEF" },
        { type: "file", kind: "text", data: "example" }]) {
        first.state.last = 0;
        first.receive({ ...post, portrait: "forged" });
        assert.equal(first.received.at(-1).portrait, portrait);
    }
    assert.ok(JSON.stringify(first.state).length < 2048);
    first.state.last = 0;
    first.receive({ text: "temporary", disappearing: true });
    assert.equal(first.received.at(-1).portrait, undefined);
    first.receive({ type: "portrait", portrait: null });
    first.state.last = 0;
    first.receive({ text: "private", portrait, savePortrait: true });
    first.leave();
    const later = connect();
    const entries = later.received.find(event => event.type === "history").entries;
    assert.deepEqual(entries.map(entry => entry.portrait), [portrait, portrait, portrait, undefined]);
    assert.notEqual(later.state.id, first.state.id);
    assert.equal(later.state.portrait, undefined);
    for (let i = 0; i < 100; i++) {
        later.state.last = 0;
        later.receive({ text: String(i) });
    }
    assert.ok(connect().received.find(event => event.type === "history").entries.every(entry => !entry.portrait));
});
