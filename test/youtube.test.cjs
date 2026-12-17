const test = require("node:test");
const assert = require("node:assert/strict");
const { browse, parseFeed } = require("../src/youtube.cjs");

const feed = `<feed><entry><yt:videoId>M7lc1UVf-VE</yt:videoId>
    <title>One &amp; Two &#39;24</title><author><name>Channel</name></author>
    <published>2026-01-01T00:00:00Z</published></entry>
    <entry><title>Incomplete</title></entry></feed>`;

test("channel feeds decode titles and skip incomplete or invalid entries", () => {
    assert.deepEqual(parseFeed(feed, "Tech"), [{
        id: "M7lc1UVf-VE", title: "One & Two '24", channel: "Channel",
        published: "2026-01-01T00:00:00Z", topic: "Tech",
    }]);
    assert.deepEqual(parseFeed(feed.replace("M7lc1UVf-VE", "https://example.org"), "Tech"), []);
});

test("browsing works with no key and partial upstream outages", async t => {
    let first = true;
    t.mock.method(global, "fetch", async url => {
        assert.equal(new URL(url).hostname, "www.youtube.com");
        if (!first) throw new Error("Unavailable");
        first = false;
        return new Response(feed);
    });
    const result = await browse(new URLSearchParams());
    assert.equal(result.wideSearch, false);
    assert.equal(result.partial, true);
    assert.equal(result.videos.length, 1);
    assert.equal((await browse(new URLSearchParams("q=test"))).error, 503);
});

test("YouTube Data API search keeps credentials on the server and limits results to embeddable videos", async t => {
    t.mock.method(global, "fetch", async (url, options) => {
        assert.equal(url.origin, "https://www.googleapis.com");
        assert.equal(url.searchParams.get("videoEmbeddable"), "true");
        assert.equal(url.searchParams.get("safeSearch"), "strict");
        assert.equal(url.searchParams.get("videoSyndicated"), "true");
        assert.equal(url.searchParams.get("pageToken"), "abc");
        assert.equal(url.searchParams.get("q"), "test & demo");
        assert.equal(options.headers["X-Goog-Api-Key"], "fixture-key");
        assert.equal(url.href.includes("fixture-key"), false);
        return Response.json({ items: [{ id: { videoId: "M7lc1UVf-VE" }, snippet: {
            title: "Test &amp; demo", channelTitle: "Channel",
        } }], nextPageToken: "next" });
    });
    const result = await browse(new URLSearchParams({ q: "test & demo", page: "abc" }), "fixture-key");
    assert.equal(result.videos[0].title, "Test & demo");
    assert.equal(result.nextPageToken, "next");
    assert.equal(JSON.stringify(result).includes("fixture-key"), false);
});

test("playback checks video status and handles private or missing videos", async t => {
    let items = [{ status: { embeddable: true, madeForKids: true, privacyStatus: "public" } }];
    const mock = t.mock.method(global, "fetch", async () => Response.json({ items }));
    const params = new URLSearchParams("id=M7lc1UVf-VE");
    assert.deepEqual(await browse(params, "fixture"), { playable: true, madeForKids: true });
    const [url] = mock.mock.calls[0].arguments;
    assert.equal(url.pathname, "/youtube/v3/videos");
    assert.equal(url.searchParams.get("part"), "status");
    assert.equal(url.searchParams.get("id"), params.get("id"));
    for (const status of [{ embeddable: true, privacyStatus: "private" }, { embeddable: false }]) {
        items = [{ status }];
        assert.equal((await browse(params, "fixture")).playable, false);
    }
    items = [];
    assert.equal((await browse(params, "fixture")).playable, false);
});

test("bad video IDs, mixed requests and oversized queries use no API quota", async t => {
    const mock = t.mock.method(global, "fetch", assert.fail);
    for (const query of ["id=bad", "id=M7lc1UVf-VE&q=test", "page=abc", "q=abc&page=!", "q=" + "a".repeat(101)]) {
        assert.equal((await browse(new URLSearchParams(query), "fixture")).error, 400);
    }
    assert.equal(mock.mock.callCount(), 0);
});

test("quota errors and upstream failures return only a safe error code", async t => {
    let reason = "quotaExceeded";
    t.mock.method(global, "fetch", async () => Response.json({
        error: { errors: [{ reason }], message: "private error details" },
    }, { status: 403 }));
    const params = new URLSearchParams("q=example");
    assert.deepEqual(await browse(params, "fixture"), { error: 429 });
    reason = "forbidden";
    assert.deepEqual(await browse(params, "fixture"), { error: 502 });
});
