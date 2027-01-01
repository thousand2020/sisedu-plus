const preferences = window.siseduPlus;
const editorRoute = preferences.editorRoute;
const settingsNavigation = ".settings-shell .settings-body > .navigation > nav[aria-label=\"Settings categories\"]";
const currentEditorCategory = '.nav-item:not(.plus-editor-games-option):is(.current, [aria-current="page"])';
let editorGamesEnabled = true;

const updateSettings = preferences.createSettings?.(preferences, savePreference);
let previousPath = "";
let frameId = null;

function hideGoogleLogin() {
    for (const control of document.querySelectorAll("button, a")) {
        const label = control.textContent.trim().replace(/\s+/g, " ");
        if (!/^(?:sign in|log in|login|continue) with google$/i.test(label)) continue;
        control.hidden = true;
        for (const neighbor of [control.previousElementSibling, control.nextElementSibling]) {
            if (neighbor?.matches("div.relative.my-6") && /^or$/i.test(neighbor.textContent.trim())) {
                neighbor.hidden = true;
            }
        }
    }
}

function updateEditorWarnings() {
    document.querySelectorAll(".fixed.bottom-4.right-4.bg-red-50, .plus-editor-warning").forEach((status) => {
        status.classList.toggle("plus-editor-warning", status.textContent.includes("Not saved yet - changes may be lost"));
    });
}

function updatePortalPage() {
    const path = location.pathname;
    if (path !== previousPath) preferences.themes?.refresh();
    if (/^\/login\/?$/.test(path)) {
        hideGoogleLogin();
    }
    const settingsRoute = /^\/settings(?:\/|$)/;
    if (settingsRoute.test(path) || settingsRoute.test(previousPath)) updateSettings?.();
    if (editorRoute.test(location.pathname)) {
        updateEditorWarnings();
    }
    if (editorRoute.test(path) || editorRoute.test(previousPath)) addEditorGamesOption();
    previousPath = path;
}

function scheduleUpdate() {
    if (frameId !== null) return;
    frameId = requestAnimationFrame(() => {
        frameId = null;
        updatePortalPage();
    });
}

function loadEditorGamesPreference() {
    editorGamesEnabled = preferences.enabled("editor-games");
    scheduleUpdate();
}

// Keep the browsing context outside the settings subtree while Svelte destroys it.
// Removing and re-appending an iframe would reload the game.
let parkedGames;

function pauseEditorGames() {
    const frame = document.querySelector(".settings-body .plus-editor-games-frame");
    if (frame && document.body.moveBefore && frame.contentWindow?.canPauseEditorGame?.()) {
        parkedGames = document.createElement("div");
        parkedGames.hidden = true;
        parkedGames.dataset.editorPath = location.pathname;
        document.body.append(parkedGames);
        frame.contentWindow.setEditorPaused(true);
        parkedGames.moveBefore(frame, null);
    }
    closeEditorGames();
}

function closeEditorGames() {
    document.querySelectorAll(".plus-editor-games-compact").forEach((panel) => panel.remove());
    document.querySelectorAll(".settings-body .plus-editor-games-frame").forEach((frame) => frame.remove());
    document.querySelectorAll(".plus-editor-games-option[aria-current]").forEach((button) => {
        button.classList.remove("current");
        button.removeAttribute("aria-current");
    });
    document.querySelectorAll("[data-plus-editor-previous-category]").forEach((button) => {
        button.removeAttribute("data-plus-editor-previous-category");
        if (!button.parentElement.querySelector(currentEditorCategory)) {
            button.classList.add("current");
            button.setAttribute("aria-current", "page");
        }
    });
}

function addEditorGamesOption() {
    if (parkedGames && (!editorGamesEnabled || parkedGames.dataset.editorPath !== location.pathname)) {
        parkedGames.remove();
        parkedGames = null;
    }
    if (!editorGamesEnabled || !editorRoute.test(location.pathname)) {
        closeEditorGames();
        document.querySelectorAll(".plus-editor-games-option").forEach((button) => button.remove());
        return;
    }

    document.querySelectorAll(".settings-body .plus-editor-games-frame").forEach((frame) => {
        if (!frame.closest(".settings-body")?.querySelector(".plus-editor-games-option")) {
            (frame.closest(".plus-editor-games-compact") || frame).remove();
        }
    });
    if (!document.querySelector(".plus-editor-games-frame") &&
        document.querySelector(".plus-editor-games-option[aria-current], [data-plus-editor-previous-category]")) {
        closeEditorGames();
    }

    document.querySelectorAll(settingsNavigation).forEach((nav) => {
        if (nav.querySelector(".plus-editor-games-option")) return;
        const button = createGamesButton(nav);
        button.addEventListener("click", () => openEditorGames(nav, button));
        nav.append(button);
    });
}

