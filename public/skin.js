//hide googlelogin
const hide = () =>
document.querySelectorAll("button, a").forEach((el) => {
    if (/google/i.test(el.textContent)) el.style.display = "none";
});
function updatePortalPage() {
    hide();
    if (location.pathname === "/login" || location.pathname === "/login/") {
        document.querySelectorAll('div[class="relative my-6"]').forEach((div) => div.remove());
    }
    if (editorRoute.test(location.pathname)) {
        document.querySelectorAll(".fixed.bottom-4.right-4.bg-red-50, .plus-editor-warning").forEach((status) => {
            status.classList.toggle("plus-editor-warning", status.textContent.includes("Not saved yet - changes may be lost"));
        });
    }
    addPlusSettingsLinks();
    updatePlusSettingsPanel();
    addEditorGamesOption();
}

const preferences = window.siseduPlus;
const plusSettingsUrl = "/settings?sisedu-plus=1";
const notificationSettingsLinks = 'a[href="/settings/notifications"], a[href="/settings/notifications/"]';
const settingsOverviewRoute = /^\/settings\/?$/;
const editorRoute = preferences.editorRoute;
const settingsNavigation = ".settings-shell .settings-body > .navigation > nav[aria-label=\"Settings categories\"]";
const currentEditorCategory = '.nav-item:not(.plus-editor-games-option):is(.current, [aria-current="page"])';
let editorGamesEnabled = true;

function plusSettingsIcon(badge) {
    const classes = badge ? "plus-settings-icon bg-orange-100 text-orange-500" : "plus-settings-icon";
    return `<span class="${classes}" aria-hidden="true"></span>`;
}

function loadEditorGamesPreference() {
    editorGamesEnabled = preferences.enabled("editor-games");
    addEditorGamesOption();
}

function addPlusSettingsLinks() {
    const existingGroups = document.querySelectorAll(".plus-settings-group");
    const currentGroups = new Set();
    const overviewPage = settingsOverviewRoute.test(location.pathname);
    if (/^\/settings(?:\/|$)/.test(location.pathname)) {
        document.querySelectorAll(notificationSettingsLinks).forEach((entry) => {
            const overview = !entry.closest("nav");
            if (overview && !overviewPage) return;
            const notificationsGroup = entry.closest("div:has(> h2), section:has(> h2)");
            if (!notificationsGroup) return;

            let group = notificationsGroup.previousElementSibling;
            if (!group?.matches(".plus-settings-group")) {
                group = document.createElement("section");
                group.className = "plus-settings-group";

                const heading = document.createElement("h2");
                heading.className = notificationsGroup.querySelector(":scope > h2").className;
                heading.textContent = "Sisedu plus";

                const link = document.createElement("a");
                link.className = overview ? "plus-settings-link plus-settings-card" : "plus-settings-link";
                link.href = plusSettingsUrl;
                link.innerHTML = `
                    <span class="plus-settings-link-content">
                        ${plusSettingsIcon(overview)}
                        <span>
                            <span class="plus-settings-link-label">Sisedu plus Settings</span>
                            ${overview ? '<small>Appearance, editor navigation and games</small>' : ""}
                        </span>
                    </span>`;
                link.setAttribute("data-sveltekit-reload", "");
                group.append(heading, link);
                notificationsGroup.before(group);
            }
            currentGroups.add(group);
        });
    }

    existingGroups.forEach((group) => {
        if (!currentGroups.has(group)) group.remove();
    });
}

function findSettingsPane() {
    const settingsSidebar = document.querySelector('aside:has(nav a[href="/settings/notifications"]), aside:has(nav a[href="/settings/offline-content"])');
    return settingsSidebar?.nextElementSibling?.matches("div.min-w-0.flex-1")
        ? settingsSidebar.nextElementSibling
        : null;
}

async function sendFeedback(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const status = form.querySelector('[role="status"]');
    const button = form.querySelector("button");
    const data = Object.fromEntries(new FormData(form));
    if (!data.text.trim()) {
        status.textContent = "Write a message first.";
        return;
    }
    button.disabled = true;
    status.textContent = "Sending…";
    try {
        const response = await fetch("/plus/feedback", {
            method: "POST", credentials: "omit", referrerPolicy: "origin",
            headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
        });
        if (response.status === 429) {
            status.textContent = "Wait 10 seconds before sending more feedback.";
            return;
        }
        if (response.status !== 201) throw new Error();
        if (form.elements.text.value === data.text) form.reset();
        status.textContent = "Feedback sent. Thank you!";
    } catch {
        status.textContent = "Couldn’t send feedback. Please try again later.";
    } finally {
        button.disabled = false;
    }
}

