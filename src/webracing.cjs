// WebRacing room protocol by Mark Clausing. See public/games/webracing/LICENSE.
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function createRelay() {
    const rooms = new Map();

    function newCode() {
        let code;
        do {
            code = Array.from(crypto.getRandomValues(new Uint8Array(4)), byte => alphabet[byte % 32]).join("");
        } while (rooms.has(code));
        return code;
    }

    return function connect(socket) {
        let room;

        function send(message) {
            if (socket.readyState === 1) socket.send(JSON.stringify(message));
        }

        function broadcast(message) {
            for (const peer of room.seats) {
                if (peer && peer !== send) peer(message);
            }
        }

        function leave() {
            if (!room) return;
            const seat = room.seats.indexOf(send);
            room.seats[seat] = null;
            broadcast({ t: "peerleft", seat, seats: room.seats.map(Boolean) });
            if (!room.seats.some(Boolean)) rooms.delete(room.code);
            room = null;
        }

        function receive({ data }) {
            if (typeof data !== "string" || data.length > 16384) return;
            let message;
            try {
                message = JSON.parse(data);
            } catch {
                return;
            }
            if (!message || typeof message.t !== "string") return;
            if (!room) {
                const host = message.t === "create";
                if (!host && message.t !== "join") return;
                const code = host ? newCode() : message.code;
                if (host) rooms.set(code, { code, seats: Array(4).fill(null) });
                const lobby = rooms.get(code);
                if (!lobby || lobby.started || (!host && !lobby.seats[0])) {
                    return send({ t: "error", msg: "Room unavailable" });
                }
                const seat = lobby.seats.indexOf(null);
                if (seat < 0) return send({ t: "error", msg: "Room is full" });
                room = lobby;
                room.seats[seat] = send;
                const seats = room.seats.map(Boolean);
                send({ t: "room", code, role: host ? "host" : "guest", seat, seats });
                broadcast({ t: "peer", seat, seats });
            } else if (message.t === "start" && room.seats[0] === send && !room.started) {
                // A guest may have left an empty seat before the host started.
                // The simulation needs consecutive car numbers on every client.
                room.seats = room.seats.filter(Boolean);
                room.started = true;
                room.seats.forEach((peer, car) => {
                    if (car) peer({ ...message, seat: 0, car, cars: room.seats.length });
                });
            } else if (room.started && ["input", "hash", "ping", "pong"].includes(message.t)) {
                broadcast({ ...message, seat: room.seats.indexOf(send) });
            }
        }

        socket.addEventListener("message", receive);
        socket.addEventListener("close", leave);
        socket.addEventListener("error", leave);
    };
}

module.exports = createRelay;
