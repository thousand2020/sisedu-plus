const { validInvite, attachment, maxPayload } = require("../public/games/chat/protocol.js");
const path = "/games/chat/socket";

function channel(protocol) {
    return /^chat\.([A-F])$/.exec(protocol)?.[1];
}

function send(socket, data) {
    if (socket.readyState !== 1) return;
    if (socket.bufferedAmount > 3 * maxPayload) return socket.close(1008, "Slow connection");
    socket.send(typeof data === "string" ? data : JSON.stringify(data));
}

function announce(peers) {
    const users = peers.map((peer) => peer.deserializeAttachment().id);
    for (const peer of peers) send(peer, { type: "members", users });
}

function join(socket, others, room, history) {
    if (others.length >= 24) return socket.close(1008, "Room full. Try another chatroom.");
    const taken = new Set(others.map((peer) => peer.deserializeAttachment().id));
    const previous = history.list();
    for (const entry of previous) taken.add(entry.id);
    let id;
    do {
        id = "Guest " + (1000 + crypto.getRandomValues(new Uint16Array(1))[0] % 9000);
    } while (taken.has(id));
    socket.serializeAttachment({ id, last: 0 });
    send(socket, { type: "joined", room, id, portraits: true, savedPortraits: true });
    if (previous.length) send(socket, { type: "history", entries: previous });
    for (const peer of others) {
        const { id, portrait } = peer.deserializeAttachment();
        if (portrait) send(socket, { type: "portrait", id, portrait });
    }
    announce([...others, socket]);
}

function loadFile(socket, state, history, seq, now) {
    const error = text => send(socket, { type: "error", text });
    if (!Number.isSafeInteger(seq) || seq < 1) return error("Invalid attachment.");
    if (now - (state.lastRead || 0) < 1000) return error("Wait a second between downloads.");
    socket.serializeAttachment({ ...state, lastRead: now });
    const file = history.file(seq);
    if (!file) return error("This file is no longer in the room history.");
    return send(socket, { ...file, type: "stored-file", seq });
}

// Build outgoing posts from allowed fields only. Sender identity comes from the socket.
function preparePost(data, peers, state, now) {
    const invalid = text => ({ type: "error", text });
    if (data?.type === "invite") {
        if (!validInvite(data.game, data.code)) return invalid("Check the game and room code.");
        return { type: "invite", game: data.game, code: data.code };
    }
    if (data?.type === "file") {
        if (now - (state.lastFile || 0) < 10000) return invalid("Wait 10 seconds between attachments.");
        if (peers.some(peer => now - (peer.deserializeAttachment().lastFile || 0) < 2000)) {
            return invalid("Room busy. Try sharing again in two seconds.");
        }
        const file = attachment(data);
        if (!file) return invalid("Invalid attachment.");
        return { type: "file", ...file };
    }
    const text = typeof data?.text === "string" ? data.text.trim() : "";
    if (data?.type !== undefined || !text || text.length > 300 || /[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(text)) {
        return invalid("Use 1–300 characters on one line.");
    }
    return { type: "message", text };
}

function message(socket, peers, raw, history) {
    const state = socket.deserializeAttachment();
    if (!state || typeof raw !== "string" || raw.length > maxPayload ||
        new TextEncoder().encode(raw).length > maxPayload) {
        return socket.close(1008, "Invalid message.");
    }
    let data;
    try {
        data = JSON.parse(raw);
    } catch {
        return socket.close(1008, "Invalid message.");
    }

    const now = Date.now();
    // Older clients only opted in to live sharing. Require explicit consent for history.
    if (data?.type === "portrait") {
        const portrait = data.portrait;
        if (portrait !== null && (typeof portrait !== "string" || !/^[a-zA-Z0-9+/]{1600}$/.test(portrait))) {
            return send(socket, { type: "error", text: "Invalid profile picture." });
        }
        const savePortrait = Boolean(portrait && data.savePortrait === true);
        if (portrait === (state.portrait ?? null) && savePortrait === Boolean(state.savePortrait)) return;
        if (portrait && now - (state.lastPortrait || 0) < 2000) {
            return send(socket, { type: "portrait", id: state.id, portrait: state.portrait ?? null, retry: true });
        }
        if (portrait) state.lastPortrait = now;
        socket.serializeAttachment({ ...state, portrait, savePortrait });
        const update = JSON.stringify({ type: "portrait", id: state.id, portrait });
        for (const peer of peers) send(peer, update);
        return;
    }
    if (data?.type === "load-file") return loadFile(socket, state, history, data.seq, now);
    if (now - state.last < 1000) {
        return send(socket, { type: "error", text: "Wait a second between messages." });
    }
    const event = preparePost(data, peers, state, now);
    if (event.type === "error") return send(socket, event);
    if (event.type === "file") state.lastFile = now;
    socket.serializeAttachment({ ...state, last: now });
    event.id = state.id;
    event.sentAt = now;
    if (data.disappearing === true) event.disappearing = true;
    else {
        if (state.savePortrait && state.portrait) event.portrait = state.portrait;
        history.append(event);
    }
    const payload = JSON.stringify(event);
    for (const peer of peers) send(peer, payload);
}

function leave(socket, others) {
    if (socket.deserializeAttachment()) announce(others);
}

module.exports = { maxPayload, path, channel, join, message, leave };
