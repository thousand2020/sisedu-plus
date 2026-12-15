(() => {
    const editorRoute = /^\/student\/classroom\/[^/]+\/[^/]+\/[^/]+\/editor\/?$/;
    let scaledForEditor;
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

    function readScale() {
        try {
            const scale = Number(localStorage.getItem("sisedu-plus:ui-scale"));
            if (Number.isInteger(scale) && scale >= 25 && scale <= 400) return Math.round(scale / 5) * 5;
        } catch {
            // Use the default scale when storage is blocked.
        }
        return 100;
    }

    function updateScaleLabel(slider) {
        const label = slider.value + "%";
        slider.setAttribute("aria-valuetext", label);
        document.getElementById("plus-scale-value").value = label;
    }

    function applyScale(scale = readScale()) {
        if (window !== window.top) return;
        scaledForEditor = editorRoute.test(location.pathname);
        const root = document.documentElement;
        // Keep the editor's canvas, pointer events and viewport in the same pixel space.
        root.style.zoom = !scaledForEditor && scale !== 100 ? String(scale / 100) : "";
        root.style.fontSize = scaledForEditor && scale !== 100 ? scale + "%" : "";
    }

    function syncScaleRoute() {
        if (window === window.top && scaledForEditor !== editorRoute.test(location.pathname)) applyScale();
    }

    function refresh() {
        const root = document.documentElement;
        // Embedded games already inherit the portal's scale.
        if (window === window.top) {
            const scale = readScale();
            applyScale(scale);
            const slider = document.getElementById("plus-ui-scale");
            if (slider) {
                slider.value = scale;
                updateScaleLabel(slider);
            }
        }
        const dark = enabled("dark");
        root.classList.toggle("plus-dark", dark);
        root.dataset.theme = dark ? "dark" : "light";
        root.classList.toggle("plus-hide-unsaved", !enabled("warnings"));
        document.querySelectorAll(".plus-settings-panel input[data-preference]").forEach((input) => {
            input.checked = enabled(input.dataset.preference);
        });
    }

    window.siseduPlus = { enabled, refresh, updateScaleLabel, editorRoute, syncScaleRoute };
    window.addEventListener("storage", refresh);
    window.addEventListener("pageshow", refresh);
    refresh();
})();
