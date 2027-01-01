// Wire rules shared by Render's in-memory relays and the Worker socket handlers.
// No connection registry lives here: a Worker can wake with only socket attachments.
function send(socket, message) {
    if (socket?.readyState !== 1) return;
    if (socket.bufferedAmount > 1048576) return socket.close(1008, "Slow connection");
    socket.send(JSON.stringify(message));
}

function reject(socket, type) {
    send(socket, ["error", type]);
    socket.close(1008, type);
}

function tableJoinError(game, action, key, host, guests) {
    if (action === "host") return host ? "unavailable-id" : null;
    if (action !== "join" || typeof key !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(key)) return "invalid-id";
    if (!host) return "peer-unavailable";
    if (guests.has(key)) return "unavailable-id";
    const limit = game === "connect-four" ? 1 : 32;
    return guests.size >= limit ? "room-full" : null;
}

function tablePacket(host, guests, guestId, [action, key, payload]) {
    // A guest cannot choose a different sender or address another guest.
    if (guestId) {
        if (action === "data") send(host, ["data", guestId, payload]);
        return;
    }
    const target = guests.get(key);
    if (action === "data") send(target, ["data", null, payload]);
    if (action === "leave") target?.close(1000);
}

// WebRacing room protocol by Mark Clausing. See public/games/webracing/LICENSE.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const raceCapacity = 4;

function newRaceCode(taken) {
    let code;
    do {
        code = Array.from(crypto.getRandomValues(new Uint8Array(4)), byte => alphabet[byte % alphabet.length]).join("");
    } while (taken(code));
    return code;
}

function raceAdmission(message, code, seats, started) {
    const host = message.t === "create";
    const unavailable = host ? seats.some(Boolean) : !seats[0] || started || message.code !== code;
    if (unavailable) return { t: "error", msg: "Room unavailable" };
    const seat = seats.indexOf(false);
    if (seat < 0) return { t: "error", msg: "Room is full" };
    seats[seat] = true;
    return { t: "room", code, role: host ? "host" : "guest", seat, seats };
}

function raceUpdate(message, seat) {
    if (["input", "hash", "ping", "pong"].includes(message.t)) return { ...message, seat };
}

module.exports = { send, reject, tableJoinError, tablePacket, raceCapacity, newRaceCode, raceAdmission, raceUpdate };