function updatePlusSettingsPanel() {
    const showPanel = settingsOverviewRoute.test(location.pathname) &&
        (new URLSearchParams(location.search).get("sisedu-plus") === "1" || location.hash === "#sisedu-plus");
    const pane = showPanel ? findSettingsPane() : null;
    const existingPanel = document.querySelector(".plus-settings-panel");
    const existingPane = document.querySelector(".plus-settings-pane-active");
    document.querySelectorAll(".plus-settings-link:not(.plus-settings-card)").forEach((link) => {
        if (pane) {
            link.setAttribute("aria-current", "page");
        } else {
            link.removeAttribute("aria-current");
        }
    });
    if (existingPane === pane && existingPanel?.parentElement === pane) return;

    existingPane?.classList.remove("plus-settings-pane-active");
    existingPanel?.remove();
    if (!pane) return;

    const panel = document.createElement("section");
    panel.className = "plus-settings-panel";
    panel.setAttribute("aria-labelledby", "plus-settings-heading");
    panel.innerHTML = `
        <a class="plus-settings-back" href="/settings" data-sveltekit-reload>
            <span aria-hidden="true">←</span> Back to Settings
        </a>
        <h1 id="plus-settings-heading">${plusSettingsIcon(true)} Sisedu plus Settings</h1>
        <section class="plus-settings-section" aria-labelledby="plus-appearance-heading">
            <h2 id="plus-appearance-heading">Appearance</h2>
            <label class="plus-settings-toggle">
                <span>Dark mode</span>
                <input type="checkbox" role="switch" data-preference="dark">
            </label>
            <div class="plus-scale">
                <label for="plus-ui-scale">UI scale</label>
                <output id="plus-scale-value" for="plus-ui-scale">100%</output>
                <button type="button" aria-label="Reset UI scale to 100%">Reset</button>
                <input id="plus-ui-scale" type="range" min="25" max="400" step="5" value="100">
            </div>
        </section>
        <section class="plus-settings-section" aria-labelledby="plus-editor-settings-heading">
            <h2 id="plus-editor-settings-heading">Editor Settings</h2>
            <label class="plus-settings-toggle">
                <span>Allow browser Back to leave the editor</span>
                <input type="checkbox" role="switch" data-preference="back">
            </label>
            <label class="plus-settings-toggle">
                <span>Warn about unsaved editor changes</span>
                <input type="checkbox" role="switch" data-preference="warnings">
            </label>
            <label class="plus-settings-toggle">
                <span>Show Games in Editor Settings</span>
                <input type="checkbox" role="switch" id="plus-editor-games-toggle" data-preference="editor-games">
            </label>
        </section>
        <details class="plus-feedback plus-settings-section">
            <summary>Report an issue or suggest an improvement</summary>
            <form>
                <label>Feedback type
                    <select name="kind"><option>Issue</option><option>Suggestion</option></select>
                </label>
                <label>What would you like us to know?
                    <textarea name="text" rows="4" maxlength="1500" required aria-describedby="feedback-privacy"></textarea>
                </label>
                <small id="feedback-privacy">Maintainers may save feedback in a private Google Sheet. Leave out names, passwords and student information.</small>
                <button type="submit">Send feedback</button>
                <span role="status"></span>
            </form>
        </details>`;
    panel.querySelector(".plus-feedback form").addEventListener("submit", sendFeedback);
    const slider = panel.querySelector("#plus-ui-scale");
    slider.addEventListener("input", () => preferences.updateScaleLabel(slider));
    slider.addEventListener("change", () => savePreference("ui-scale", slider.value));
    panel.querySelector(".plus-scale button").addEventListener("click", () => savePreference("ui-scale", "100"));
    pane.append(panel);
    preferences.refresh();
    pane.classList.add("plus-settings-pane-active");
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

        button.addEventListener("click", () => {
            if (!editorGamesEnabled || !editorRoute.test(location.pathname)) return;
            const body = nav.closest(".settings-body");
            if (!body || body.querySelector(".plus-editor-games-frame")) return;

            const frame = parkedGames?.firstElementChild || document.createElement("iframe");
            frame.className = "plus-editor-games-frame";
            frame.title = "Games";
            if (!parkedGames) frame.src = "/games";
            frame.allow = "autoplay; fullscreen";
            function mount(container) {
                if (!parkedGames) return container.append(frame);
                container.moveBefore(frame, null);
                parkedGames.remove();
                parkedGames = null;
                frame.contentWindow.setEditorPaused(false);
            }
            const detail = body.querySelector(":scope > .detail");
            if (detail && detail.clientWidth >= 480) {
                mount(detail);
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
                mount(panel);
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
        });

        nav.append(button);
    });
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
    try {
        localStorage.setItem("sisedu-plus:" + name, value);
    } catch {
        window.alert("Your browser blocked storage. The preference could not be saved.");
    }
    preferences.refresh();
    if (name === "editor-games") loadEditorGamesPreference();
}

window.addEventListener("storage", (event) => {
    if (event.key === "sisedu-plus:editor-games" || event.key === null) loadEditorGamesPreference();
});
window.addEventListener("pageshow", loadEditorGamesPreference);
window.addEventListener("popstate", updatePortalPage);
window.addEventListener("hashchange", updatePortalPage);
loadEditorGamesPreference();
updatePortalPage();
new MutationObserver(updatePortalPage).observe(document.documentElement, { childList: true, subtree: true });
