const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { PassThrough } = require("node:stream");
const { streamResponse, publicOrigin } = require("../src/stream-node.cjs");

test("local origins preserve HTTP, remote hosts and secure local requests use HTTPS", () => {
    for (const host of ["localhost:3000", "127.0.0.1", "[::1]:3001"]) {
        assert.equal(publicOrigin({ headers: { host } }), "http://" + host);
        assert.equal(publicOrigin({ headers: { host }, secure: true }), "https://" + host);
    }
    assert.equal(publicOrigin({ headers: { host: "school.example" } }), "https://school.example");
});

test("streaming delivers the first bytes before EOF and preserves range and encoding", async () => {
    const upstream = new PassThrough();
    const res = new PassThrough();
    const headers = new Map();
    res.setHeader = (name, value) => headers.set(name, value);
    upstream.statusCode = 206;
    upstream.headers = {
        "content-range": "bytes 0-2/10", "content-length": "3", "content-encoding": "gzip",
        "set-cookie": ["theme=dark; Domain=www.sisedu.org; Path=/", "scale=100; Path=/"],
        "connection": "keep-alive, X-Temporary", "x-temporary": "test",
    };
    streamResponse(upstream, { originalUrl: "/file" }, res);
    const received = once(res, "data");
    upstream.write(Buffer.from([0, 255]));
    assert.deepEqual((await received)[0], Buffer.from([0, 255]));
    const done = once(res, "end");
    upstream.end(Buffer.from([1]));
    await done;
    assert.equal(res.statusCode, 206);
    assert.equal(headers.get("content-range"), "bytes 0-2/10");
    assert.equal(headers.get("content-encoding"), "gzip");
    assert.deepEqual(headers.get("set-cookie"), ["theme=dark; Path=/", "scale=100; Path=/"]);
    assert.ok(!headers.has("connection") && !headers.has("x-temporary"));
});

test("a cancelled download closes its upstream", async () => {
    const source = Object.assign(new PassThrough(), { headers: {}, statusCode: 200 });
    const res = new PassThrough();
    const closed = new Promise(resolve => source.once("close", resolve));
    streamResponse(source, {}, res);
    res.destroy();
    await closed;
    assert.equal(source.destroyed, true);
});

test("streaming leaves room for the proxy's response close listeners", async () => {
    const upstream = Object.assign(new PassThrough(), { headers: {}, statusCode: 200 });
    const res = new PassThrough();
    const baseline = res.listenerCount("close");
    streamResponse(upstream, {}, res);
    assert.ok(res.listenerCount("close") <= baseline + 2);
    res.resume();
    const done = once(res, "finish");
    upstream.end("example");
    await done;
    assert.equal(res.listenerCount("close"), baseline);
});
