const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { patchResponse, patchBody, rewriteLocation, patchableType } = require("../src/portal.cjs");

const html = readFileSync(__dirname + "/fixtures/portal.html", "utf8");
const js = readFileSync(__dirname + "/fixtures/editor.txt", "utf8");
const origin = "https://proxy.example";
const patch = (body, type = "text/html") => patchBody(body, type, origin);

test("injects once inside the actual head, before and after portal scripts", () => {
    const output = patch(html);
    assert.match(output, /<HEAD data-value="a > b"><script src="\/plus\/early.js"><\/script>/);
    assert.ok(output.includes('const marker = "</head>";'));
    assert.match(output, /app.js"><\/script>\s*<link rel="stylesheet" href="\/plus\/skin.css"><script src="\/plus\/plus-settings.js" defer><\/script><script src="\/plus\/skin.js" defer><\/script><\/HEAD>/);
    assert.ok(output.includes('href="https://proxy.example/student"'));
    assert.equal(patch(output), output);
    assert.ok(patch("<html><head></head><body></body></html>").includes("/plus/skin.js"));
});

test("incomplete, ambiguous or unrelated markup receives no partial injection", () => {
    for (const source of [
        "<header>title</header>", "<head><body></body></head>", "<head>missing end",
        "<head><script>missing end</head>", "<!-- <head></head> --><body></body>",
        "<body><script>const html='<head></head>';</script></body>",
        '<head><script src="/plus/early.js"></script></head>',
    ]) assert.equal(patch(source), source);
});

test("only portal origins in HTML and JS change, other response types pass through", () => {
    assert.ok(patchableType("text/html; charset=UTF-8"));
    assert.ok(patchableType("application/javascript"));
    assert.ok(patchableType("text/javascript; charset=utf-8"));
    assert.equal(patch(js, "application/json"), js);
    assert.equal(patchableType("application/octet-stream"), false);
    assert.equal(patchableType(""), false);
    const other = "https://www.sisedu.org.example/path";
    assert.equal(patch(other), other);
    assert.ok(patch(js, "text/javascript").includes(origin + "/settings"));
    assert.equal(patchBody(html, "text/html", "invalid origin"), html);
});

test("redirects preserve classroom paths, search and fragments, and leave other hosts alone", () => {
    const url = "https://www.sisedu.org/student/classroom/12345/";
    assert.equal(rewriteLocation("../12345?view=test#tab", url), "/student/classroom/12345?view=test#tab");
    assert.equal(rewriteLocation("https://www.sisedu.org/login", url), "/login");
    assert.equal(rewriteLocation("/login", url), "/login");
    for (const location of ["https://example.net/", "//example.net", "http://[", null]) {
        assert.equal(rewriteLocation(location, url), location);
    }
});

test("navigation preferences preserve upstream cancellation and warning behavior", async () => {
    const output = patch(js, "application/javascript");
    assert.equal(patch(output, "application/javascript"), output);
    async function navigate(type, delta, dirty, back, warnings) {
        let cancelled = false;
        const messages = [];
        const hook = runInNewContext(output, {
            d: { hasUnsavedChanges: dirty }, t: "light",
            beforeNavigate: (callback) => callback,
            notify: (message) => messages.push(message),
            window: { siseduPlus: { enabled: (key) => ({ back, warnings })[key] } },
        });
        await hook({ type, delta, shallow: false, cancel() { cancelled = true; } });
        return { cancelled, messages };
    }
    assert.equal((await navigate("popstate", -1, true, true, false)).cancelled, false);
    assert.equal((await navigate("leave", 0, false, false, true)).cancelled, false);
    assert.equal((await navigate("popstate", -1, true, true, true)).messages[0], "Please save your changes before leaving");
    assert.equal((await navigate("popstate", -1, false, false, false)).cancelled, true);
    assert.equal((await navigate("popstate", 1, false, true, false)).cancelled, true);
    assert.deepEqual((await navigate("link", 0, true, true, false)).messages, ["Please use the Done button to leave"]);
});

test("unknown editor bundles keep their original code", () => {
    for (const changed of ["const s = '<head></head>';", js.replace("hasUnsavedChanges", "dirty"),
        js.replace("d.hasUnsavedChanges", "state.d.hasUnsavedChanges"),
        js.replace("Done button", "Exit button"), js.replace("cancel:c", "cancel:plusType")]) {
        const body = changed.replace("https://www.sisedu.org", origin);
        assert.equal(patch(body, "text/javascript"), body);
    }
});

test("Fetch response patch preserves distinct cookies, status and unrelated headers", async () => {
    const upstream = new Response(html, {
        headers: [
            ["Content-Type", "text/html"],
            ["Content-Length", String(html.length)],
            ["Content-Security-Policy", "default-src 'self'"],
            ["X-Frame-Options", "DENY"],
            ["Cache-Control", "no-store"],
            ["Set-Cookie", "theme=dark; Domain=www.sisedu.org; Path=/"],
            ["Set-Cookie", "scale=100; Path=/; Domain=.sisedu.org"],
        ],
    });
    const result = await patchResponse(upstream, "https://www.sisedu.org/", origin);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get("cache-control"), "no-store");
    assert.equal(result.headers.has("content-length"), false);
    assert.equal(result.headers.get("content-security-policy"), "default-src 'self'; frame-ancestors 'none'");
    assert.equal(result.headers.get("x-frame-options"), "DENY");
    assert.deepEqual(result.headers.getSetCookie(), ["theme=dark; Path=/", "scale=100; Path=/"]);
    assert.equal(await result.text(), patch(html));
});

test("Fetch handles redirects, empty responses and untouched binary streams", async () => {
    const url = "https://www.sisedu.org/student/classroom/12345/";
    const redirect = new Response(null, { status: 308, headers: { Location: "../12345" } });
    const result = await patchResponse(redirect, url, origin);
    assert.equal(result.headers.get("location"), "/student/classroom/12345");
    assert.equal(result.status, 308);
    assert.equal(result.body, null);
    const empty = new Response(null, { status: 304, headers: { "Content-Type": "text/html" } });
    assert.equal((await patchResponse(empty, url, origin)).body, null);
    const raw = new Response(new Uint8Array([0, 255, 32]), { headers: { "Content-Length": "3" } });
    const stream = await patchResponse(raw, url, origin);
    assert.equal(stream.headers.get("content-length"), "3");
    assert.deepEqual(new Uint8Array(await stream.arrayBuffer()), new Uint8Array([0, 255, 32]));
});
