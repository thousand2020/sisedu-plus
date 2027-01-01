// WebRacing room protocol by Mark Clausing. See public/games/webracing/LICENSE.
const { raceCapacity, newRaceCode, raceAdmission, raceUpdate } = require("./room-rules.cjs");

function createRelay() {
    const rooms = new Map();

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

        function join(message) {
            const host = message.t === "create";
            if (!host && message.t !== "join") return;
            const code = host ? newRaceCode(id => rooms.has(id)) : message.code;
            const lobby = rooms.get(code) || { code, seats: Array(raceCapacity).fill(null) };
            const admission = raceAdmission(message, code, lobby.seats.map(Boolean), lobby.started);
            if (admission.t === "error") return send(admission);

            if (host) rooms.set(code, lobby);
            room = lobby;
            room.seats[admission.seat] = send;
            send(admission);
            broadcast({ t: "peer", seat: admission.seat, seats: admission.seats });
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
            if (!room) return join(message);
            if (message.t === "start" && room.seats[0] === send && !room.started) {
                // A guest may have left an empty seat before the host started.
                // The simulation needs consecutive car numbers on every client.
                room.seats = room.seats.filter(Boolean);
                room.started = true;
                room.seats.forEach((peer, car) => {
                    if (car) peer({ ...message, seat: 0, car, cars: room.seats.length });
                });
                return;
            }
            if (!room.started) return;
            const update = raceUpdate(message, room.seats.indexOf(send));
            if (update) broadcast(update);
        }

        socket.addEventListener("message", receive);
        socket.addEventListener("close", leave);
        socket.addEventListener("error", leave);
    };
}

module.exports = createRelay;
