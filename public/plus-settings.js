// Loaded before skin.js. Only mount settings on portal settings routes.
window.siseduPlus.createSettings = function createSettings(preferences, savePreference) {
    const plusSettingsUrl = "/settings?sisedu-plus=1";
    const notificationSettingsLinks = 'a[href="/settings/notifications"], a[href="/settings/notifications/"]';
    const settingsOverviewRoute = /^\/settings\/?$/;

    function plusSettingsIcon(badge) {
        const classes = badge ? "plus-settings-icon bg-orange-100 text-orange-500" : "plus-settings-icon";
        return `<span class="${classes}" aria-hidden="true"></span>`;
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
                method: "POST", signal: AbortSignal.timeout(15000), credentials: "omit", referrerPolicy: "origin",
                headers: { "Content-Type": "application/json" }, body: JSON.stringify(data),
            });
            if (response.status === 429) {
                status.textContent = "Wait 10 seconds before sending more feedback.";
                return;
            }
            if (response.status === 503) {
                status.textContent = "Feedback is temporarily unavailable. Please try again later.";
                return;
            }
            if (response.status !== 201) throw new Error();
            if (form.elements.text.value === data.text) form.reset();
            status.textContent = "Feedback sent. Thank you!";
        } catch {
            status.textContent = "Couldn’t send feedback. Your message is still here. Try again later.";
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

    return () => {
        addPlusSettingsLinks();
        updatePlusSettingsPanel();
    };
};
