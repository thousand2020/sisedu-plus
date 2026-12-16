const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

const clock = readFileSync(require.resolve("../public/games/editor-clock.js"), "utf8");

function player(search) {
    const callbacks = new Map();
    let now = 0;
    let id = 0;
    let receive;
    const schedule = (callback, delay) => {
        callbacks.set(++id, { callback, at: now + delay });
        return id;
    };
    const context = {
        URLSearchParams,
        parent: {},
        location: { search, origin: "https://example.test" },
        performance: { now: () => now },
        Date: { now: () => 1000 + now },
        setTimeout: schedule,
        clearTimeout: key => callbacks.delete(key),
        requestAnimationFrame: callback => schedule(() => callback(now), 16),
        cancelAnimationFrame: key => callbacks.delete(key),
        addEventListener(type, handler) {
            if (type === "message") receive = handler;
        },
    };
    context.window = context;
    runInNewContext(clock, context);
    return {
        context,
        pause(paused, source = context.parent) {
            receive({ source, origin: context.location.origin, data: { type: "sisedu-editor-pause", paused } });
        },
        tick(ms) {
            now += ms;
            for (const [key, { at, callback }] of [...callbacks]) {
                if (at <= now && callbacks.delete(key)) callback();
            }
        },
    };
}

test("editor pause preserves deadlines, cancellation and game time across repeated closes", () => {
    const { context, pause, tick } = player("?catalog=1&editor=1");
    const calls = [];
    context.setTimeout(value => calls.push(value), 30, "timeout");
    const interval = context.setInterval(() => calls.push("step"), 20);
    context.requestAnimationFrame(time => calls.push(time));
    pause(true, {});
    tick(5);
    pause(true);
    tick(1000);
    pause(true);
    assert.equal(context.performance.now(), 5);
    assert.equal(context.Date.now(), 1005);
    assert.deepEqual(calls, []);
    pause(false);
    tick(16);
    assert.deepEqual(calls, ["step", 21]);
    pause(true);
    context.clearInterval(interval);
    tick(500);
    pause(false);
    tick(8);
    assert.equal(calls.length, 2);
    tick(1);
    tick(100);
    assert.deepEqual(calls, ["step", 21, "timeout"]);
});

test("standalone players and live broadcasts keep native timers", () => {
    for (const search of ["?catalog=1", "?game=lichess-tv&editor=1"]) {
        const { context } = player(search);
        assert.equal(context.setInterval, undefined);
    }
});
