// Run with Node 24 and npm ci. Stub only the Worker's static asset binding and text imports.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { once } from "node:events";

registerHooks({
    load(url, context, next) {
        if (!url.endsWith(".html") && !url.endsWith("/robots.txt")) return next(url, context);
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
    const denied = await get("/synthetic-write", { method: "POST", headers: { Origin: "https://other.example" } });
    assert.equal(denied.status, 403);
    assert.deepEqual(await (await get("/health")).json(), { status: "ok" });
    for (const path of ["/plus/themes.js", "/plus/theme-catalog.js", "/plus/profile-picture.js", "/plus/privacy.js", "/plus/skin.js", "/plus/plus-settings.js", "/plus/early.js", "/plus/skin.css"]) {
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

async function checkCrawlers(get) {
    const visit = agent => get("/settings/plus", { headers: { "User-Agent": agent } });
    for (const agent of ["Googlebot/2.1", "ChatGPT-User/1.0"]) {
        assert.equal((await visit(agent)).status, 302, agent);
    }
    for (const agent of ["Applebot-Extended", "GPTBot/1.0", "UnknownCrawler"]) {
        assert.equal((await visit(agent)).status, 403, agent);
    }
    assert.match(await (await visit("Mozilla/5.0")).text(), /anubis_challenge/);
}

const testSecret = crypto.randomUUID();
await checkCrawlers((path, init) => worker.fetch(new Request("https://fixture.example" + path, init),
    { ...env, ANUBIS_SECRET: testSecret }));
await check((path, init) => worker.fetch(new Request("https://fixture.example" + path, init), env));
console.log("Worker routes passed");
if (!process.argv.includes("--worker-only")) {
    process.env.PORT = "0";
    delete process.env.ANUBIS_URL;
    delete process.env.ANUBIS_SECRET;
    const server = createRequire(import.meta.url)("../index.js");
    try {
        if (!server.listening) await once(server, "listening");
        const origin = "http://127.0.0.1:" + server.address().port;
        await check((path, init) => fetch(origin + path, { ...init, redirect: "manual" }));
        const malformed = await fetch(origin + "/plus/feedback", {
            method: "POST", headers: { Origin: origin, "Content-Type": "application/json" }, body: "synthetic-invalid",
        });
        assert.equal(malformed.status, 400);
        assert.equal(await malformed.text(), "Bad Request");
        const game = await fetch(origin + "/games/chat/index.html");
        assert.equal(game.status, 200);
        assert.match(game.headers.get("content-security-policy"), /form-action 'none'/);
        process.env.ANUBIS_SECRET = testSecret;
        await checkCrawlers((path, init) => fetch(origin + path, { ...init, redirect: "manual" }));
        console.log("Express routes passed");
    } finally {
        server.close();
    }
}
