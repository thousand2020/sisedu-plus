const test = require("node:test");
const assert = require("node:assert/strict");
const { handle, portalCookies } = require("../src/anubis.cjs");

const env = { ANUBIS_URL: "https://check.example", ANUBIS_SECRET: "synthetic-test-fixture-only-123456" };
const site = "https://site.example";
const pass = "/.within.website/x/cmd/anubis/api/pass-challenge";
const activity = "/.within.website/activity";
const headers = { "User-Agent": "Test browser", Origin: site };
const request = (path, cookie = "", method = "GET", extra = {}) =>
    handle(method, new URL(path, site), new Headers({ ...headers, cookie, ...extra }), env, "192.0.2.1");

test("challenge subrequests keep portal data and credentials private", async t => {
    const fetcher = t.mock.method(global, "fetch", () => new Response("check", {
        headers: { "Set-Cookie": "plus-check-cookie-verification=fixture; Secure" },
    }));
    const result = await request("/student?private=1", "school=test", "GET", { authorization: "synthetic" });
    assert.equal(await result.text(), "check");
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    const [url, options] = fetcher.mock.calls[0].arguments;
    assert.equal(url.href, env.ANUBIS_URL + "/");
    assert.equal(options.headers.get("cookie"), null);
    assert.equal(options.headers.get("authorization"), null);
    assert.equal(options.redirect, "manual");
    assert.equal(portalCookies("school=a; __Host-plus-active=1; __Host-plus-visit=b; plus-check-cookie-verification=c; other=d"),
        "school=a; other=d");
});

test("only a successful Anubis pass issues a visit, renewed on activity and expired after four idle hours", async t => {
    const start = Date.now();
    let hours = 0;
    t.mock.method(Date, "now", () => start + hours * 3600000);
    const fetcher = t.mock.method(global, "fetch", () => new Response(null, {
        status: 302, headers: { Location: "/", "Set-Cookie": "plus-check-auth=synthetic; Secure" },
    }));
    const destination = site + "/games/?game=x#play";
    const result = await request(pass + "?redir=" + encodeURIComponent(destination),
        "school=private; plus-check-cookie-verification=fixture");
    assert.equal(result.status, 303);
    assert.equal(result.headers.get("location"), destination);
    const [target, options] = fetcher.mock.calls[0].arguments;
    assert.equal(target.searchParams.get("redir"), "/");
    assert.equal(options.headers.get("cookie"), "plus-check-cookie-verification=fixture");
    const readVisit = response => {
        const line = response.headers.getSetCookie().find(item => item.startsWith("__Host-plus-visit="));
        assert.match(line, /HttpOnly; Path=\/; Secure; SameSite=Lax; Max-Age=14400/);
        return line.split(";")[0];
    };
    const first = readVisit(result);
    assert.equal(await request("/games/", first), null);
    assert.equal((await request(activity, first, "POST", { Origin: "https://other.example" })).status, 403);
    assert.equal((await request(activity, first, "POST", { "User-Agent": "Other" })).status, 401);
    assert.equal((await request(activity, first + "x", "POST")).status, 401);
    hours = 3;
    const renewed = await request(activity, first, "POST");
    assert.equal(renewed.status, 204);
    hours = 6;
    assert.equal((await request(activity, first, "POST")).status, 401);
    assert.equal(await request("/student", readVisit(renewed)), null);
    hours = 7;
    assert.equal((await request(activity, readVisit(renewed), "POST")).status, 401);
    assert.equal(fetcher.mock.callCount(), 1);
});

test("verification cannot redirect off-site, renew an invalid session or grant access during an outage", async t => {
    t.mock.method(global, "fetch", () => new Response(null, { status: 302, headers: { Location: "/" } }));
    assert.equal((await request(pass + "?redir=//other.example/")).status, 400);
    assert.equal((await request(pass + "?redir=/")).status, 403);
    assert.equal((await request(activity, "__Host-plus-active=1", "POST")).status, 401);
    assert.equal((await request("/.within.website/admin")).status, 404);
    global.fetch.mock.mockImplementation(() => { throw new Error("offline"); });
    assert.equal((await request("/games")).status, 503);
});

test("disabled installations, non-document requests and verified crawlers stay outside the check", async () => {
    const page = new URL("/student", site);
    assert.equal(await handle("GET", page, new Headers(), {}), null);
    assert.equal(await handle("GET", page, new Headers(), env, "192.0.2.1", true), null);
    for (const path of ["/health", "/robots.txt", "/sitemap.xml", "/games/chat/socket", "/plus/skin.js",
        "/games/youtube/browse", "/api/messages", "/googlee31b11090d263f9c.html"]) {
        assert.equal(await request(path), null, path);
    }
    assert.equal(await request("/student", "", "POST"), null);
    assert.equal(await request("/student", "", "GET", { "Sec-Fetch-Dest": "empty" }), null);
    assert.equal(await request("/socket", "", "GET", { Upgrade: "websocket" }), null);
});

test("Workers Free serves a fresh local challenge without forwarding portal data", async t => {
    const noNetwork = t.mock.method(global, "fetch", () => { throw new Error("unexpected external request"); });
    const settings = { ANUBIS_SECRET: env.ANUBIS_SECRET };
    const page = new URL("/student?example=private", site);
    const browser = new Headers({ ...headers, Cookie: "school=private" });
    const result = await handle("GET", page, browser, settings);
    const html = await result.text();
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.doesNotMatch(html, /private|school=/);
    const config = JSON.parse(html.match(/id="anubis_challenge">([^<]+)/)[1]);
    assert.deepEqual(config.rules, { algorithm: "fast", difficulty: 3 });
    assert.match(config.challenge.randomData, /^[0-9a-f]{64}$/);
    const token = result.headers.getSetCookie()[0].split(";")[0];
    browser.set("cookie", token);
    const next = await handle("GET", page, browser, settings);
    assert.ok(!(await next.text()).includes(config.challenge.randomData));
    const invalid = new URL(pass, site);
    invalid.search = new URLSearchParams({ id: config.challenge.id, redir: "/", nonce: "1", response: "invalid" });
    assert.equal((await handle("GET", invalid, browser, settings)).status, 403);
    assert.equal(noNetwork.mock.callCount(), 0);
});
