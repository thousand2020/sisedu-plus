// Local styles for the portal and catalog. Each theme gets its own stylesheet
// so an unfinished rule cannot consume the next file.
(() => {
    const key = "sisedu-plus:themes";
    const limit = 65536;
    const safeMode = new URLSearchParams(location.search).get("themes") === "off";
    // Keep the original CSS for exact matching when upgrading saved built-ins.
    const mint = `/* Mint · change these colours to make your own theme */
:root.plus-dark {
    --plus-accent: #5eead4;
    --plus-page: #102522;
    --plus-surface: #193531;
    --plus-raised: #24504a;
    --plus-line: #48756d;
    --background: var(--plus-page);
    --surface: var(--plus-surface);
    --border: var(--plus-line);
    --peach: var(--plus-raised);
}

.plus-settings-section, .catalog {
    border-top: 4px solid #14b8a6 !important;
}`;
    const violet = `:root.plus-dark {
    --plus-page: #171326;
    --plus-surface: #28203c;
    --plus-accent: #d6bcff;
}

#game-results button, .plus-settings-section {
    border-radius: 1rem;
    border-color: #9773c9 !important;
}`;
    // Accent-only presets leave the portal's base palette and status colors alone.
    function accentTheme(name, solid, light, dark, tint, shade) {
        return {
            name,
            description: "Change orange accents to " + name.toLowerCase() + " in light and dark mode.",
            css: `/* @name ${name} */
:root:not(.plus-dark) {
    --plus-accent-text: ${light};
    --plus-highlight: ${tint};
}

:root.plus-dark {
    --plus-accent-text: ${dark};
    --plus-highlight: ${shade};
}

html:root {
    --plus-solid: ${solid};
    --plus-highlight-line: color-mix(in srgb, var(--plus-accent-text) 45%, var(--plus-highlight));
    --color-orange-50: var(--plus-highlight);
    --color-orange-100: color-mix(in srgb, var(--plus-highlight) 90%, var(--plus-accent-text));
    --color-orange-200: var(--plus-highlight-line);
    --color-orange-300: ${dark};
    --color-orange-400: var(--plus-solid);
    --color-orange-500: var(--plus-solid);
    --color-orange-600: var(--plus-solid);
    --color-orange-700: ${light};
    --color-orange-800: ${light};
    --color-orange-900: ${light};
    --color-orange-950: ${shade};
}

html:root:has(#game-section.catalog) {
    --peach: var(--plus-highlight);
    --border: var(--plus-highlight-line);
}

html:root :is(.sidebar .nav-item--active, .sidebar .nav-subitem--active, .semester-badge,
    .term-control, .profile-initials, .plus-settings-link[aria-current], .plus-settings-link:hover) {
    background: var(--plus-highlight) !important;
    border-color: var(--plus-highlight-line) !important;
    color: var(--plus-accent-text) !important;
}

html:root :is(.navbar-context [aria-current], .plus-settings-back:hover, .plus-theme-editor a,
    .text-orange-400, .text-orange-500, .text-orange-600, .text-orange-700, .text-orange-800, .text-orange-900) {
    color: var(--plus-accent-text) !important;
}

html:root :is(.sidebar__user-avatar, .plus-settings-toggle input:checked,
    .plus-theme-actions [data-action="save"], .bg-orange-400, .bg-orange-500, .bg-orange-600) {
    background: var(--plus-solid) !important;
    color: white !important;
}

.plus-scale input, .plus-picture input[type="range"] {
    accent-color: var(--plus-solid);
}

#back-to-sisedu, .catalog a {
    color: var(--plus-accent-text);
}

.catalog :focus-visible {
    outline-color: var(--plus-accent-text);
}`,
        };
    }
    const accents = [
        accentTheme("Blue", "#1d4ed8", "#1e40af", "#93c5fd", "#dbeafe", "#193459"),
        accentTheme("Green", "#15803d", "#166534", "#86efac", "#dcfce7", "#143e2a"),
        accentTheme("Red", "#b91c1c", "#991b1b", "#fca5a5", "#fee2e2", "#492429"),
    ];
    const accentKey = key + ":accents";
    const isAccent = theme => accents.some(item => item.css === theme.css);

    const included = [
        {
            name: "Mint", description: "Teal borders and soft green backgrounds.", previous: mint,
            css: mint + `

:root:not(.plus-dark) {
    --plus-page: #e0f5ef;
    --plus-surface: #f5fffb;
    --plus-raised: #cbefe4;
    --plus-line: #84bdb0;
    --plus-accent: #096759;
}`,
        },
        {
            name: "Violet", description: "Purple outlines and lavender backgrounds.", previous: violet,
            css: violet + `

:root:not(.plus-dark) {
    --plus-page: #eee8fc;
    --plus-surface: #fcfaff;
    --plus-raised: #e4daf9;
    --plus-line: #baaadf;
    --plus-accent: #64409b;
}

:root.plus-dark {
    --plus-raised: #392d54;
    --plus-line: #695587;
}`,
        },
        { name: "Square corners", description: "Straight edges on settings panels and game cards.", css: `.plus-settings-section, .catalog, #game-results button, .plus-settings-card {
    border-radius: 0 !important;
}` },
        ...accents,
    ];
    let sheets = [];
    let editor;

    function read() {
        try {
            const themes = JSON.parse(localStorage.getItem(key));
            if (themes === null) return included.map(({ name, css }) => ({ name, css, enabled: false }));
            if (Array.isArray(themes)) {
                const saved = themes.filter(theme => typeof theme?.name === "string" && theme.name.length <= 60 &&
                    typeof theme.css === "string" && theme.css.length <= limit && typeof theme.enabled === "boolean").map(theme => {
                    const upgrade = included.find(item => item.name === theme.name && item.previous === theme.css);
                    return upgrade ? { ...theme, css: upgrade.css } : theme;
                });
                // Add new presets once, respecting later edits and deletions.
                if (!localStorage.getItem(accentKey)) {
                    for (const { name, css } of accents) {
                        if (!saved.some(theme => theme.name === name)) saved.push({ name, css, enabled: false });
                    }
                }
                return saved;
            }
        } catch {
            // The portal still works when storage is blocked or corrupt.
        }
        return [];
    }

    function themeName(text) {
        const header = text.match(/^\s*\/\*([\s\S]*?)\*\//)?.[1];
        return header?.match(/^\s*\*?\s*@name[ \t]+(.+)$/mi)?.[1].trim().slice(0, 60);
    }

    function compile(css) {
        if (css.length > limit) throw new Error("Use at most 65,536 characters per theme.");
        // Check the original source before parsing, including custom property
        // values. Reject escapes so they can't disguise a resource function.
        if (/\\|@(?:import|font-face|namespace|document)|(?:url|src|image|image-set|cross-fade|paint|element)\s*\(/i.test(css)) {
            throw new Error("Remove imports, external resources and CSS escapes. Use local CSS only.");
        }
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(css);
        if (!sheet.cssRules.length) throw new Error("Add a CSS rule before saving.");
        return sheet;
    }

    // Compute contrast only when the palette changes. Keep the saved CSS intact.
    if (!window.siseduPlus || !("adoptedStyleSheets" in document)) return;
    const contrast = new CSSStyleSheet();
    let hasPalette = false;

    function updatePalette() {
        const root = document.documentElement;
        contrast.replaceSync("");
        root.classList.remove("plus-palette", "plus-custom");
        if (!hasPalette) return;
        const style = getComputedStyle(root);
        const value = name => style.getPropertyValue("--plus-" + name).trim();
        if (!root.classList.contains("plus-dark")) {
            if (!["page", "surface", "raised", "ink", "muted", "line", "accent"].some(value)) return;
            root.classList.add("plus-palette");
        }
        root.classList.add("plus-custom");

        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 1;
        const context = canvas.getContext("2d", { willReadFrequently: true });
        if (!context) return;
        function luminance(color) {
            if (!color || !CSS.supports("color", color)) return null;
            context.clearRect(0, 0, 1, 1);
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
            const pixel = context.getImageData(0, 0, 1, 1).data;
            if (pixel[3] !== 255) return null;
            const [r, g, b] = Array.from(pixel.slice(0, 3), channel => {
                const c = channel / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        }

        const background = luminance(value("surface") || value("page"));
        if (background === null) return;
        const readable = light => light > 0.179 ? "#111827" : "#f8fafc";
        const rules = [];
        for (const token of ["ink", "muted", "accent"]) {
            const foreground = luminance(value(token));
            if (foreground === null) continue;
            const ratio = (Math.max(background, foreground) + 0.05) / (Math.min(background, foreground) + 0.05);
            if (ratio < 4.5) {
                const target = token === "accent" ? "accent-text" : token;
                rules.push("--plus-" + target + ": " + readable(background) + " !important");
            }
        }
        const accent = luminance(value("accent"));
        if (accent !== null) rules.push("--plus-on-accent: " + readable(accent));
        contrast.replaceSync(":root.plus-custom { " + rules.join(";") + " }");
    }

    function apply(themes) {
        const keep = document.adoptedStyleSheets.filter(sheet => sheet !== contrast && !sheets.includes(sheet));
        hasPalette = false;
        sheets = [];
        if (!safeMode && !/(?:^|\/)(?:login|[^/]*password[^/]*)(?:\/|$)/i.test(location.pathname)) {
            for (const theme of themes) {
                if (!theme.enabled) continue;
                try {
                    sheets.push(compile(theme.css));
                    hasPalette ||= /--plus-(?:page|surface|raised|ink|muted|line|accent)\s*:/.test(theme.css);
                } catch {
                    // Skip a damaged theme without disabling the others.
                }
            }
        }
        document.adoptedStyleSheets = keep.concat(sheets, contrast);
        updatePalette();
    }

    function refresh() {
        if (!editor?.panel.isConnected) editor = null;
        apply(read());
    }

    function themeInfo(theme) {
        const builtIn = included.find(item => item.name === theme.name && item.css === theme.css);
        if (builtIn) return { source: "builtin", author: "Sisedu Plus", description: builtIn.description };
        const header = theme.css.match(/^\s*\/\*([\s\S]*?)\*\//)?.[1] || "";
        return {
            source: theme.catalogId ? "community" : "local",
            author: header.match(/^\s*\*?\s*@author[ \t]+(.+)$/mi)?.[1].trim().slice(0, 80),
            description: header.match(/^\s*\*?\s*@description[ \t]+(.+)$/mi)?.[1].trim().slice(0, 240),
        };
    }

    function mount(panel) {
        panel.hidden = false;
        panel.open = true;
        const find = selector => panel.querySelector(selector);
        const action = name => find('[data-action="' + name + '"]');
        const home = find(".plus-theme-home");
        const edit = find(".plus-theme-edit");
        const grid = find(".plus-theme-grid");
        const search = find(".plus-theme-filters input");
        const filter = find(".plus-theme-filters select");
        const name = find('[type="text"]');
        const css = find("textarea");
        const prompt = find(".plus-theme-prompt");
        const promptStatus = prompt.querySelector("output");
        const enabled = edit.querySelector('[type="checkbox"]');
        const file = find('[type="file"]');
        const status = find(".plus-theme-status");
        let themes = read();
        let index = -1;
        let catalogId;
        let dirty = false;

        function render() {
            const total = themes.filter(item => item.enabled).length;
            find(".plus-theme-count").textContent = themes.length + " installed · " + total + " enabled";
            action("disable").hidden = !total;
            grid.replaceChildren();
            const query = search.value.trim().toLowerCase();
            themes.forEach((theme, i) => {
                const info = themeInfo(theme);
                const matches = ["all", theme.enabled ? "on" : "off", info.source];
                if (!matches.includes(filter.value) ||
                    ![theme.name, info.author, info.description].join(" ").toLowerCase().includes(query)) return;
                const card = document.createElement("article");
                card.className = "plus-theme-card";
                card.innerHTML = `
                    <div class="plus-theme-title"><strong></strong><small></small></div>
                    <button type="button" class="plus-theme-gear">
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                            stroke-width="2" stroke-linejoin="round" aria-hidden="true">
                            <path d="M10 2h4l.6 2.4 2.1 1.2 2.4-.7 2 3.5-1.8 1.8v3.6l1.8 1.8-2 3.5-2.4-.7-2.1 1.2L14 22h-4l-.6-2.4-2.1-1.2-2.4.7-2-3.5 1.8-1.8v-3.6L2.9 8.4l2-3.5 2.4.7 2.1-1.2Z"/>
                            <circle cx="12" cy="12" r="3.5"/>
                        </svg>
                    </button>
                    <label class="plus-settings-toggle"><input type="checkbox" role="switch"></label>
                    <p></p><small class="plus-theme-source"></small>`;
                card.querySelector("strong").textContent = theme.name;
                card.querySelector("small").textContent = info.author ? "by " + info.author : "";
                card.querySelector("p").textContent = info.description || "";
                card.querySelector(".plus-theme-source").textContent = {
                    local: "Local", builtin: "Built in", community: "Community",
                }[info.source];
                const gear = card.querySelector("button");
                gear.title = "Edit " + theme.name;
                gear.setAttribute("aria-label", gear.title);
                gear.onclick = () => load(i);
                const toggle = card.querySelector("input");
                toggle.checked = theme.enabled;
                toggle.disabled = safeMode && !theme.enabled;
                toggle.setAttribute("aria-label", theme.name);
                toggle.onchange = () => {
                    const next = themes.slice();
                    next[i] = { ...theme, enabled: toggle.checked };
                    toggle.checked = theme.enabled;
                    try {
                        if (next[i].enabled) compile(theme.css);
                        save(next, theme.name + (next[i].enabled ? " enabled." : " disabled."));
                    } catch (error) {
                        status.textContent = error.message;
                    }
                };
                grid.append(card);
            });
            if (!grid.childElementCount) grid.textContent = themes.length ? "No matching themes." : "Browse the catalog or import a CSS file.";
        }

        function showHome() {
            dirty = false;
            home.hidden = false;
            edit.hidden = true;
            find(".plus-theme-publish").open = false;
            status.textContent = safeMode ? "Themes are off for this visit." : "";
            render();
        }

        function load(position, draft) {
            index = themes[position] ? position : -1;
            const theme = draft || themes[index];
            catalogId = theme.catalogId;
            home.hidden = true;
            edit.hidden = false;
            prompt.open = false;
            promptStatus.textContent = "";
            status.textContent = "";
            name.value = theme.name;
            css.value = theme.css;
            enabled.checked = theme.enabled;
            action("delete").disabled = index < 0;
            dirty = Boolean(draft?.css);
            name.focus();
        }

        function discard() {
            return !dirty || confirm("Discard your unsaved theme changes?");
        }

        function updated() {
            const title = name.value.trim();
            if (!title) throw new Error("Give your theme a name.");
            if (themes.some((theme, i) => i !== index && theme.name === title)) {
                throw new Error("That name is taken. Choose another name.");
            }
            compile(css.value);
            const next = themes.slice();
            const item = { name: title, css: css.value, enabled: enabled.checked };
            if (catalogId) item.catalogId = catalogId;
            next[index < 0 ? themes.length : index] = item;
            return next;
        }

        function save(next, message) {
            const selected = next.find((theme, i) => theme.enabled && isAccent(theme) &&
                (!themes[i]?.enabled || themes[i].css !== theme.css));
            if (selected) {
                next = next.map(theme => theme !== selected && isAccent(theme) ? { ...theme, enabled: false } : theme);
            }
            const active = list => JSON.stringify(list.filter(item => item.enabled).map(item => item.css));
            if (active(next) === active(themes)) return store(next, message);
            if (safeMode) {
                if (next.some(item => item.enabled && !themes.some(old => old.enabled && old.css === item.css))) {
                    status.textContent = "Clear “Use this theme” to save a draft while themes are off.";
                    return;
                }
                return store(next, message);
            }
            window.siseduPlus.confirmDisplay(
                () => apply(next),
                () => {
                    apply(read());
                    store(next, message);
                },
                () => {
                    apply(read());
                    status.textContent = edit.hidden ? "Change reverted." : "Reverted. Your edits are still here.";
                }
            );
        }

        function store(next, message) {
            if (JSON.stringify(read()) !== JSON.stringify(themes)) {
                status.textContent = "Themes changed in another tab. Export your draft and reload before saving.";
                return;
            }
            try {
                localStorage.setItem(key, JSON.stringify(next));
                localStorage.setItem(accentKey, "1");
            } catch {
                status.textContent = "Couldn’t save. Check browser storage or export your CSS.";
                return;
            }
            themes = next;
            if (!edit.hidden) {
                filter.value = "all";
                search.value = "";
            }
            showHome();
            apply(themes);
            status.textContent = message;
        }

        search.oninput = render;
        filter.onchange = render;
        action("back").onclick = () => {
            if (discard()) showHome();
        };
        for (const field of [name, css, enabled]) {
            field.oninput = () => {
                dirty = true;
                status.textContent = "";
            };
        }
        action("new").onclick = () => {
            if (discard()) load(-1, { name: "", css: "", enabled: true });
        };
        action("copy-prompt").onclick = async () => {
            const text = prompt.querySelector("pre");
            try {
                await navigator.clipboard.writeText(text.textContent);
                promptStatus.textContent = "Prompt copied.";
            } catch {
                text.focus();
                window.getSelection().selectAllChildren(text);
                promptStatus.textContent = "Use Copy on the selected prompt.";
            }
        };
        action("paste-css").onclick = async () => {
            const previous = css.value;
            let text;
            try {
                text = await navigator.clipboard.readText();
            } catch {
                promptStatus.textContent = "Paste the reply directly into the CSS field below.";
                css.focus();
                return;
            }
            if (edit.hidden || !prompt.open || previous !== css.value) return;
            const fenced = text.trim().match(/^`{3}(?:css)?\s*\n([\s\S]*?)\n`{3}$/i);
            if (fenced) text = fenced[1];
            try {
                compile(text);
            } catch (error) {
                promptStatus.textContent = error.message;
                return;
            }
            if (previous.trim() && previous !== text && !confirm("Replace the CSS in this draft?")) return;
            css.value = text;
            if (!name.value.trim()) name.value = themeName(text) || "";
            css.dispatchEvent(new Event("input", { bubbles: true }));
            promptStatus.textContent = "CSS pasted. Review it before saving.";
            css.focus();
        };
        action("import").onclick = () => file.click();
        file.onchange = async () => {
            const source = file.files[0];
            file.value = "";
            if (!source || !discard()) return;
            try {
                if (!/\.css$/i.test(source.name) || source.size > limit * 4) {
                    throw new Error("Choose a CSS file with up to 65,536 characters.");
                }
                const text = await source.text();
                if (text.length > limit) throw new Error("This theme exceeds 65,536 characters.");
                const title = themeName(text);
                const filename = source.name.replace(/(?:\.theme)?\.css$/i, "");
                load(-1, { name: (title || filename).slice(0, 60), css: text, enabled: true });
                status.textContent = "Review the CSS before you apply it.";
            } catch (error) {
                status.textContent = error.message;
            }
        };
        action("export").onclick = () => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(new Blob([css.value], { type: "text/css" }));
            link.download = (name.value.trim().replace(/[^\p{L}\p{N} _-]/gu, "_") || "custom") + ".theme.css";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        };
        action("delete").onclick = () => {
            if (index >= 0 && confirm("Delete " + themes[index].name + " and any unsaved edits?")) {
                save(themes.filter((_, i) => i !== index), "Theme deleted.");
            }
        };
        action("disable").onclick = () => {
            if (discard()) save(themes.map(item => ({ ...item, enabled: false })), "All themes are off.");
        };
        action("save").onclick = () => {
            try {
                save(updated(), "Theme saved.");
            } catch (error) {
                status.textContent = error.message;
            }
        };

        function sync() {
            if (dirty) {
                status.textContent = "Themes changed in another tab. Export your draft and reload before saving.";
                return;
            }
            themes = read();
            showHome();
        }
        window.siseduPlus.mountCatalog?.(panel, {
            included,
            draft() {
                compile(css.value);
                if (!name.value.trim()) throw new Error("Give your theme a name.");
                return { name: name.value.trim(), css: css.value };
            },
            review(theme) {
                if (!discard()) return;
                const existing = themes.findIndex(item => item.name === theme.name && item.css === theme.css);
                if (existing >= 0) load(existing);
                else load(-1, { ...theme, enabled: true });
                find(".plus-theme-library").open = false;
                css.focus();
                status.textContent = "Review this draft before applying it.";
            },
        });
        editor = { panel, sync };
        sync();
    }

    window.siseduPlus.themes = { mount, refresh, updatePalette };
    window.addEventListener("storage", event => {
        if (event.key !== key && event.key !== null) return;
        window.siseduPlus.cancelDisplay?.();
        refresh();
        if (editor?.panel.isConnected) editor.sync();
    });
    window.addEventListener("pageshow", refresh);
    refresh();
})();
