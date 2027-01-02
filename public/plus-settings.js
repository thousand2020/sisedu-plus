// Loaded before skin.js. Only mount settings on portal settings routes.
window.siseduPlus.createSettings = function createSettings(preferences, savePreference) {
    const plusSettingsUrl = "/settings?sisedu-plus=1";
    const notificationSettingsLinks = 'a[href="/settings/notifications"], a[href="/settings/notifications/"]';
    const settingsOverviewRoute = /^\/settings\/?$/;

    // Keep preview values out of storage until the user accepts them.
    // A shadow root keeps theme selectors off the dialog and its controls.
    function confirmDisplay(preview, keep, revert) {
        preferences.cancelDisplay?.();
        const host = document.createElement("div");
        host.id = "plus-display-confirm";
        const shadow = host.attachShadow({ mode: "open" });
        shadow.innerHTML = `
            <style>
                :host { all: initial !important; display: block !important; }
                dialog {
                    position: fixed; inset: 0; margin: auto; box-sizing: border-box;
                    width: min(360px, 94vw); max-width: 94vw; max-height: 94dvh;
                    padding: 16px; background: #17222e; color: #f1f5f9;
                    border: 1px solid #556579; border-radius: 10px;
                    box-shadow: 0 10px 36px #0005; font: 14px/1.45 system-ui, sans-serif;
                    text-align: left; visibility: visible; color-scheme: dark;
                }
                dialog::backdrop { background: #0002; }
                h2 { margin: 0 0 4px; font: 600 18px/1.3 system-ui, sans-serif; }
                div { display: flex; flex-wrap: wrap; gap: 8px; justify-content: flex-end; margin-top: 16px; }
                button {
                    font: inherit; font-weight: 600; padding: 8px 16px; min-height: 42px;
                    color: inherit; background: #263545; border: 1px solid #64748b;
                    border-radius: 6px; cursor: pointer;
                }
                button:hover { background: #35475a; }
                button:focus-visible { outline: 2px solid #ffba88; outline-offset: 2px; }
            </style>
            <dialog aria-labelledby="question" aria-describedby="timer">
                <h2 id="question">Keep display changes?</h2>
                <span id="timer"></span>
                <div>
                    <button type="button" id="keep">✓ Keep</button>
                    <button type="button" id="revert" autofocus>↶ Revert</button>
                </div>
            </dialog>`;
        const dialog = shadow.querySelector("dialog");
        const timer = shadow.getElementById("timer");
        const deadline = Date.now() + 15000;
        let interval;
        function finish(accepted) {
            if (preferences.cancelDisplay !== cancel) return;
            delete preferences.cancelDisplay;
            clearInterval(interval);
            window.removeEventListener("pagehide", cancel);
            window.removeEventListener("keydown", escape, true);
            dialog.close();
            host.remove();
            if (accepted && Date.now() < deadline) keep();
            else revert();
        }
        function cancel() {
            finish(false);
        }
        function escape(event) {
            if (event.key === "Escape") {
                event.preventDefault();
                cancel();
            }
        }
        function update() {
            const seconds = Math.ceil((deadline - Date.now()) / 1000);
            if (seconds <= 0) return cancel();
            timer.textContent = "Reverting in " + seconds + (seconds === 1 ? " second." : " seconds.");
        }
        preferences.cancelDisplay = cancel;
        shadow.getElementById("keep").onclick = () => finish(true);
        shadow.getElementById("revert").onclick = cancel;
        dialog.oncancel = cancel;
        window.addEventListener("pagehide", cancel);
        window.addEventListener("keydown", escape, true);
        document.documentElement.append(host);
        update();
        interval = setInterval(update, 1000);
        try {
            dialog.showModal();
            preview();
        } catch {
            cancel();
        }
    }

    preferences.confirmDisplay = confirmDisplay;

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
                    heading.textContent = "Sisedu Plus";

                    const link = document.createElement("a");
                    link.className = overview ? "plus-settings-link plus-settings-card" : "plus-settings-link";
                    link.href = plusSettingsUrl;
                    link.innerHTML = `
                        <span class="plus-settings-link-content">
                            ${plusSettingsIcon(overview)}
                            <span>
                                <span class="plus-settings-link-label">Sisedu Plus settings</span>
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
                status.textContent = "Couldn’t send your feedback. Try again later.";
                return;
            }
            if (response.status !== 201) throw new Error();
            if (form.elements.text.value === data.text) form.reset();
            status.textContent = "Feedback sent.";
        } catch {
            status.textContent = "Couldn’t send your feedback. Your draft is still here.";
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

        if (existingPanel) preferences.cancelDisplay?.();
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
            <h1 id="plus-settings-heading">${plusSettingsIcon(true)} Sisedu Plus settings</h1>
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
            <details class="plus-picture plus-settings-section" hidden>
                <summary>Profile picture</summary>
                <p>Replaces your initials in the top bar and sidebar for anyone using this browser profile. Your school account stays the same.</p>
                <div class="plus-picture-actions">
                    <button type="button" data-picture="choose">Choose picture</button>
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden>
                    <button type="button" data-picture="remove" hidden>Use initials</button>
                </div>
                <div class="plus-picture-crop" hidden>
                    <canvas width="192" height="192" aria-label="Profile picture preview"></canvas>
                    <div>
                        <small>Drag the picture or use the sliders to adjust the crop.</small>
                        <label>Zoom<input type="range" min="100" max="400" value="100"></label>
                        <label>Horizontal position<input type="range" min="0" max="100" value="50"></label>
                        <label>Vertical position<input type="range" min="0" max="100" value="50"></label>
                        <div class="plus-picture-actions">
                            <button type="button" data-picture="save">Save picture</button>
                            <button type="button" data-picture="reset">Reset crop</button>
                        </div>
                    </div>
                </div>
                <output role="status"></output>
                <h3>Official chat and discussions</h3>
                <p>Share the visible crop with other signed-in Sisedu Plus users. Open your discussions after sharing to link earlier comments. Student Chat and sisedu.org stay unchanged.</p>
                <div class="plus-picture-actions">
                    <button type="button" data-picture="share" disabled>Share crop</button>
                    <button type="button" data-picture="unshare">Stop sharing</button>
                </div>
                <output class="plus-picture-sharing" role="status"></output>
            </details>
            <details class="plus-themes plus-settings-section" hidden>
                <summary>Installed themes</summary>
                <div class="plus-theme-editor">
                    <div class="plus-theme-home">
                        <div class="plus-theme-count"></div>
                        <div class="plus-theme-filters">
                            <input type="search" aria-label="Search installed themes" placeholder="Search themes" autocomplete="off">
                            <select aria-label="Filter installed themes">
                                <option value="all">Show all</option>
                                <option value="on">Enabled</option>
                                <option value="off">Disabled</option>
                                <option value="local">Local</option>
                                <option value="community">Community</option>
                                <option value="builtin">Built in</option>
                            </select>
                        </div>
                        <div class="plus-theme-grid"></div>
                        <div class="plus-theme-actions">
                            <button type="button" data-action="import">Import CSS</button>
                            <button type="button" data-action="new">New theme</button>
                            <input type="file" accept=".css,text/css" hidden>
                        </div>
                        <details class="plus-theme-library">
                            <summary>Browse theme catalog</summary>
                            <label>Find a theme<input type="search" autocomplete="off"></label>
                            <div class="plus-theme-list"></div>
                            <button type="button" data-action="reload">Refresh catalog</button>
                            <output role="status"></output>
                        </details>
                        <button type="button" data-action="disable">Turn off all themes</button>
                    </div>
                    <div class="plus-theme-edit" hidden>
                        <button type="button" data-action="back">← Installed themes</button>
                        <small>Only use CSS you trust. A theme can hide or change controls.</small>
                        <details class="plus-theme-prompt">
                            <summary>Write a theme with an AI assistant</summary>
                            <p>Copy the prompt and tell your assistant what you want. Copy its CSS reply, then paste it here to review before saving.</p>
                            <div class="plus-theme-actions">
                                <button type="button" data-action="copy-prompt">Copy prompt</button>
                                <button type="button" data-action="paste-css">Paste CSS</button>
                            </div>
                            <output role="status"></output>
                            <pre tabindex="0" aria-label="Theme prompt">Write a Sisedu Plus theme for the school portal and games catalog. Follow my design preferences. If I haven’t given any, ask what colors and style I want.

Return one CSS file as plain text, without Markdown or explanations. Keep it under 65,536 characters. Start with a single comment like this. Replace the example name and description. Omit the author line unless I supply a public name.

/*
 * @name Sea Glass
 * @author Example
 * @description Teal accents and soft neutral backgrounds.
 */

Use a unique name of up to 60 characters. Define both palettes using these selectors and properties. Change the example colors to suit the design.

:root:not(.plus-dark) {
    --plus-page: #eef7f6;
    --plus-surface: #ffffff;
    --plus-raised: #d6eeeb;
    --plus-line: #99bfbb;
    --plus-ink: #102f30;
    --plus-muted: #426362;
    --plus-accent: #08665d;
    --plus-highlight: #c2e8df;
}

:root.plus-dark {
    --plus-page: #0c1b20;
    --plus-surface: #142b30;
    --plus-raised: #204045;
    --plus-line: #48696d;
    --plus-ink: #f2fffb;
    --plus-muted: #bad5d3;
    --plus-accent: #73e1cb;
    --plus-highlight: #24504a;
}

Page is the background. Surface is for cards, raised for controls, line for borders, ink for primary text and muted for secondary text. Accent colors switches and badges. Highlight sets the active sidebar item and term selector.

Use solid colors with at least 4.5:1 text contrast in both modes. For optional details, target .portal-navbar, .sidebar, .plus-settings-section or #game-results button. Preserve visible focus, readable labels and mobile layouts. Keep all controls accessible.

Use local CSS only. No imports, font downloads, external resources, CSS escapes, scripts, HTML, overlays or generated text. Avoid @font-face, @namespace, @document and the functions url(), src(), image(), image-set(), cross-fade(), paint() and element().</pre>
                        </details>
                        <label>Theme name<input type="text" maxlength="60" autocomplete="off"></label>
                        <label>CSS<textarea rows="10" spellcheck="false" autocapitalize="off" autocomplete="off"
                            maxlength="65536" placeholder="body { font-family: system-ui, sans-serif; }"></textarea></label>
                        <label class="plus-settings-toggle">Use this theme<input type="checkbox" role="switch"></label>
                        <div class="plus-theme-actions">
                            <button type="button" data-action="save">Save theme</button>
                            <button type="button" data-action="export">Export CSS</button>
                            <button type="button" data-action="delete">Delete</button>
                        </div>
                        <details class="plus-theme-publish">
                            <summary>Share this theme</summary>
                            <p>Anyone can read the name and CSS in the editor above. Remove personal details and only share work you can publish.</p>
                            <img width="160" height="52" alt="Five-digit code. Play the audio below to hear it.">
                            <audio controls aria-label="Listen to the code"></audio>
                            <label>Enter the five digits<input type="text" inputmode="numeric" autocomplete="off" maxlength="5"></label>
                            <div class="plus-theme-actions">
                                <button type="button" data-action="publish" disabled>Publish to catalog</button>
                                <button type="button" data-action="code">New code</button>
                            </div>
                            <output role="status"></output>
                        </details>
                    </div>
                    <output class="plus-theme-status" role="status"></output>
                    <small>Saved in this browser. <a href="/settings?sisedu-plus=1&amp;themes=off" data-sveltekit-reload>Open settings without themes</a></small>
                </div>
            </details>
            <section class="plus-settings-section" aria-labelledby="plus-editor-settings-heading">
                <h2 id="plus-editor-settings-heading">Editor Settings</h2>
                <label class="plus-settings-toggle">
                    <span>Let the browser’s Back button close the editor</span>
                    <input type="checkbox" role="switch" data-preference="back">
                </label>
                <label class="plus-settings-toggle">
                    <span>Warn me before I leave with unsaved changes</span>
                    <input type="checkbox" role="switch" data-preference="warnings">
                </label>
                <label class="plus-settings-toggle">
                    <span>Show Games in Editor Settings</span>
                    <input type="checkbox" role="switch" id="plus-editor-games-toggle" data-preference="editor-games">
                </label>
            </section>
            <details class="plus-feedback plus-settings-section">
                <summary>Send feedback</summary>
                <form>
                    <label>Feedback type
                        <select name="kind"><option>Issue</option><option>Suggestion</option></select>
                    </label>
                    <label>Describe the problem or your suggestion
                        <textarea name="text" rows="4" maxlength="1500" required aria-describedby="feedback-privacy"></textarea>
                    </label>
                    <small id="feedback-privacy">We may save your feedback in a private Google Sheet. Leave out names, passwords and student details.</small>
                    <button type="submit">Send feedback</button>
                    <span role="status"></span>
                </form>
            </details>
            <div class="plus-developer-link">
                <a href="#plus-developer-options" aria-expanded="false" aria-controls="plus-developer-options">Developer options</a>
            </div>
            <section id="plus-developer-options" class="plus-settings-section" aria-labelledby="plus-developer-title" hidden>
                <div class="plus-developer-heading">
                    <h2 id="plus-developer-title" tabindex="-1">Developer options</h2>
                    <button type="button" id="plus-mask-all">Hide all names</button>
                </div>
                <p>Hide recognized names in this browser. Check messages, files, images and form fields before sharing your screen.</p>
                <label class="plus-settings-toggle">Hide my name<input type="checkbox" role="switch" data-mask="self"></label>
                <label class="plus-settings-toggle">Hide other people’s names<input type="checkbox" role="switch" data-mask="people"></label>
                <label class="plus-settings-toggle">Hide class names and codes<input type="checkbox" role="switch" data-mask="classes"></label>
                <label class="plus-settings-toggle">Hide teacher names<input type="checkbox" role="switch" data-mask="teachers"></label>
                <label class="plus-settings-toggle">Profile picture passthrough<input type="checkbox" role="switch" id="plus-picture-passthrough" aria-describedby="plus-passthrough-help"></label>
                <p id="plus-passthrough-help">Show profile pictures even when names are hidden. People may still recognize faces. Initials stay hidden.</p>
                <output role="status"></output>
            </section>`;
        preferences.privacy?.mount(panel);
        preferences.mountPicture?.(panel.querySelector(".plus-picture"));
        preferences.themes?.mount(panel.querySelector(".plus-themes"));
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
