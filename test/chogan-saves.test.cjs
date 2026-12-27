const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { join } = require("node:path");

const script = readFileSync(join(__dirname, "../public/games/chogan-saves.js"), "utf8");
const prefix = "sisedu-plus:chogan:";

function launch() {
    const source = {};
    const store = new Map([
        ["unrelated", "private"],
        [prefix + "chogan.app.settings", "{}"],
        [prefix + "chogan.dots.session", "1"],
        [prefix + "chogan.tanks.session", "2"],
    ]);
    const localStorage = {
        get length() { return store.size; },
        key: i => [...store.keys()][i],
        getItem: key => store.get(key),
        setItem: (key, value) => store.set(key, value),
        removeItem: key => store.delete(key),
    };
    let receive;
    const context = { localStorage, crypto, setTimeout, clearTimeout, window: {
        addEventListener(type, listener) { receive = listener; },
    } };
    runInNewContext(script, context);
    const warnings = [];
    const saves = context.createChoganSaves({ contentWindow: source }, () => warnings.push(true));
    const token = saves.start("dots");
    const messages = [];
    const port = { postMessage: value => messages.push(structuredClone(value)), close() {} };
    const connect = overrides => receive({ source, origin: "null", data: { type: "chogan-storage", token }, ports: [port], ...overrides });
    const write = (key, value) => port.onmessage({ data: { key, value } });
    return { connect, messages, write, store, saves, port, warnings, localStorage };
}

test("Chogan only seeds the current frame with its own saves and shared settings", () => {
    const { connect, messages, write, store } = launch();
    connect({ source: {} });
    connect({ origin: "https://other.example" });
    connect({ data: { type: "chogan-storage", token: "expired" } });
    assert.equal(messages.length, 0);
    connect();
    connect();
    assert.deepEqual(messages, [[["chogan.app.settings", "{}"], ["chogan.dots.session", "1"]]]);
    write("unrelated", null);
    write("chogan.tanks.session", "3");
    assert.equal(store.get("unrelated"), "private");
    assert.equal(store.get(prefix + "chogan.tanks.session"), "2");
    assert.equal(store.size, 4);
});

test("Chogan saves, deletes, and flushes final progress before switching games", async () => {
    const { connect, messages, write, store, saves, port } = launch();
    connect();
    write("chogan.app.achievements", '{"first":true}');
    assert.equal(store.get(prefix + "chogan.app.achievements"), '{"first":true}');
    write("chogan.dots.session", null);
    assert.ok(!store.has(prefix + "chogan.dots.session"));
    const closed = saves.close();
    assert.equal(messages.at(-1), "save-and-close");
    write("chogan.dots.session", "4");
    port.onmessage({ data: "saved" });
    await closed;
    saves.start("tanks");
    write("chogan.dots.session", "5");
    assert.equal(store.get(prefix + "chogan.dots.session"), "4");
});

test("full browser storage warns without replacing the last good save", () => {
    const { connect, write, store, warnings, localStorage } = launch();
    connect();
    localStorage.setItem = () => { throw new Error("quota"); };
    write("chogan.dots.session", "3");
    assert.equal(warnings.length, 1);
    assert.equal(store.get(prefix + "chogan.dots.session"), "1");
});
