const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const read = name => readFileSync(require.resolve("../public/games/" + name), "utf8");
const context = { window: {} };
runInNewContext(read("chogan/catalog.js"), context);
runInNewContext(read("game-menu.js"), context);

test("every catalog option has a category and a player mode", () => {
    const select = read("index.html").split('id="game-select"')[1].split("</select>")[0];
    const ids = new Set();
    function check(id, row) {
        assert.ok(!ids.has(id), id);
        ids.add(id);
        const { category, mode } = context.gameDetails(id, row);
        assert.ok(category, id);
        assert.equal(mode === "none", category === "extras", id);
    }
    for (const [, id] of select.matchAll(/<option value="([^"]+)"/g)) check(id);
    for (const row of context.window.choganGames) {
        assert.ok([1, 2, 4].includes(row[3]), row[1]);
        check("chogan/" + row[1], row);
    }
    assert.equal(ids.size, 227);
});

test("the menu distinguishes shared-device games, online rooms, solo games and extras", () => {
    for (const [id, expected] of Object.entries({
        "connect-four": "both", webracing: "both", webdashers: "solo", sketch: "multi", "bot-hard": "solo",
        checkers: "multi", "puzzles/solo": "solo", chat: "none", youtube: "none",
        eightball: "both", dots: "both", "tower-defence": "solo",
    })) {
        const row = context.window.choganGames.find(game => game[1] === id);
        assert.equal(context.gameDetails(id, row).mode, expected, id);
    }
});

test("each catalog card has its own local SVG file or symbol", () => {
    const sprite = read("menu-icons.svg");
    const select = read("index.html").split('id="game-select"')[1].split("</select>")[0];
    const ids = Array.from(select.matchAll(/<option value="([^"]+)"/g), match => match[1]);
    for (const [, slug] of context.window.choganGames) ids.push("chogan/" + slug);
    const paths = new Set();
    for (const id of ids) {
        const path = context.gameIconPath(id);
        assert.match(path, /^\/games\/[\w/-]+\.svg(?:#[\w-]+)?$/);
        assert.ok(!paths.has(path), id);
        paths.add(path);
        const [file, symbol] = path.slice(7).split("#");
        if (symbol) assert.ok(sprite.includes('<symbol id="' + symbol + '"'), id);
        else assert.match(read(file), /<svg\b/, id);
    }
});
