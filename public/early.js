(() => {
    // Refresh after real interaction only. A background tab must not keep a visit alive.
    let verifiedVisit = false;
    try {
        verifiedVisit = window === window.top && document.cookie.includes("__Host-plus-active=1");
    } catch {
        // Cookie access can be disabled independently of the portal UI.
    }
    if (verifiedVisit) {
        let nextRefresh = 0;
        function refreshVisit(event) {
            if (!event.isTrusted || document.hidden || Date.now() < nextRefresh) return;
            nextRefresh = Date.now() + 5 * 60 * 1000;
            fetch("/.within.website/activity", { method: "POST", referrerPolicy: "no-referrer" })
                .catch(() => { nextRefresh = Date.now() + 30000; });
        }
        for (const type of ["pageshow", "pointerdown", "pointermove", "keydown", "wheel", "touchmove"]) {
            window.addEventListener(type, refreshVisit, { passive: true, capture: true });
        }
    }

    const editorRoute = /^\/student\/classroom\/[^/]+\/[^/]+\/[^/]+\/editor\/?$/;
    let resizeFrame;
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
        const root = document.documentElement;
        // Portal spacing and typography use rem. Zooming the document also
        // changes fixed offsets and breaks viewport-based renderer measurements.
        const size = scale === 100 ? "" : scale + "%";
        if (root.style.fontSize === size) return;
        root.style.fontSize = size;

        // Renderers listening to window resize don't see a font-size change.
        cancelAnimationFrame(resizeFrame);
        resizeFrame = requestAnimationFrame(() => window.dispatchEvent(new Event("resize")));
    }

    function refresh({ scale = readScale(), dark = enabled("dark") } = {}) {
        const root = document.documentElement;
        // Game frames manage their own layout independently of portal controls.
        if (window === window.top) {
            applyScale(scale);
            const slider = document.getElementById("plus-ui-scale");
            if (slider) {
                slider.value = scale;
                updateScaleLabel(slider);
            }
        }
        root.classList.toggle("plus-dark", dark);
        root.dataset.theme = dark ? "dark" : "light";
        window.siseduPlus?.themes?.updatePalette();
        root.classList.toggle("plus-hide-unsaved", !enabled("warnings"));
        document.querySelectorAll(".plus-settings-panel input[data-preference]").forEach((input) => {
            input.checked = input.dataset.preference === "dark" ? dark : enabled(input.dataset.preference);
        });
    }

    window.siseduPlus = { enabled, refresh, readScale, updateScaleLabel, editorRoute };
    const preferenceKeys = new Set([...Object.keys(defaults), "ui-scale"].map(name => "sisedu-plus:" + name));
    window.addEventListener("storage", event => {
        if (event.key !== null && !preferenceKeys.has(event.key)) return;
        window.siseduPlus.cancelDisplay?.();
        refresh();
    });
    window.addEventListener("pageshow", () => refresh());
    refresh();
})();
