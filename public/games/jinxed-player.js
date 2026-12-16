// Runs before the publisher's module, only in its sandboxed guest frame.
(() => {
    const prefix = "/games/jinxed";
    const api = "https://api.jinxed.party";
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, options) => {
        const url = new URL(input instanceof Request ? input.url : input, location.href);
        if (url.origin !== api && url.origin !== location.origin) return Promise.reject(new TypeError("External request"));
        const path = url.pathname.startsWith(prefix + "/") ? url.pathname : prefix + url.pathname;
        return originalFetch(path + url.search, { ...options, credentials: "omit" });
    };

    // Keep guest reconnect tokens out of local request URLs and access logs.
    window.WebSocket = class extends WebSocket {
        constructor(address) {
            const url = new URL(address);
            if (url.origin !== "wss://api.jinxed.party") throw new TypeError("Unexpected socket origin");
            const target = new URL(prefix + url.pathname, location.origin);
            target.protocol = location.protocol === "https:" ? "wss:" : "ws:";
            const session = [url.searchParams.get("code"), url.searchParams.get("token")];
            const protocol = btoa(JSON.stringify(session)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
            super(target, "jinxed." + protocol);
        }
    };

    // Guest settings and reconnect data live only for this frame's lifetime.
    for (const storage of ["localStorage", "sessionStorage"]) {
        const values = new Map();
        Object.defineProperty(window, storage, { value: {
            getItem: key => values.get(String(key)) ?? null,
            setItem: (key, value) => values.set(String(key), String(value)),
            removeItem: key => values.delete(String(key)),
            clear: () => values.clear(),
            key: index => Array.from(values.keys())[index] ?? null,
            get length() { return values.size; },
        } });
    }
    document.addEventListener("click", event => {
        const link = event.target.closest("a[href]");
        if (link && !link.getAttribute("href").startsWith("#")) event.preventDefault();
    }, true);
})();
