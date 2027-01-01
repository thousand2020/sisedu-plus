const test = require("node:test");
const assert = require("node:assert/strict");
const { createTableRelay } = require("../src/table-relay.cjs");
const createRaceRelay = require("../src/webracing.cjs");

// Exercise Render's actual socket event handlers without binding a network port.
function connect(relay, path, first) {
    const socket = new EventTarget();
    socket.readyState = 1;
    socket.messages = [];
    socket.send = raw => socket.messages.push(JSON.parse(raw));
    socket.receive = data => socket.dispatchEvent(new MessageEvent("message", { data: JSON.stringify(data) }));
    socket.close = () => {
        if (socket.readyState !== 1) return;
        socket.readyState = 3;
        socket.dispatchEvent(new Event("close"));
    };
    relay(socket, path);
    socket.receive(first);
    return socket;
}

test("Render tables enforce guest identity, capacity and cleanup across room reuse", () => {
    const relay = createTableRelay();
    const path = "/games/connect-four/relay/ABC234";
    const enter = packet => connect(relay, path, packet);
    const id = "a".repeat(16);
    const host = enter(["host"]);
    assert.deepEqual(enter(["join", "bad"]).messages, [["error", "invalid-id"]]);
    const guest = enter(["join", id]);
    assert.deepEqual(enter(["join", id]).messages, [["error", "unavailable-id"]]);
    assert.deepEqual(enter(["join", "b".repeat(16)]).messages, [["error", "room-full"]]);
    guest.receive(["data", "other", 3]);
    assert.deepEqual(host.messages.at(-1), ["data", id, 3]);
    host.receive(["data", id, 2]);
    assert.deepEqual(guest.messages.at(-1), ["data", null, 2]);
    host.close();
    assert.equal(guest.readyState, 3);
    assert.deepEqual(enter(["host"]).messages, [["open"]]);
});

test("Render races compact lobby gaps and keep assigned cars after the host leaves", () => {
    const relay = createRaceRelay();
    const host = connect(relay, null, { t: "create" });
    const { code } = host.messages[0];
    const join = () => connect(relay, null, { t: "join", code });
    const first = join();
    const second = join();
    const third = join();
    assert.equal(join().messages[0].msg, "Room is full");
    first.close();
    second.receive({ t: "start" });
    assert.equal(host.messages.at(-1).t, "peerleft");
    host.receive({ t: "start", cars: 99 });
    assert.deepEqual(second.messages.at(-1), { t: "start", seat: 0, car: 1, cars: 3 });
    assert.equal(join().messages[0].msg, "Room unavailable");
    host.close();
    assert.deepEqual(third.messages.at(-1), { t: "peerleft", seat: 0, seats: [false, true, true] });
    third.receive({ t: "input", seat: 0 });
    assert.deepEqual(second.messages.at(-1), { t: "input", seat: 2 });
});
