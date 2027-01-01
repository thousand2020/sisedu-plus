// Run a synthetic portal in a temporary Firefox profile. No school account or upstream traffic.
const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { WebSocketServer } = require("ws");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { once } = require("node:events");
const { policies } = require("../src/static-node.cjs");
const { patchBody } = require("../src/portal.cjs");

async function exercisePromotion(piece, name) {
    const square = id => document.querySelector(`[data-square="${id}"]`);
    const dialog = document.querySelector("#promotion");
    const choose = async value => {
        if (!dialog.open) throw new Error("Promotion dialog did not open");
        const closed = new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
        dialog.querySelector(`button[value="${value}"]`).click();
        if (dialog.open) throw new Error("Promotion button did not close the dialog");
        await closed;
    };
    // Race both pawns up the board, then capture the rook on a8.
    for (const id of "a2 a4 h7 h5 a4 a5 h5 h4 a5 a6 h4 h3 a6 b7 h3 g2 b7 a8".split(" ")) {
        square(id).click();
    }
    await choose("");
    if (square("b7").getAttribute("aria-label") !== "b7, white pawn") throw new Error("Cancel moved the pawn");
    square("a8").click();
    await choose(piece);
    if (square("a8").getAttribute("aria-label") !== "a8, white " + name ||
        !document.querySelector("#status").textContent.startsWith("Black to move")) {
        throw new Error("Failed to promote to " + name);
    }
}

