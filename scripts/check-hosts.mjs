// Run with Node 24 and npm ci. Stub only the Worker's static asset binding and HTML import.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { once } from "node:events";

registerHooks({
    load(url, context, next) {
        if (!url.endsWith(".html")) return next(url, context);
        const html = readFileSync(new URL(url), "utf8");
        return { format: "module", source: "export default " + JSON.stringify(html), shortCircuit: true };
    },
});
const { default: worker } = await import("../src/index.js");
const env = {
    ASSETS: {
        fetch(request) {
            const path = new URL(request.url).pathname;
            return new Response(readFileSync("public" + path));
        },
    },
};

async function check(get) {
    assert.deepEqual(await (await get("/health")).json(), { status: "ok" });
    for (const path of ["/plus/skin.js", "/plus/plus-settings.js", "/plus/early.js", "/plus/skin.css"]) {
        const response = await get(path);
        assert.equal(response.status, 200, path);
        assert.equal(await response.text(), readFileSync("public" + path.slice(5), "utf8"));
    }
    for (const [path, status, location] of [
        ["/plus/settings/", 308, "/settings/plus"],
        ["/settings/plus", 302, "/settings?sisedu-plus=1"],
    ]) {
        const response = await get(path);
        assert.equal(response.status, status);
        assert.equal(response.headers.get("location"), location);
    }
}

await check(path => worker.fetch(new Request("https://fixture.example" + path), env));
console.log("Worker routes passed");
if (!process.argv.includes("--worker-only")) {
    process.env.PORT = "0";
    const server = createRequire(import.meta.url)("../index.js");
    try {
        if (!server.listening) await once(server, "listening");
        const origin = "http://127.0.0.1:" + server.address().port;
        await check(path => fetch(origin + path, { redirect: "manual" }));
        const game = await fetch(origin + "/games/chat/index.html");
        assert.equal(game.status, 200);
        assert.match(game.headers.get("content-security-policy"), /form-action 'none'/);
        console.log("Express routes passed");
    } finally {
        server.close();
    }
}
