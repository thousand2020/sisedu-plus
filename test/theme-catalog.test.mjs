import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { Community, routeCommunity } from "../src/community.mjs";
import { timingSafeEqual } from "node:crypto";
import { themeHandler } from "../src/community-node.cjs";
import captcha from "../src/theme-captcha.cjs";

const origin = "https://fixture.example";
const theme = { action: "publish", name: "Lagoon", css: ":root { --plus-page: #103032; }" };

function setup(t) {
    const db = new DatabaseSync(":memory:");
    t.after(() => db.close());
    const sql = {
        exec(query, ...args) {
            const rows = db.prepare(query).all(...args);
            return { toArray: () => rows };
        },
    };
    let object = new Community({ storage: { sql } });
    const env = { COMMUNITY: {
        idFromName: name => name,
        get(name) {
            assert.equal(name, "theme-catalog");
            return { fetch(url, options) {
                const req = new Request(url, options);
                assert.equal(req.headers.has("Cookie"), false);
                assert.equal(req.headers.has("Authorization"), false);
                return object.fetch(req);
            } };
        },
    } };
    function send(input, { source = "fixture", id = "", caller = origin, length } = {}) {
        const body = JSON.stringify(input);
        const headers = { Origin: caller, "CF-Connecting-IP": source, Cookie: "synthetic=1", Authorization: "synthetic" };
        if (body) {
            headers["Content-Length"] = String(length ?? Buffer.byteLength(body));
            headers["Content-Type"] = "application/json";
        }
        const request = new Request(origin + "/plus/themes?id=" + id, { method: body ? "POST" : "GET", body, headers });
        return routeCommunity(request, env);
    }
    const sample = captcha.generate();
    t.mock.method(captcha, "generate", () => sample);
    async function issue() {
        const response = await send({ action: "challenge" });
        assert.equal(response.status, 200);
        const challenge = await response.json();
        assert.deepEqual(Object.keys(challenge).sort(), ["audio", "id", "image"]);
        assert.equal(Buffer.from(challenge.image, "base64").toString("ascii", 0, 2), "BM");
        assert.equal(Buffer.from(challenge.audio, "base64").toString("ascii", 0, 4), "RIFF");
        return { ...theme, challenge: challenge.id, answer: sample.answer };
    }
    return { env, send, issue, restart() { object = new Community({ storage: { sql } }); } };
}

test("a single challenge publishes once, survives restart and gives only its uploader a removal key", async t => {
    const { send, issue, restart } = setup(t);
    const submission = await issue();
    restart();
    const results = await Promise.all([send(submission), send(submission)]);
    assert.deepEqual(results.map(r => r.status).sort(), [201, 403]);
    const { id, removal } = await results.find(r => r.status === 201).json();
    restart();
    const list = await (await send()).json();
    assert.equal(list.length, 1);
    assert.deepEqual(Object.keys(list[0]).sort(), ["created", "id", "name"]);
    assert.deepEqual(await (await send(undefined, { id })).json(), { name: theme.name, css: theme.css });
    assert.equal((await send({ action: "challenge" })).status, 429);
    assert.equal((await send({ action: "remove", id, removal: "wrong" })).status, 403);
    assert.equal((await send({ action: "remove", id, removal })).status, 200);
    assert.equal((await send(undefined, { id })).status, 404);
});

test("wrong, missing, expired and mismatched codes do not publish", async t => {
    t.mock.timers.enable({ apis: ["Date"], now: 1000000 });
    const { send, issue } = setup(t);
    assert.equal((await send(theme)).status, 403);
    const attempt = await issue();
    assert.equal((await send(attempt, { source: "other" })).status, 403);
    assert.equal((await send({ ...attempt, answer: "invalid" })).status, 403);
    assert.equal((await send(attempt)).status, 403);
    const stale = await issue();
    t.mock.timers.tick(180001);
    assert.equal((await send(stale)).status, 403);
    assert.deepEqual(await (await send()).json(), []);
});

test("catalog checks origin, body size and CSS on the server", async t => {
    const { send, issue } = setup(t);
    assert.equal((await send(theme, { caller: "https://other.example" })).status, 403);
    assert.equal((await send(theme, { length: 300001 })).status, 413);
    const item = await issue();
    for (const css of ["@import 'x';", "<style>body {color:red}</style>", "a {background: url(x)}",
        "p { background: image-set('x' 1x); }", "a {background: u\\72l(x)}", "a{color:red}" + " ".repeat(65536)]) {
        assert.equal((await send({ ...item, css })).status, 400);
    }
    assert.deepEqual(await (await send()).json(), []);
});

test("Render publishes, reads and removes from the Worker catalog without sharing visitor quotas", async t => {
    const { env, send } = setup(t);
    env.THEME_RELAY_KEY = crypto.randomUUID();
    // Node exposes the Worker's subtle.timingSafeEqual equivalent in node:crypto.
    crypto.subtle.timingSafeEqual = timingSafeEqual;
    t.after(() => { delete crypto.subtle.timingSafeEqual; });
    const relay = themeHandler(":memory:", env.THEME_RELAY_KEY, (url, init) => {
        assert.equal(url.origin, "https://sisedu-plus.thousand-ccd.workers.dev");
        assert.equal(init.redirect, "error");
        assert.equal(init.headers.Cookie, undefined);
        if (init.body) init.headers["Content-Length"] = String(Buffer.byteLength(init.body));
        return routeCommunity(new Request(url, init), env);
    });
    async function render(body, ip = "192.0.2.1", id = "") {
        const host = "sisedu-plus.onrender.com";
        const headers = { host, origin: "https://" + host, "content-type": "application/json", cookie: "synthetic" };
        const req = { body, headers, hostname: host, get: name => headers[name], ip,
            method: body ? "POST" : "GET", originalUrl: "/plus/themes?id=" + id };
        const res = {
            set() { return this; }, type() { return this; },
            status(code) { this.code = code; return this; },
            send(text) { this.value = JSON.parse(text); },
            json(value) { this.value = value; },
        };
        await relay(req, res);
        return res;
    }
    const challenge = await render({ action: "challenge" });
    assert.equal(challenge.code, 200);
    const attempt = { ...theme, challenge: challenge.value.id, answer: captcha.generate().answer };
    assert.equal((await render(attempt, "192.0.2.2")).code, 403);
    const uploaded = await render(attempt);
    assert.equal(uploaded.code, 201);
    const { id, removal } = uploaded.value;
    assert.deepEqual((await render()).value, await (await send()).json());
    assert.equal((await render(null, undefined, id)).value.css, theme.css);
    assert.equal((await render({ action: "challenge" }, "192.0.2.2")).code, 200);
    assert.equal((await render({ action: "remove", id, removal })).code, 200);
    assert.deepEqual(await (await send()).json(), []);
    const forged = new Request(origin + "/plus/themes", {
        method: "POST", headers: { Origin: origin, "Content-Type": "application/json", "Content-Length": "2",
            "X-Theme-Visitor": "0".repeat(64), Authorization: "Bearer invalid" }, body: "{}",
    });
    assert.equal((await routeCommunity(forged, env)).status, 403);
});