async function exercisePortal(themeFixture, fixtureDigits) {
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
    const sample = document.createElement("div");
    sample.innerHTML = themeFixture;
    document.body.append(sample);
    const style = selector => getComputedStyle(sample.querySelector(selector));
    check(style(".lesson").backgroundColor === "rgb(255, 255, 255)", "Light timetable changed");
    check(style(".class-context").backgroundImage.includes("255, 255, 255"), "Light banner changed");
    const dialogRoot = () => document.querySelector("#plus-display-confirm")?.shadowRoot;
    const respond = id => {
        const root = dialogRoot();
        check(root?.querySelector("dialog")?.open, "Missing display confirmation");
        root.getElementById(id).click();
        check(!dialogRoot(), "Display dialog stayed open");
    };
    const toggleTheme = title => document.querySelector('.plus-theme-card input[aria-label="' + title + '"]').click();
    function checkPalette(dark) {
        for (const [title, lightColor, darkColor] of [
            ["Mint", "rgb(245, 255, 251)", "rgb(25, 53, 49)"],
            ["Violet", "rgb(252, 250, 255)", "rgb(40, 32, 60)"],
        ]) {
            toggleTheme(title);
            for (const selector of [".ca-panel", ".lesson", ".timeline-card"]) {
                check(style(selector).backgroundColor === (dark ? darkColor : lightColor),
                    title + " palette missing on " + selector + " in " + (dark ? "dark" : "light") + " mode");
            }
            check(document.documentElement.classList.contains("plus-dark") === dark, "Theme changed display mode");
            respond("revert");
        }
        toggleTheme("Square corners");
        check(getComputedStyle(document.querySelector(".plus-settings-section")).borderRadius === "0px", "Square corners missing");
        respond("revert");
    }
    checkPalette(false);
    check(style(".lesson").backgroundColor === "rgb(255, 255, 255)", "Light palette didn't revert");
    const scale = document.querySelector("#plus-ui-scale");
    const setScale = value => {
        scale.value = value;
        scale.dispatchEvent(new Event("change"));
    };
    setScale(400);
    check(document.documentElement.style.fontSize === "400%" &&
        getComputedStyle(dialogRoot().querySelector("dialog")).fontSize === "14px", "Dialog scaled with page");
    respond("revert");
    check(scale.value === "100" && !document.documentElement.style.fontSize, "Scale didn't revert");
    setScale(125);
    respond("keep");
    document.querySelector(".plus-scale button").click();
    respond("keep");
    check(localStorage.getItem("sisedu-plus:ui-scale") === "100", "Reset did not persist");
    document.querySelector("[data-preference=dark]").click();
    check(!localStorage.getItem("sisedu-plus:dark"), "Dark mode saved before confirmation");
    check(dialogRoot().getElementById("timer").textContent.includes("15"), "Missing countdown");
    await new Promise(resolve => setTimeout(resolve, 15500));
    check(!dialogRoot() && !document.documentElement.classList.contains("plus-dark"), "Dark mode timed out incorrectly");
    document.querySelector("[data-preference=dark]").click();
    respond("keep");
    check(document.documentElement.classList.contains("plus-dark"), "Dark mode toggle failed");
    for (const selector of [".ca-panel", ".class-context", ".pinned", ".preview-toolbar",
        ".timetable-paper", ".lesson", ".timeline-card"]) {
        const card = style(selector);
        check(card.backgroundColor === "rgb(27, 37, 53)" && card.backgroundImage === "none",
            "Light surface in dark mode " + selector);
        check(card.color === "rgb(237, 242, 249)", "Unreadable text in dark mode " + selector);
    }
    check(style(".timeline").backgroundColor === "rgb(16, 23, 34)", "Light timeline");
    for (const selector of [".empty-cell", ".via-white"]) {
        check(!style(selector).backgroundImage.includes("255, 255, 255"), "White gradient " + selector);
    }
    checkPalette(true);
    const theme = selector => document.querySelector(".plus-themes " + selector);
    const clickTheme = action => theme('[data-action="' + action + '"]').click();
    const cards = () => [...document.querySelectorAll(".plus-theme-card")];
    const themeSearch = theme(".plus-theme-filters input");
    const filter = theme(".plus-theme-filters select");
    check(cards().length === 3 && !visible(".plus-theme-edit"), "Installed themes should open first");
    const home = theme(".plus-theme-home");
    for (const width of [700, 320, 240]) {
        home.style.width = width + "px";
        await settle();
        const sameRow = cards()[0].offsetTop === cards()[1].offsetTop;
        check(sameRow === (width === 700) && home.scrollWidth <= width + 1, "Card grid overflow at " + width);
    }
    home.style.width = "";
    themeSearch.value = "purple";
    themeSearch.dispatchEvent(new Event("input"));
    check(cards().length === 1 && cards()[0].textContent.includes("Violet"), "Theme search failed");
    themeSearch.value = "";
    themeSearch.dispatchEvent(new Event("input"));
    toggleTheme("Mint");
    respond("revert");
    check(!theme(".plus-theme-card input").checked && !localStorage.getItem("sisedu-plus:themes"),
        "Reverting a card changed its saved state");
    theme(".plus-theme-gear").click();
    check(visible(".plus-theme-edit") && !visible(".plus-theme-grid"), "Gear did not open the theme editor");
    const waitFor = async (predicate, message) => {
        for (let i = 0; i < 100 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 40));
        check(predicate(), message);
    };
    const share = theme(".plus-theme-publish");
    const library = theme(".plus-theme-library");
    const sharedStatus = share.querySelector("output");
    share.open = true;
    await waitFor(() => share.querySelector("img").naturalWidth === 160 && share.querySelector("audio").readyState >= 1,
        "Missing image or audio code");
    share.querySelector("input").value = fixtureDigits;
    clickTheme("publish");
    await waitFor(() => sharedStatus.textContent.startsWith("Published"), "Theme upload failed");
    clickTheme("back");
    library.open = true;
    const rows = () => theme(".plus-theme-list").children;
    await waitFor(() => rows().length === 4, "Published theme missing");
    library.querySelector("input").value = "mint";
    library.querySelector("input").dispatchEvent(new Event("input"));
    check(rows().length === 2, "Catalog search failed");
    rows()[1].querySelector("button").click();
    await waitFor(() => !library.open, "Shared theme did not open for review");
    check(!dialogRoot() && !localStorage.getItem("sisedu-plus:themes"), "Shared CSS applied without consent");
    clickTheme("back");
    library.open = true;
    const confirmBefore = window.confirm;
    window.confirm = () => true;
    rows()[1].querySelector("button:last-child").click();
    window.confirm = confirmBefore;
    await waitFor(() => rows().length === 1, "Unpublish failed");
    library.open = share.open = false;
    theme(".plus-theme-gear").click();
    theme(".plus-theme-edit [type=checkbox]").click();
    const starter = theme("textarea").value;
    for (const invalid of ["@import 'file.css'; body { color: red }", "a {background: URL(pic.png)}",
        "a {background: image-set('pic.png' 1x)}", "a {background: u\\72l(pic.png)}"]) {
        theme("textarea").value = invalid;
        clickTheme("save");
        check(theme(".plus-theme-status").textContent.includes("local CSS"), "Accepted a resource reference");
    }
    theme("textarea").value = starter;
    clickTheme("save");
    check(style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme preview missing");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    check(style(".lesson").backgroundColor === "rgb(27, 37, 53)", "Preview did not revert");
    clickTheme("save");
    respond("keep");
    check(style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme not applied");
    const transfer = new DataTransfer();
    const custom = "/* @name Plum\n * @author Test author\n * @description Plum highlights */\n:root { --test-theme: plum; }";
    transfer.items.add(new File([custom], "import.theme.css", { type: "text/css" }));
    const input = theme('[type="file"]');
    input.files = transfer.files;
    await input.onchange();
    const token = (doc = document) => getComputedStyle(doc.documentElement).getPropertyValue("--test-theme").trim();
    check(!token() && theme('[type="text"]').value === "Plum", "CSS import should open a draft");
    const click = HTMLAnchorElement.prototype.click;
    let exported;
    HTMLAnchorElement.prototype.click = function () { exported = this; };
    try {
        clickTheme("export");
    } finally {
        HTMLAnchorElement.prototype.click = click;
    }
    check(exported.download === "Plum.theme.css" && await (await fetch(exported.href)).text() === custom,
        "Export changed the theme");
    clickTheme("save");
    respond("keep");
    check(token() === "plum" && style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme stacking failed");
    filter.value = "on";
    filter.dispatchEvent(new Event("change"));
    check(cards().length === 2 && cards()[1].textContent.includes("by Test author") &&
        cards()[1].textContent.includes("Plum highlights"), "Enabled filter or theme metadata missing");
    toggleTheme("Plum");
    respond("keep");
    check(!token() && cards().length === 1, "Disabled theme still active");
    filter.value = "local";
    filter.dispatchEvent(new Event("change"));
    check(cards().length === 1, "Local filter failed");
    toggleTheme("Plum");
    respond("keep");
    sample.remove();
    await visit("/login");
    check(!token(), "Custom CSS leaked onto login");
    await visit("/student");
    check(!document.querySelector(".plus-settings-panel, .plus-settings-group"), "Settings leaked across routes");
    const control = document.createElement("button");
    control.textContent = "Sign in with Google";
    document.body.append(control);
    await settle();
    check(!control.hidden, "Login filter ran outside login");
    await visit("/settings#sisedu-plus");
    check(document.querySelector("[data-preference=dark]").checked, "Preference lost on navigation");

    const catalog = document.createElement("iframe");
    catalog.className = "plus-editor-games-frame";
    catalog.src = "/games/";
    const loaded = new Promise(resolve => catalog.addEventListener("load", resolve, { once: true }));
    document.body.append(catalog);
    await loaded;
    check(token() === "plum" && token(catalog.contentDocument) === "plum", "Saved theme missing after navigation");
    const catalogColor = () => getComputedStyle(catalog.contentDocument.body).backgroundColor;
    check(catalogColor() === "rgb(16, 37, 34)", "Dark Mint missing from games");
    document.querySelector("[data-preference=dark]").click();
    respond("keep");
    await waitFor(() => catalogColor() === "rgb(224, 245, 239)", "Mint didn't switch to light in games");
    check(getComputedStyle(theme(".plus-theme-card")).backgroundColor === "rgb(224, 245, 239)",
        "Mint didn't switch to light in settings");
    const safe = document.createElement("iframe");
    safe.style.cssText = "position:fixed;top:0;left:0";
    safe.src = "/settings?sisedu-plus=1&themes=off";
    const ready = new Promise(resolve => safe.onload = resolve);
    document.body.append(safe);
    await ready;
    await waitFor(() => safe.contentDocument.querySelector(".plus-themes")?.open, "Recovery settings did not open");
    check(!token(safe.contentDocument), "Recovery mode applied a theme");
    safe.remove();
    clickTheme("disable");
    respond("keep");
    await settle();
    check(!token() && !token(catalog.contentDocument), "Disable all missed the catalog");
    const results = catalog.contentDocument.querySelector("#game-results");
    check(results.childElementCount > 200, "Game catalog did not load");
    for (const [width, height] of [[412, 660], [320, 520], [640, 320], [800, 600]]) {
        catalog.style.width = width + "px";
        catalog.style.height = height + "px";
        await settle();
        for (const card of results.children) {
            const bounds = card.getBoundingClientRect();
            for (const child of card.children) {
                const box = child.getBoundingClientRect();
                check(box.top >= bounds.top && box.bottom <= bounds.bottom && box.left >= bounds.left &&
                    box.right <= bounds.right, "Card overflow at " + width + "px in " + card.dataset.game);
            }
        }
    }
    const menu = catalog.contentDocument;
    const search = menu.querySelector("#game-search");
    menu.querySelector('#game-categories [value="experimental"]').click();
    check(results.childElementCount === 27, "Wrong Experimental results");
    search.value = "EasyFun";
    search.dispatchEvent(new Event("input"));
    const cloudIds = [...results.querySelectorAll("[data-game]")].map(card => card.dataset.game);
    check(cloudIds.length === 16, "Missing EasyFun games");
    search.value = "RPG";
    search.dispatchEvent(new Event("input"));
    check(results.childElementCount === 4, "Wrong RPG results");
    menu.querySelector('#game-modes [value="multi"]').click();
    check(results.childElementCount === 3 && !results.querySelector('[data-game="easyfun-honkai"]'),
        "Wrong multiplayer RPG results");
    menu.querySelector('#game-modes [value="all"]').click();
    search.value = "Puzzles";
    search.dispatchEvent(new Event("input"));
    check(results.querySelectorAll('[data-game^="quenq-"]').length === 3, "Missing Quenq puzzle results");
    search.value = "Quenq";
    search.dispatchEvent(new Event("input"));
    check(results.querySelectorAll("[data-game]").length === 11, "Missing Quenq games");
    menu.querySelector('#game-modes [value="multi"]').click();
    check(results.querySelectorAll("[data-game]").length === 2, "Unexpected Quenq multiplayer entries");
    results.querySelector('[data-game="quenq-driving"]').click();
    const player = menu.querySelector("#game-player");
    check(player.src === "https://static.quenq.com/apps/dr-driving/app.html", "Incorrect player URL");
    check(!player.sandbox.contains("allow-popups"), "Game can open a new tab");
    const select = menu.querySelector("#game-select");
    select.value = "quenq-minecraft";
    select.dispatchEvent(new Event("change"));
    const fallback = menu.querySelector("#fallback");
    check(!fallback.hidden && fallback.textContent.includes("Eaglercraft"), "Missing Minecraft backup");
    fallback.click();
    check(select.value === "eaglercraft" && fallback.hidden &&
        player.src === "https://client.eaglercraft.win/eagler-files/1.8/Main/index.html", "Wrong backup player");
    check(player.sandbox.contains("allow-pointer-lock") && !player.sandbox.contains("allow-forms"),
        "Unexpected Eaglercraft permissions");
    for (const id of cloudIds) {
        select.value = id;
        select.dispatchEvent(new Event("change"));
        check(player.src.startsWith("https://www.easyfun.gg/cloud-games/") &&
            !player.sandbox.contains("allow-popups") && !player.sandbox.contains("allow-top-navigation") &&
            !player.sandbox.contains("allow-forms"), "Unexpected EasyFun player or permissions " + id);
    }
    select.value = "fortnite";
    select.dispatchEvent(new Event("change"));
    const fortnite = "https://www.easyfun.gg/cloud-games/fortnite-battle-royale-cloud-online.html";
    check(player.src === fortnite && !fallback.hidden, "Missing Fortnite guest player");
    fallback.click();
    check(player.src === "https://web.cloudmoonapp.com/game/com.epicgames.fortnite/" &&
        player.sandbox.contains("allow-forms") && !player.sandbox.contains("allow-popups") &&
        !player.sandbox.contains("allow-top-navigation"), "Unexpected Fortnite player or permissions");
    fallback.click();
    check(player.src === fortnite && !player.sandbox.contains("allow-forms"), "Failed to restore EasyFun");
    // The fixture blocks all external frames. Simulate Neal.fun's documented completion event.
    select.value = "neal";
    select.dispatchEvent(new Event("change"));
    const neal = "https://embed.neal.fun";
    const complete = (origin = neal, source = player.contentWindow) => {
        const event = new MessageEvent("message", { origin, data: { type: "captcha-completed" } });
        Object.defineProperty(event, "source", { value: source });
        catalog.contentWindow.dispatchEvent(event);
    };
    const level = number => check(player.src === neal + "/not-a-robot/" + number, "Expected Neal.fun level " + number);
    level(1);
    player.dispatchEvent(new Event("load"));
    complete("https://other.example");
    complete(neal, window);
    level(1);
    complete();
    complete();
    level(2);
    const retry = menu.querySelector("#retry-level");
    check(retry && !retry.hidden, "Missing retry for blocked Neal.fun levels");
    retry.click();
    level(2);
    for (let number = 2; number <= 48; number++) {
        player.dispatchEvent(new Event("load"));
        complete();
        level(Math.min(number + 1, 48));
    }
    check(menu.querySelector("#player-message").textContent.includes("complete"), "Missing final level result");
    menu.querySelector("#restart-game").click();
    level(1);
    select.value = "fortnite";
    select.dispatchEvent(new Event("change"));
    complete();
    check(player.src === fortnite && retry.hidden, "Late completion or retry leaked into another game");
    const joined = new Promise(resolve => {
        function onRoom(event) {
            if (event.source !== player.contentWindow || event.data?.type !== "sisedu-chat-room") return;
            catalog.contentWindow.removeEventListener("message", onRoom);
            resolve(event.data.room);
        }
        catalog.contentWindow.addEventListener("message", onRoom);
    });
    catalog.contentWindow.location.hash = "chat=B";
    check(await joined === "B" && select.value === "chat", "Room link did not join chatroom B");
    const chat = player.contentWindow;
    const link = chat.document.querySelector("#room-link");
    check(link.value === location.origin + "/games/#chat=B", "Wrong chatroom link");
    Object.defineProperty(chat.navigator, "clipboard", { value: undefined });
    chat.document.querySelector("#copy-room").click();
    check(!link.hidden && link.selectionEnd === link.value.length, "Missing manual copy fallback");
    chat.receive({ data: JSON.stringify({ type: "file", kind: "text", id: "Guest 1002", data: "sample ✓" }) });
    const save = chat.document.querySelector('a[download="chat.txt"]');
    check(save?.protocol === "blob:", "Missing native TXT download");
    await settle();
    save.click();
    await new Promise(resolve => setTimeout(resolve, 1200));
    chat.document.querySelector("#leave").click();
    for (let i = 0; i < 50 && catalog.contentWindow.location.hash; i++) await settle();
    check(!catalog.contentWindow.location.hash, "Leaving chat kept the old room link");
    catalog.remove();

    for (const piece of ["q", "r", "b", "n"]) {
        const frame = document.createElement("iframe");
        frame.setAttribute("sandbox", "allow-scripts");
        frame.src = "/games/board/?piece=" + piece;
        const result = new Promise(resolve => {
            function receive(event) {
                if (event.source !== frame.contentWindow) return;
                window.removeEventListener("message", receive);
                resolve(event.data);
            }
            window.addEventListener("message", receive);
        });
        document.body.append(frame);
        const message = await result;
        frame.remove();
        check(message === "ok", message);
    }
}

async function run() {
    const themeFixture = readFileSync("test/fixtures/dark-mode.html", "utf8");
    const html = readFileSync("test/fixtures/login.html", "utf8");
    const assets = new Map(["early.js", "themes.js", "theme-catalog.js", "skin.js", "skin.css", "plus-settings.js"].map(name =>
        ["/plus/" + name, readFileSync("public/" + name)]));
    for (const file of ["catalog.css", "catalog.js", "player-config.js",
        "chat/chat.css", "chat/chat.js", "chat/attachments.js", "chat/protocol.js", "game-menu.js", "chogan/catalog.js", "chogan-saves.js", "fit-player.js", "youtube.js",
        "editor-clock.js", "board/board.mjs", "board/chess.mjs", "board/lichess.mjs"]) {
        assets.set("/games/" + file, readFileSync("public/games/" + file));
    }
    const board = readFileSync("public/games/board/index.html", "utf8");
    const express = require("express");
    const catalog = express();
    const captcha = require("../src/theme-captcha.cjs");
    const fixture = captcha.generate();
    captcha.generate = () => fixture;
    catalog.all("/plus/themes", express.json(), require("../src/community-node.cjs").themeHandler(":memory:"));
    const server = createServer((req, res) => {
        if (req.url.startsWith("/plus/themes?") || req.url === "/plus/themes") return catalog(req, res);
        const piece = req.url.match(/^\/games\/board\/\?piece=([qrbn])$/)?.[1];
        if (piece) {
            const name = { q: "queen", r: "rook", b: "bishop", n: "knight" }[piece];
            res.setHeader("Content-Type", "text/html");
            const script = `<script>onload = () => (${exercisePromotion})("${piece}", "${name}").then(
                () => parent.postMessage("ok", "*"), error => parent.postMessage(error.message, "*"))</script>`;
            return res.end(board.replace("</body>", script + "</body>"));
        }
        if (req.url.startsWith("/games/chat/?")) {
            res.setHeader("Content-Security-Policy", policies.get("chat"));
            res.setHeader("Content-Type", "text/html");
            return res.end(readFileSync("public/games/chat/index.html"));
        }
        if (req.url === "/games/") {
            // The test exercises player selection without contacting external providers.
            res.setHeader("Content-Security-Policy", "frame-src " + origin + "/games/chat/ blob:");
            res.setHeader("Content-Type", "text/html");
            return res.end(readFileSync("public/games/index.html"));
        }
        if (req.url === "/settings?sisedu-plus=1&themes=off") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            return res.end(patchBody(html, "text/html", origin));
        }
        if (req.url === "/login") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            const script = `<script>onload = () => (${exercisePortal})(${JSON.stringify(themeFixture)}, ${JSON.stringify(fixture.answer)}).then(() => fetch("/ok"),
                error => fetch("/fail?" + encodeURIComponent(error.message)))</script>`;
            return res.end(patchBody(html.replace("</body>", script + "</body>"), "text/html", origin));
        }
        if (assets.has(req.url)) {
            if (req.url.startsWith("/games/")) res.setHeader("Access-Control-Allow-Origin", "*");
            res.setHeader("Content-Type", req.url.endsWith(".css") ? "text/css" : "text/javascript");
            return res.end(assets.get(req.url));
        }
        if (req.url === "/ok" || req.url.startsWith("/fail?")) server.emit("result", req.url);
        res.writeHead(404).end();
    });
    const chat = new WebSocketServer({ server, path: "/games/chat/socket" });
    chat.on("connection", socket => {
        const room = socket.protocol.split(".")[1];
        socket.send(JSON.stringify({ type: "joined", id: "Guest 1001", room }));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://localhost:" + server.address().port;
    const profile = mkdtempSync(join(tmpdir(), "plus-firefox-"));
    writeFileSync(join(profile, "user.js"), [
        'user_pref("browser.download.folderList", 2);',
        'user_pref("browser.download.dir", ' + JSON.stringify(profile) + ');',
        'user_pref("browser.download.useDownloadDir", true);',
        'user_pref("browser.helperApps.neverAsk.saveToDisk", "text/plain");',
    ].join("\n"));
    const browser = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, origin + "/login"]);
    browser.stderr.pipe(process.stderr);
    const closed = new Promise(resolve => browser.once("close", resolve));
    try {
        const [result] = await Promise.race([
            once(server, "result", { signal: AbortSignal.timeout(50000) }),
            once(browser, "exit").then(() => { throw new Error("Firefox exited before checks completed"); }),
        ]);
        if (result !== "/ok") throw new Error(decodeURIComponent(result.slice(6)));
        if (readFileSync(join(profile, "chat.txt"), "utf8") !== "sample ✓") throw new Error("Incorrect TXT download");
        console.log("Firefox chat links, TXT download, login, navigation, preferences, theme publishing, dark mode, game catalog layout and chess promotions passed");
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