function createGamesButton(nav) {
    const category = nav.querySelector(".nav-item");
    const button = document.createElement("button");
    button.type = "button";
    button.className = (category?.className || "nav-item")
        .split(/\s+/).filter((name) => name !== "current").join(" ");
    button.classList.add("plus-editor-games-option");

    const icon = document.createElement("span");
    icon.className = category?.querySelector(".category-icon")?.className || "category-icon";
    icon.classList.add("plus-editor-games-icon");
    icon.setAttribute("aria-hidden", "true");
    icon.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 7h10a3 3 0 0 1 3 2.5l1 6a2 2 0 0 1-3.4 1.7L15 15H9l-2.6 2.2A2 2 0 0 1 3 15.5l1-6A3 3 0 0 1 7 7Z"/>
            <path d="M8 9.5v4m-2-2h4m5-1h.01m3 2h.01"/>
        </svg>`;

    const label = document.createElement("span");
    label.innerHTML = "<strong>Games</strong><small>Browse and play games</small>";
    label.querySelector("strong").className = category?.querySelector("strong")?.className || "";
    label.querySelector("small").className = category?.querySelector("small")?.className || "";
    button.append(icon, label);
    button.insertAdjacentHTML("beforeend", `
        <svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24"
            fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"
            stroke-linejoin="round" aria-hidden="true">
            <path d="m9 18 6-6-6-6"/>
        </svg>`);

    return button;
}

function mountEditorGames(container) {
    const frame = parkedGames?.firstElementChild || document.createElement("iframe");
    frame.className = "plus-editor-games-frame";
    frame.title = "Games";
    if (!parkedGames) frame.src = "/games";
    frame.allow = "autoplay; fullscreen";
    if (!parkedGames) return container.append(frame);
    container.moveBefore(frame, null);
    parkedGames.remove();
    parkedGames = null;
    frame.contentWindow.setEditorPaused(false);
}

function openEditorGames(nav, button) {
    if (!editorGamesEnabled || !editorRoute.test(location.pathname)) return;
    const body = nav.closest(".settings-body");
    if (!body || body.querySelector(".plus-editor-games-frame")) return;

    const detail = body.querySelector(":scope > .detail");
    if (detail && detail.clientWidth >= 480) {
        mountEditorGames(detail);
    } else {
        const panel = document.createElement("div");
        panel.className = "plus-editor-games-compact";
        const back = document.createElement("button");
        back.type = "button";
        back.textContent = "‹ Settings categories";
        back.addEventListener("click", () => {
            closeEditorGames();
            button.focus();
        });
        panel.append(back);
        body.append(panel);
        mountEditorGames(panel);
        back.focus();
    }
    const previous = nav.querySelector(currentEditorCategory);
    if (previous) {
        previous.setAttribute("data-plus-editor-previous-category", "");
        previous.classList.remove("current");
        previous.removeAttribute("aria-current");
    }
    button.classList.add("current");
    button.setAttribute("aria-current", "page");
}

document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    if (event.target.closest(".settings-shell .header-actions button")) {
        pauseEditorGames();
    } else if (event.target.closest('.settings-shell nav[aria-label="Settings categories"] button:not(.plus-editor-games-option)')) {
        closeEditorGames();
    }
}, true);
document.addEventListener("input", (event) => {
    if (event.target instanceof Element && event.target.matches('.settings-shell .navigation input[type="search"]')) {
        closeEditorGames();
    }
});
document.addEventListener("change", (event) => {
    const toggle = event.target;
    if (!(toggle instanceof HTMLInputElement) || !toggle.matches(".plus-settings-panel input[data-preference]")) return;
    savePreference(toggle.dataset.preference, toggle.checked ? "on" : "off");
});

function savePreference(name, value) {
    if (name === "dark" || name === "ui-scale") {
        const dark = value === "on";
        const scale = Number(value);
        const isDark = name === "dark";
        if (isDark ? preferences.enabled("dark") === dark : preferences.readScale() === scale) return;
        preferences.confirmDisplay(
            () => preferences.refresh(isDark ? { dark } : { scale }),
            () => storePreference(name, value),
            () => preferences.refresh()
        );
        return;
    }
    storePreference(name, value);
}

function storePreference(name, value) {
    try {
        localStorage.setItem("sisedu-plus:" + name, value);
    } catch {
        window.alert("Your browser blocked storage. Allow site data to save this setting.");
    }
    preferences.refresh();
    if (name === "editor-games") loadEditorGamesPreference();
}

window.addEventListener("storage", (event) => {
    if (event.key === "sisedu-plus:editor-games" || event.key === null) loadEditorGamesPreference();
});
window.addEventListener("pageshow", loadEditorGamesPreference);
window.addEventListener("popstate", scheduleUpdate);
window.addEventListener("hashchange", scheduleUpdate);
const observer = new MutationObserver(scheduleUpdate);

function observePortal() {
    observer.observe(document.documentElement, { childList: true, subtree: true });
    scheduleUpdate();
}

window.addEventListener("pagehide", () => {
    observer.disconnect();
    cancelAnimationFrame(frameId);
    frameId = null;
});
window.addEventListener("pageshow", observePortal);
loadEditorGamesPreference();
observePortal();
