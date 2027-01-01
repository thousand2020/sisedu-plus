// Sandboxed games cannot read the catalog's styles or storage. Share solid colors only.
(() => {
    const root = document.documentElement;
    const fields = ["page", "surface", "raised", "ink", "muted", "line", "accent", "tint", "on-accent"];
    const type = "sisedu-game-theme";
    if (document.currentScript.hasAttribute("data-catalog")) {
        const frames = [document.getElementById("game-player"), document.getElementById("invite-chat")];
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        function palette() {
            const style = getComputedStyle(root);
            const read = name => style.getPropertyValue("--" + name).trim();
            const dark = root.classList.contains("plus-dark");
            const custom = root.classList.contains("plus-custom");
            const accentOnly = !custom && Boolean(read("plus-solid"));
            function color(value, fallback) {
                if (!value || !CSS.supports("color", value)) return fallback;
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = "transparent";
                ctx.fillStyle = value;
                ctx.fillRect(0, 0, 1, 1);
                const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
                if (a !== 255) return fallback;
                return "#" + [r, g, b].map(x => x.toString(16).padStart(2, "0")).join("");
            }
            const accent = color(read("plus-accent-text") || read("plus-accent"), dark ? "#fdba8c" : "#79381e");
            const rgb = accent.slice(1).match(/../g).map(hex => parseInt(hex, 16));
            const [r, g, b] = rgb.map(channel => {
                const value = channel / 255;
                return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
            });
            const light = 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.179;
            return {
                type, dark, custom, accentOnly,
                colors: {
                    page: color(read("background"), dark ? "#111827" : "#fff0da"),
                    surface: color(read("surface"), dark ? "#1e293b" : "#fffaf3"),
                    raised: color(read("plus-raised"), dark ? "#334155" : "#f1f5f9"),
                    ink: color(read("heading"), dark ? "#f1f5f9" : "#303030"),
                    muted: color(read("subtitle"), dark ? "#cbd5e1" : "#595959"),
                    line: color(read("border"), dark ? "#475569" : "#c4967b"),
                    tint: color(read("plus-highlight") || read("peach"), dark ? "#713f2b" : "#ffcbaa"),
                    accent, "on-accent": light ? "#000000" : "#ffffff",
                },
            };
        }
        function send(frame) {
            if (!frame?.src || !frame.contentWindow) return;
            const url = new URL(frame.src);
            if (url.origin !== location.origin || !url.pathname.startsWith("/games/")) return;
            // Opaque origins require '*'. Never send theme source, profile data or storage.
            frame.contentWindow.postMessage(palette(), "*");
        }
        const refresh = () => frames.forEach(send);
        new MutationObserver(refresh).observe(root, { attributes: true, attributeFilter: ["class", "data-theme"] });
        window.addEventListener("storage", event => {
            if (!event.key || event.key === "sisedu-plus:themes") requestAnimationFrame(refresh);
        });
        window.addEventListener("message", event => {
            if (event.data?.type === type + "-ready") send(frames.find(frame => frame.contentWindow === event.source));
        });
        return;
    }

    if (parent === window) return;
    const game = location.pathname.split("/")[2];
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = "/games/game-theme.css";
    document.head.append(sheet);
    window.addEventListener("message", event => {
        const data = event.data;
        if (event.source !== parent || event.origin !== location.origin || data?.type !== type) return;
        if (!fields.every(key => /^#[0-9a-f]{6}$/i.test(data.colors?.[key]))) return;
        for (const key of fields) root.style.setProperty("--game-" + key, data.colors[key]);
        root.dataset.plusGame = game;
        root.classList.toggle("game-palette", data.custom || data.dark);
        root.classList.toggle("game-accent", data.custom || data.dark || data.accentOnly);
        root.classList.toggle("game-night", data.dark);
    });
    parent.postMessage({ type: type + "-ready" }, location.origin);
})();
