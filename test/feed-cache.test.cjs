const test = require("node:test");
const assert = require("node:assert/strict");
const { browse } = require("../src/youtube.cjs");

test("concurrent visitors share refreshes, use stale feeds and retry after backoff", async t => {
    let now = 0;
    let offline = false;
    t.mock.method(Date, "now", () => now);
    const fetch = t.mock.method(global, "fetch", async () => {
        if (offline) throw new Error("offline");
        return new Response(`<entry><yt:videoId>M7lc1UVf-VE</yt:videoId><title>Test</title>
            <name>Channel</name><published>2026-01-01T00:00:00Z</published></entry>`);
    });
    const visit = () => browse(new URLSearchParams());
    const results = await Promise.all(Array.from({ length: 5 }, visit));
    assert.ok(results.every(result => result.videos.length === 10 && !result.partial));
    await visit();
    assert.equal(fetch.mock.callCount(), 10);
    offline = true;
    now += 900000;
    const stale = await visit();
    assert.equal(stale.partial, true);
    assert.equal(stale.videos.length, 10);
    now += 29999;
    await visit();
    assert.equal(fetch.mock.callCount(), 20);
    offline = false;
    now++;
    assert.equal((await visit()).partial, false);
    assert.equal(fetch.mock.callCount(), 30);
});
