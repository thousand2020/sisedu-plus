const { send, reject, tableJoinError, tablePacket } = require("./room-rules.cjs");

// One host owns the game state. Guests can only exchange messages with that host.
const route = /^\/games\/(?:(?:party\/(?:sketch|rare)|connect-four)\/relay\/[A-HJ-NP-Z2-9]{6}|delcard\/relay\/[A-HJ-NP-Z2-9]{4}(?:-m\d{1,3})?)$/;

function createTableRelay() {
    const rooms = new Map();

    return function connect(socket, path) {
        let room;
        let id;
        const timeout = setTimeout(() => socket.close(1008, "Join timeout"), 10000);

        function join([action, key]) {
            clearTimeout(timeout);
            const target = rooms.get(path);
            const game = path.split("/")[2];
            const error = tableJoinError(game, action, key, target?.host, target?.guests);
            if (error) return reject(socket, error);

            if (action === "host") {
                room = { host: socket, guests: new Map() };
                rooms.set(path, room);
            } else {
                room = target;
                id = key;
                room.guests.set(id, socket);
                send(room.host, ["join", id]);
            }
            send(socket, ["open"]);
        }

        socket.addEventListener("message", ({ data }) => {
            if (typeof data !== "string" || data.length > 262144) return socket.close(1009);
            let packet;
            try {
                packet = JSON.parse(data);
            } catch {
                return socket.close(1007);
            }
            if (!Array.isArray(packet)) return socket.close(1008);
            if (!room) return join(packet);
            tablePacket(room.host, room.guests, id, packet);
        });

        function leave() {
            clearTimeout(timeout);
            if (!room) return;
            if (id) {
                room.guests.delete(id);
                send(room.host, ["leave", id]);
            } else {
                rooms.delete(path);
                for (const guest of room.guests.values()) guest.close(1000);
            }
            room = null;
        }
        socket.addEventListener("close", leave);
        socket.addEventListener("error", leave);
    };
}

module.exports = { route, createTableRelay };
