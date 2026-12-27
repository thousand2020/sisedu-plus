const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync, readdirSync, existsSync } = require("node:fs");
const { join, resolve, dirname } = require("node:path");
const root = join(__dirname, "../public/games/chogan");
const read = path => readFileSync(join(root, path), "utf8");
const catalog = JSON.parse(read("catalog.js").trim().slice("window.choganGames = ".length, -1).replace(/,\s*\]$/, "]"));

test("Chogan catalog has unique, local games with audio and editor controls", () => {
    const ids = new Set();
    for (const [category, id, name] of catalog) {
        assert.ok(["board", "cards", "puzzle", "skill"].includes(category));
        assert.match(id, /^[a-z0-9-]+$/);
        assert.ok(name && !ids.has(id));
        ids.add(id);
        const page = "games/" + id + "/index.html";
        const html = read(page);
        assert.match(html, /editor-clock\.js[\s\S]+audio-controls\.js[\s\S]+lib\/chogan\.js/);
        for (const [, path] of html.matchAll(/<(?:script|link) [^>]*(?:src|href)="([^"]+)"/g)) {
            const file = path.startsWith("/") ? join(root, "../..", path) : resolve(root, dirname(page), path);
            assert.ok(existsSync(file), id + " is missing " + path);
        }
    }
    assert.deepEqual([...ids].sort(), readdirSync(join(root, "games")).sort());
    for (const [, id] of read("../index.html").matchAll(/data-game="chogan\/([^"]+)"/g)) assert.ok(ids.has(id));
});

test("Chogan keeps source and font notices available in Credits", () => {
    const credits = read("CREDITS.txt");
    assert.match(credits, /MIT License/);
    assert.match(credits, /Copyright \(c\) 2026 Chogan/);
    for (const file of readdirSync(join(root, "fonts")).filter(file => file.endsWith(".txt"))) {
        assert.ok(credits.includes(read("fonts/" + file).trim()));
    }
});
