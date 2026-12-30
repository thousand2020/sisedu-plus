(function (global) {
    "use strict";

    if (window.parent !== window) {
        document.querySelector(".back").addEventListener("click", (event) => {
            event.preventDefault();
            window.parent.postMessage({ type: "sisedu-close-game" }, location.origin);
        });
    }

    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const prefix = "sisedu-connect-four-";
    const codePattern = /^[A-HJ-NP-Z2-9]{6}$/;

    function roomCode() {
        return Array.from(crypto.getRandomValues(new Uint8Array(6)),
            (byte) => alphabet[byte % alphabet.length]).join("");
    }

    function element(tag, className, text) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (text) node.textContent = text;
        return node;
    }

    function button(text, primary = false) {
        const control = element("button", primary ? "btn primary tool-btn" : "btn ghost tool-btn", text);
        control.type = "button";
        return control;
    }

    function attach(options) {
        const panel = element("div", "net");
        panel.hidden = true;
        panel.setAttribute("aria-live", "polite");
        options.container.append(panel);

        let peer = null;
        let connection = null;
        let timer;
        let role = null;

        function show(...nodes) {
            panel.replaceChildren(...nodes);
            panel.hidden = false;
        }

        function cleanup() {
            clearTimeout(timer);
            const previous = peer;
            peer = null;
            connection = null;
            role = null;
            previous?.destroy();
        }

        function leave() {
            cleanup();
            panel.hidden = true;
            panel.replaceChildren();
        }

        function leaveButton(label) {
            const control = button(label);
            control.addEventListener("click", () => {
                leave();
                options.onLeave();
            });
            return control;
        }

        function menu(message) {
            cleanup();
            const create = button("Create room", true);
            const label = element("label", "net-label", "Friend's room code");
            const code = element("input");
            code.id = "connect-four-room";
            code.placeholder = "ABC234";
            code.maxLength = 6;
            code.autocomplete = "off";
            code.spellcheck = false;
            code.setAttribute("autocapitalize", "characters");
            code.required = true;
            label.htmlFor = code.id;

            const join = button("Join room");
            const row = element("div", "net-row");
            row.append(code, join);
            const joinFields = element("div", "net-code");
            joinFields.append(label, row);
            function joinRoom() {
                const value = code.value.trim().toUpperCase();
                if (!codePattern.test(value)) {
                    code.setCustomValidity("Enter the six-character room code.");
                    code.reportValidity();
                    return;
                }
                connect("guest", value);
            }

            join.addEventListener("click", joinRoom);
            code.addEventListener("keydown", (event) => {
                if (event.key === "Enter") joinRoom();
            });
            code.addEventListener("input", () => code.setCustomValidity(""));
            create.addEventListener("click", () => connect("host", roomCode()));
            show(element("p", "net-say", message || "Create a room or join a friend."),
                create, joinFields, leaveButton("Cancel"));
        }

        function connect(nextRole, code) {
            cleanup();
            role = nextRole;
            const isHost = role === "host";
            const current = isHost ? new global.TablePeer(prefix + code) : new global.TablePeer();
            peer = current;
            show(element("p", "net-say", isHost ? "Creating room…" : "Joining room…"), leaveButton("Cancel"));
            timer = setTimeout(() => {
                if (peer === current) menu("Connection timed out. Try again.");
            }, 15000);

            function wire(channel) {
                if (peer !== current || connection) {
                    channel.close();
                    return;
                }
                connection = channel;
                channel.on("open", () => {
                    if (peer !== current) return;
                    clearTimeout(timer);
                    show(element("p", "net-say", isHost ? "Connected. You move first." : "Connected. Your friend moves first."),
                        leaveButton("Leave"));
                    options.onOpen();
                });
                channel.on("data", (message) => {
                    if (peer === current && message && typeof message === "object") options.onMessage(message);
                });
                channel.on("close", () => {
                    if (peer !== current) return;
                    cleanup();
                    show(element("p", "net-say", "Connection closed. Back to local play."));
                    options.onClose();
                });
                channel.on("error", () => {
                    if (peer !== current) return;
                    const wasOpen = channel.open;
                    if (wasOpen) {
                        cleanup();
                        show(element("p", "net-say", "Connection lost. Back to local play."));
                        options.onClose();
                    } else {
                        menu("Couldn't connect to your friend. Check the code and try again.");
                    }
                });
            }

            current.on("open", () => {
                if (peer !== current) return;
                if (!isHost) {
                    wire(current.connect(prefix + code, { reliable: true }));
                    return;
                }
                clearTimeout(timer);
                const waiting = element("p", "net-say", "Share this code with a friend on the same site.");
                const field = element("input");
                field.value = code;
                field.readOnly = true;
                field.setAttribute("aria-label", "Room code");
                field.addEventListener("focus", () => field.select());
                const copy = button("Copy code");
                copy.addEventListener("click", async () => {
                    try {
                        await navigator.clipboard.writeText(code);
                        copy.textContent = "Copied";
                    } catch {
                        field.focus();
                        field.select();
                    }
                });
                const row = element("div", "net-row");
                row.append(field, copy);
                show(waiting, row, leaveButton("Cancel"));
            });
            current.on("connection", wire);
            current.on("error", ({ type }) => {
                if (peer !== current || connection?.open) return;
                if (type === "unavailable-id" && isHost) {
                    menu("That room code was taken. Create a new room.");
                } else if (type === "peer-unavailable" && !isHost) {
                    menu("Room not found. Check the code and try again.");
                } else {
                    menu("Online play couldn't connect. Try again.");
                }
            });
        }

        return {
            menu,
            join: code => connect("guest", code),
            leave,
            role: () => role,
            connected: () => Boolean(connection?.open),
            send(message) {
                if (connection?.open) connection.send(message);
            },
        };
    }

    global.Net = { attach };
})(window);
