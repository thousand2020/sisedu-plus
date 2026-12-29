const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const read = name => readFileSync(require.resolve("../public/games/" + name), "utf8");
const context = { window: {} };
runInNewContext(read("chogan/catalog.js"), context);
runInNewContext(read("game-menu.js"), context);
const easyFun = runInNewContext("easyFunGames", context);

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
    for (const id of Object.keys(easyFun)) {
        check(id);
        assert.equal(context.gameDetails(id).category, "experimental", id);
    }
    assert.equal(ids.size, 244);
});

test("the menu distinguishes shared-device games, online rooms, solo games and extras", () => {
    for (const [id, expected] of Object.entries({
        "connect-four": "both", webracing: "both", webdashers: "solo", sketch: "multi", "bot-hard": "solo",
        checkers: "multi", "puzzles/solo": "solo", chat: "none", youtube: "none",
        eaglercraft: "both", fortnite: "multi",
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
    ids.push(...Object.keys(easyFun));
    ids.push(...Object.keys(context.quenqGames("localhost")));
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

test("Quenq only lists games on the explicitly supported local host", () => {
    for (const host of ["127.0.0.1", "sisedu-plus.thousandguy.fyi", "localhost.example", "example.onrender.com"]) {
        assert.equal(Object.keys(context.quenqGames(host)).length, 0);
    }
    const games = context.quenqGames("localhost");
    const players = new Set();
    for (const [id, game] of Object.entries(games)) {
        const url = new URL(game.url);
        assert.equal(url.protocol, "https:");
        assert.ok(["vc.quenq.com", "san.quenq.com", "iii.quenq.com", "static.quenq.com"].includes(url.hostname));
        players.add(url.hostname === "static.quenq.com" ? url.pathname.split("/")[2] : url.hostname);
        const details = context.gameDetails(id, null, game);
        assert.equal(details.category, "experimental", id);
        assert.ok(["Puzzles", "Sports & racing", "Arcade"].includes(details.genre));
        assert.equal(details.mode, ["quenq-driving", "quenq-minecraft"].includes(id) ? "both" : "solo");
    }
    assert.deepEqual(players, new Set(["minecraft", "vc.quenq.com", "san.quenq.com", "iii.quenq.com", "zuma-deluxe",
        "project-igi", "dr-driving", "hill-climb-racing", "diamond-rush", "angry-birds-chrome", "3d-pinball-space-cadet"]));
});
