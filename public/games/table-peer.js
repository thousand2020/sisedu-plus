// Small adapter for the PeerJS events used by Connect Four and DelCard.
(() => {
    class Events extends EventTarget {
        on(type, handler) {
            const listener = (event) => handler(event.detail);
            this.listeners ??= new Map();
            this.listeners.set(handler, listener);
            this.addEventListener(type, listener);
        }

        off(type, handler) {
            this.removeEventListener(type, this.listeners.get(handler));
            this.listeners.delete(handler);
        }

        once(type, handler) {
            this.addEventListener(type, (event) => handler(event.detail), { once: true });
        }

        emit(type, detail) {
            this.dispatchEvent(new CustomEvent(type, { detail }));
        }
    }

    class Channel extends Events {
        constructor(peer, socket, incoming) {
            super();
            this.peer = peer;
            this.socket = socket;
            this.incoming = incoming;
            this.open = false;
        }

        send(message) {
            if (this.open && this.socket.readyState === WebSocket.OPEN) {
                if (this.autoPong && message?.type === "PING") {
                    this.pingTime = message.t;
                    this.socket.send("ping");
                    return;
                }
                this.socket.send(JSON.stringify(["data", this.incoming ? this.peer : null, message]));
            }
        }

        close() {
            if (!this.incoming) this.socket.close();
            else if (this.socket.readyState === WebSocket.OPEN) {
                this.socket.send(JSON.stringify(["leave", this.peer]));
            }
            this.finish();
        }

        finish() {
            if (!this.open) return;
            this.open = false;
            this.emit("close");
        }
    }

    function roomPath(id) {
        if (id.startsWith("sisedu-connect-four-")) return "/games/connect-four/relay/" + id.slice("sisedu-connect-four-".length);
        const party = /^party-(sketch|rare)-([A-HJ-NP-Z2-9]{6})$/.exec(id);
        if (party) return `/games/party/${party[1]}/relay/${party[2]}`;
        if (id.startsWith("delcard-")) return "/games/delcard/relay/" + id.slice("delcard-".length);
    }

    window.TablePeer = class extends Events {
        constructor(id) {
            super();
            this.id = typeof id === "string" ? id : Array.from(crypto.getRandomValues(new Uint8Array(16)),
                (byte) => byte.toString(16).padStart(2, "0")).join("");
            this.host = Boolean(roomPath(this.id));
            this.reconnect();
        }

        reconnect() {
            if (this.destroyed) return;
            this.disconnected = false;
            if (this.host) this.start(this.id);
            else queueMicrotask(() => {
                if (!this.destroyed) this.emit("open", this.id);
            });
        }

        connect(target) {
            return this.start(target);
        }

        start(target) {
            const url = new URL(roomPath(target), location.origin);
            url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
            this.socket?.close();
            const socket = this.socket = new WebSocket(url);
            const guests = new Map();
            const outgoing = this.host ? null : new Channel(target, socket, false);
            let ready = false;
            // Render ignores the optional capability and keeps forwarding heartbeats.
            const hello = this.host ? ["host"] : ["join", this.id];
            if (outgoing && target.startsWith("delcard-")) hello.push("auto-pong");
            socket.onopen = () => socket.send(JSON.stringify(hello));
            socket.onmessage = ({ data }) => {
                if (this.destroyed || this.socket !== socket) return;
                if (outgoing?.autoPong && data === "pong") {
                    outgoing.emit("data", { type: "PONG", t: outgoing.pingTime });
                    return;
                }
                const [action, id, message] = JSON.parse(data);
                if (action === "error") {
                    this.socket = null;
                    this.emit("error", { type: id });
                } else if (action === "open") {
                    ready = true;
                    if (outgoing) {
                        outgoing.autoPong = id === "auto-pong";
                        outgoing.open = true;
                        outgoing.emit("open");
                    } else this.emit("open", this.id);
                } else if (action === "join") {
                    const channel = new Channel(id, socket, true);
                    guests.set(id, channel);
                    this.emit("connection", channel);
                    channel.open = true;
                    channel.emit("open");
                } else if (action === "leave") {
                    guests.get(id)?.finish();
                    guests.delete(id);
                } else if (action === "data") {
                    const channel = outgoing || guests.get(id);
                    if (channel?.open) channel.emit("data", message);
                }
            };
            socket.onclose = () => {
                if (this.destroyed || this.socket !== socket) return;
                for (const channel of guests.values()) channel.finish();
                if (!ready) this.emit("error", { type: "network" });
                else if (outgoing) outgoing.finish();
                else {
                    this.disconnected = true;
                    this.emit("disconnected");
                }
            };
            return outgoing;
        }

        destroy() {
            this.destroyed = true;
            this.socket?.close();
        }
    };
})();
