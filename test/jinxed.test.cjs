const test = require("node:test");
const assert = require("node:assert/strict");
const { relay, socketTarget } = require("../src/jinxed.cjs");

const root = "https://school.example/games/jinxed";
const guest = { method: "POST", headers: { Origin: "null", "Content-Type": "application/json" }, body: "{}" };

test("Jinxed runs in an opaque frame with local asset URLs and audio controls", async () => {
    const response = await relay(new Request(root + "/?catalog=1"), async (url, options) => {
        assert.equal(url, "https://jinxed.party/");
        assert.equal(options.redirect, "manual");
        return new Response('<head><script type="module" src="/assets/main.js"></script></head>', {
            headers: { "Content-Type": "text/html", "Set-Cookie": "example=discard", "X-Frame-Options": "deny" },
        });
    });
    assert.match(response.headers.get("Content-Security-Policy"), /^sandbox allow-scripts allow-forms;/);
    assert.equal(response.headers.has("Set-Cookie"), false);
    assert.match(await response.text(), /audio-controls\.js.*jinxed-player\.js.*\/games\/jinxed\/assets\/main\.js/);
});

test("guest room requests strip browser credentials and stop redirects", async () => {
    const request = new Request(root + "/api/rooms/ABCDE/join", guest);
    request.headers.set("Cookie", "ignored=example");
    request.headers.set("Authorization", "example");
    const response = await relay(request, async (url, options) => {
        assert.equal(url, "https://api.jinxed.party/api/rooms/ABCDE/join");
        assert.deepEqual([...options.headers.keys()], ["content-type", "origin", "referer"]);
        assert.equal(options.body, "{}");
        return Response.redirect("https://example.org/");
    });
    assert.equal(response.status, 502);
    assert.equal(response.headers.has("Location"), false);
});

test("unrelated paths, logins, purchases and non-guest writes cannot reach upstream", async () => {
    for (const path of ["/api/auth/google", "/api/shop/checkout", "/assets/other.html", "//unknown.example"]) {
        for (const init of [{}, guest]) {
            const res = await relay(new Request(root + path, init), assert.fail);
            assert.ok([403, 404].includes(res.status));
        }
    }
    const req = new Request(root + "/api/rooms", guest);
    req.headers.set("Origin", "https://school.example");
    assert.equal((await relay(req, assert.fail)).status, 403);
});

test("guest socket handshakes allow only the fixed room service and worker paths", () => {
    const protocol = "jinxed." + Buffer.from(JSON.stringify(["ABCDE", "fixture"])).toString("base64url");
    const url = new URL(root + "/w2/ws");
    assert.equal(socketTarget(url, "null", protocol), "https://api.jinxed.party/w2/ws?code=ABCDE&token=fixture");
    assert.equal(socketTarget(url, "https://school.example", protocol), null);
    assert.equal(socketTarget(url, "null", "jinxed.invalid"), null);
    assert.equal(socketTarget(new URL(root + "/other/ws"), "null", protocol), null);
});

test("guest API bounds request bytes even without a content length header", async () => {
    const request = new Request(root + "/api/rooms", { ...guest, body: "é".repeat(32769) });
    assert.equal((await relay(request, assert.fail)).status, 413);
});
