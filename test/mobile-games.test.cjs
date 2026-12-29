const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");

function script(name) {
    return readFileSync(require.resolve("../public/games/" + name), "utf8");
}

test("YouTube accepts only video IDs and supported video links", () => {
    const parse = runInNewContext(script("youtube.js") + "\nyoutubeVideoId", { URL });
    const id = "M7lc1UVf-VE";
    for (const value of [id, "https://youtu.be/" + id, "youtube.com/shorts/" + id + "?si=123",
        "https://www.youtube.com/watch?list=test&v=" + id, "m.youtube.com/live/" + id]) {
        assert.equal(parse(value), id);
    }
    for (const value of ["https://youtube.com.example/watch?v=" + id, "youtube.com/watch?v=bad", "javascript:alert(1)"]) {
        assert.equal(parse(value), null);
    }
});

function golf() {
    const canvas = new EventTarget();
    canvas.style = {};
    canvas.setPointerCapture = () => {};
    const frames = [];
    const events = [];
    class MouseEvent extends Event {
        constructor(type, { clientX, clientY }) {
            super(type);
            events.push([type, clientX, clientY]);
        }
    }
    runInNewContext(script("open-golf/touch.js"), {
        document: { getElementById: () => canvas }, window: {}, MouseEvent,
        requestAnimationFrame: fn => frames.push(fn),
    });
    function send(type, clientX, clientY, pointerId = 1) {
        canvas.dispatchEvent(Object.assign(new Event(type), {
            clientX, clientY, pointerId, isPrimary: pointerId === 1, pointerType: "touch",
        }));
    }
    return { send, events, tick: () => frames.shift()() };
}

test("golf uses the last lift coordinates even when capture loss reports zero", () => {
    const { send, events, tick } = golf();
    send("pointerdown", 320, 300);
    send("pointermove", 310, 360);
    send("pointerup", 280, 450);
    send("lostpointercapture", 0, 0);
    tick();
    assert.deepEqual(events.at(-1), ["mousemove", 280, 450]);
    tick();
    assert.deepEqual(events.at(-1), ["mouseup", 280, 450]);
    assert.equal(events.filter(([type]) => type === "mouseup").length, 1);
});

test("golf ignores secondary fingers and cancels an interrupted drag at its start", () => {
    const { send, events, tick } = golf();
    send("pointerdown", 120, 130);
    send("pointermove", 220, 230, 2);
    send("pointerup", 220, 230, 2);
    assert.deepEqual(events.at(-1), ["mousedown", 120, 130]);
    send("pointercancel", 0, 0);
    tick();
    tick();
    assert.deepEqual(events.at(-1), ["mouseup", 120, 130]);
});

test("embedded players fit the visible stage without distorting pointer coordinates", () => {
    const layout = runInNewContext(script("fit-player.js") + "\nplayerLayout");
    for (const game of ["easyfun-roblox", "quenq-minecraft", "eaglercraft", "fortnite", "skribbl", "jinxed", "moomoo", "webdashers", "drift-n-nitro", "neal", "DailyPipes"]) {
        for (const [width, height] of [[376, 238], [626, 229], [320, 680], [1024, 768], [1920, 1080]]) {
            const view = layout(game, width, height);
            assert.ok(view.scale > 0 && view.scale <= 1);
            assert.ok(view.width * view.scale <= width + 0.01);
            assert.ok(view.height * view.scale <= height + 0.01);
            assert.ok(view.width * view.scale >= width - 1 || view.height * view.scale >= height - 1);
            if (game === "webdashers") assert.equal(view.width * 9, view.height * 16);
            if (game === "skribbl") assert.ok(view.width >= 960 && view.height >= 720);
            if (game === "jinxed") assert.ok(view.height >= 700);
        }
    }
});
