// Only the catalog touches real browser storage. Each opaque frame gets a new port.
function createChoganSaves(player, warn) {
    const prefix = "sisedu-plus:chogan:";
    let session;

    function permitted(id, key) {
        return typeof key === "string" && key.length <= 256 &&
            (key.startsWith("chogan." + id + ".") || key.startsWith("chogan.app."));
    }

    window.addEventListener("message", event => {
        const current = session;
        if (!current || current.port || event.source !== player.contentWindow || event.origin !== "null" ||
            event.data?.type !== "chogan-storage" || event.data.token !== current.token || !event.ports.length) return;

        const port = current.port = event.ports[0];
        const entries = [];
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const name = localStorage.key(i);
                if (!name?.startsWith(prefix)) continue;
                const key = name.slice(prefix.length);
                if (permitted(current.id, key)) entries.push([key, localStorage.getItem(name)]);
            }
        } catch {
            warn();
        }
        port.onmessage = ({ data }) => {
            if (session !== current) return;
            if (data === "saved") return current.finish?.();
            if (!permitted(current.id, data?.key)) return;
            const name = prefix + data.key;
            try {
                if (data.value === null) localStorage.removeItem(name);
                else if (typeof data.value === "string") localStorage.setItem(name, data.value);
            } catch {
                warn();
            }
        };
        port.postMessage(entries);
    });

    return {
        start(id) {
            const token = crypto.getRandomValues(new Uint32Array(4)).join("-");
            session = { id, token };
            return token;
        },
        checkpoint() {
            session?.port?.postMessage("save");
        },
        close() {
            const current = session;
            if (!current?.port) {
                session = null;
                return;
            }
            // Queue the final autosave before replacing the frame, including on Restart.
            if (!current.closing) current.closing = new Promise(resolve => {
                const timeout = setTimeout(() => current.finish(), 400);
                current.finish = () => {
                    clearTimeout(timeout);
                    current.port.close();
                    session = null;
                    resolve();
                };
                current.port.postMessage("save-and-close");
            });
            return current.closing;
        },
    };
}
