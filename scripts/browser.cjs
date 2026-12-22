// Run a synthetic portal in a temporary Firefox profile. No school account or upstream traffic.
const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { mkdtempSync, readFileSync, rmSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { once } = require("node:events");
const { patchBody } = require("../src/portal.cjs");

async function exercisePortal() {
    const check = (condition, message) => {
        if (!condition) throw new Error(message);
    };
    const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const visit = async path => {
        history.pushState(null, "", path);
        document.body.append(document.createElement("br"));
        await settle();
    };
    const visible = selector => document.querySelector(selector)?.getClientRects().length > 0;
    await settle();
    check(!visible("#google") && !visible("#divider"), "Login provider still visible");
    check(visible("#password") && visible("#drive") && visible("#other") && visible("a[href='#classroom']"),
        "Unrelated content hidden");
    await visit("/settings?sisedu-plus=1");
    check(document.querySelectorAll(".plus-settings-panel").length === 1, "Missing or duplicate settings");
    document.querySelector("[data-preference=dark]").click();
    check(document.documentElement.classList.contains("plus-dark"), "Dark mode toggle failed");
    await visit("/student");
    check(!document.querySelector(".plus-settings-panel, .plus-settings-group"), "Settings leaked across routes");
    const control = document.createElement("button");
    control.textContent = "Sign in with Google";
    document.body.append(control);
    await settle();
    check(!control.hidden, "Login filter ran outside login");
    await visit("/settings#sisedu-plus");
    check(document.querySelector("[data-preference=dark]").checked, "Preference lost on navigation");
}

async function run() {
    const html = readFileSync("test/fixtures/login.html", "utf8");
    const assets = new Map(["early.js", "skin.js", "skin.css", "plus-settings.js"].map(name =>
        ["/plus/" + name, readFileSync("public/" + name)]));
    const server = createServer((req, res) => {
        if (req.url === "/login") {
            res.setHeader("Content-Type", "text/html");
            const script = `<script>onload = () => (${exercisePortal})().then(() => fetch("/ok"),
                error => fetch("/fail?" + encodeURIComponent(error.message)))</script>`;
            return res.end(patchBody(html.replace("</body>", script + "</body>"), "text/html", origin));
        }
        if (assets.has(req.url)) {
            res.setHeader("Content-Type", req.url.endsWith(".css") ? "text/css" : "text/javascript");
            return res.end(assets.get(req.url));
        }
        if (req.url === "/ok" || req.url.startsWith("/fail?")) server.emit("result", req.url);
        res.writeHead(404).end();
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const profile = mkdtempSync(join(tmpdir(), "plus-firefox-"));
    const browser = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, origin + "/login"]);
    browser.stderr.pipe(process.stderr);
    const closed = new Promise(resolve => browser.once("close", resolve));
    try {
        const [result] = await Promise.race([
            once(server, "result", { signal: AbortSignal.timeout(30000) }),
            once(browser, "exit").then(() => { throw new Error("Firefox exited before checks completed"); }),
        ]);
        if (result !== "/ok") throw new Error(decodeURIComponent(result.slice(6)));
        console.log("Firefox login, navigation and preferences passed");
    } finally {
        server.close();
        browser.kill();
        await closed;
        rmSync(profile, { recursive: true, force: true });
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
