// A room consists only of live sockets. Keep all state in small attachments so
// Workers can hibernate between messages without storing a transcript.
const path = "/games/chat/socket";

function channel(protocol) {
    return /^chat\.([A-F])$/.exec(protocol)?.[1];
}

function send(socket, data) {
    if (socket.readyState !== 1) return;
    if (socket.bufferedAmount > 65536) return socket.close(1008, "Slow connection");
    socket.send(JSON.stringify(data));
}

function announce(peers) {
    const users = peers.map((peer) => peer.deserializeAttachment().id);
    for (const peer of peers) send(peer, { type: "members", users });
}

function join(socket, others, room) {
    if (others.length >= 24) return socket.close(1008, "Room full. Try another chatroom.");
    const taken = new Set(others.map((peer) => peer.deserializeAttachment().id));
    let id;
    do {
        id = "Guest " + (1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000);
    } while (taken.has(id));
    socket.serializeAttachment({ id, last: 0 });
    send(socket, { type: "joined", room, id });
    announce([...others, socket]);
}

function message(socket, peers, raw) {
    const state = socket.deserializeAttachment();
    if (!state || typeof raw !== "string" || raw.length > 2048) return socket.close(1008, "Invalid message.");
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return socket.close(1008, "Invalid message.");
    }
    const text = typeof data?.text === "string" ? data.text.trim() : "";
    if (!text || text.length > 300 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(text)) {
        return send(socket, { type: "error", text: "Use 1–300 characters on one line." });
    }
    const now = Date.now();
    if (now - state.last < 1000) return send(socket, { type: "error", text: "Wait a second between messages." });
    socket.serializeAttachment({ ...state, last: now });
    for (const peer of peers) send(peer, { type: "message", id: state.id, text });
}

function leave(socket, others) {
    if (socket.deserializeAttachment()) announce(others);
}

module.exports = { path, channel, join, message, leave };
