(() => {
    const defaults = {
        dark: false,
        back: true,
        warnings: false,
        "editor-games": true,
    };

    function enabled(name) {
        try {
            const value = localStorage.getItem("sisedu-plus:" + name);
            if (value === "on" || value === "off") return value === "on";
        } catch {
            // Storage may be unavailable in a restricted browser profile.
        }
        return defaults[name];
    }

    function refresh() {
        const root = document.documentElement;
        const dark = enabled("dark");
        root.classList.toggle("plus-dark", dark);
        root.dataset.theme = dark ? "dark" : "light";
        root.classList.toggle("plus-hide-unsaved", !enabled("warnings"));
        document.querySelectorAll(".plus-settings-panel input[data-preference]").forEach((input) => {
            input.checked = enabled(input.dataset.preference);
        });
    }

    window.siseduPlus = { enabled, refresh };
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    refresh();
})();
