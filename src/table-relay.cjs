// One host owns the game state. Guests can only exchange messages with that host.
const route = /^\/games\/(?:(?:party\/(?:sketch|rare)|connect-four)\/relay\/[A-HJ-NP-Z2-9]{6}|delcard\/relay\/[A-HJ-NP-Z2-9]{4}(?:-m\d{1,3})?)$/;

function createTableRelay() {
    const rooms = new Map();

    return function connect(socket, path) {
        let room;
        let id;
        const timeout = setTimeout(() => socket.close(1008, "Join timeout"), 10000);

        function send(target, packet) {
            if (target?.readyState !== 1) return;
            if (target.bufferedAmount > 1048576) return target.close(1008, "Slow connection");
            target.send(JSON.stringify(packet));
        }

        function reject(type) {
            send(socket, ["error", type]);
            socket.close(1008, type);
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
            const [action, key, payload] = packet;
            if (!room) {
                clearTimeout(timeout);
                if (action === "host") {
                    if (rooms.has(path)) return reject("unavailable-id");
                    room = { host: socket, guests: new Map() };
                    rooms.set(path, room);
                } else {
                    if (action !== "join" || typeof key !== "string" || !/^[a-zA-Z0-9-]{16,64}$/.test(key)) {
                        return reject("invalid-id");
                    }
                    const target = rooms.get(path);
                    if (!target) return reject("peer-unavailable");
                    if (target.guests.has(key)) return reject("unavailable-id");
                    const limit = path.startsWith("/games/connect-four/") ? 1 : 32;
                    if (target.guests.size >= limit) return reject("room-full");
                    room = target;
                    id = key;
                    room.guests.set(id, socket);
                    send(room.host, ["join", id]);
                }
                return send(socket, ["open"]);
            }

            if (id) {
                if (action === "data") send(room.host, ["data", id, payload]);
            } else {
                const guest = room.guests.get(key);
                if (action === "data") send(guest, ["data", null, payload]);
                if (action === "leave") guest?.close(1000);
            }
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
