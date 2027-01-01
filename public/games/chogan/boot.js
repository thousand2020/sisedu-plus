// Chogan reads synchronously during startup. Seed its private cache before running any game code.
(async () => {
    const themeScript = document.createElement("script");
    themeScript.src = "/games/game-theme.js";
    document.head.append(themeScript);

    const token = location.hash.slice(1);
    const channel = new MessageChannel();
    const port = channel.port1;
    const entries = await new Promise(resolve => {
        if (parent === window || !token) return resolve([]);
        const timeout = setTimeout(() => resolve([]), 3000);
        port.onmessage = event => {
            clearTimeout(timeout);
            resolve(event.data);
        };
        parent.postMessage({ type: "chogan-storage", token }, location.origin, [channel.port2]);
    });
    const cache = new Map(entries);
    function update(key, value) {
        if (value === null) cache.delete(key);
        else cache.set(key, value);
        if (key !== "__ch__") port.postMessage({ key, value });
    }
    window.choganStorage = {
        get length() { return cache.size; },
        key(index) { return Array.from(cache.keys())[index] ?? null; },
        getItem(key) { return cache.get(key) ?? null; },
        setItem(key, value) { update(key, String(value)); },
        removeItem(key) { update(key, null); },
    };
    port.onmessage = ({ data }) => {
        if (data !== "save" && data !== "save-and-close") return;
        window.choganSave?.();
        if (data === "save-and-close") port.postMessage("saved");
    };

    // Preserve classic script order and document.currentScript for Chogan's lazy-loaded assets.
    for (const source of document.querySelector("#chogan-scripts").content.querySelectorAll("script")) {
        const script = document.createElement("script");
        if (source.hasAttribute("src")) {
            script.src = source.getAttribute("src");
            await new Promise((resolve, reject) => {
                script.onload = resolve;
                script.onerror = reject;
                document.body.append(script);
            });
        } else {
            script.textContent = source.textContent;
            document.body.append(script);
        }
    }
})();
