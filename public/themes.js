// Local styles for the portal and catalog. Each theme gets its own stylesheet
// so an unfinished rule cannot consume the next file.
(() => {
    const key = "sisedu-plus:themes";
    const limit = 65536;
    const safeMode = new URLSearchParams(location.search).get("themes") === "off";
    const starter = `/* Mint · change these colours to make your own theme */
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
    let sheets = [];
    let editor;

    function read() {
        try {
            const themes = JSON.parse(localStorage.getItem(key));
            if (Array.isArray(themes)) {
                return themes.filter(theme => typeof theme?.name === "string" && theme.name.length <= 60 &&
                    typeof theme.css === "string" && theme.css.length <= limit && typeof theme.enabled === "boolean");
            }
        } catch {
            // The portal still works when storage is blocked or corrupt.
        }
        return [];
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

    function apply(themes) {
        const keep = document.adoptedStyleSheets.filter(sheet => !sheets.includes(sheet));
        sheets = [];
        if (!safeMode && !/(?:^|\/)(?:login|[^/]*password[^/]*)(?:\/|$)/i.test(location.pathname)) {
            for (const theme of themes) {
                if (!theme.enabled) continue;
                try {
                    sheets.push(compile(theme.css));
                } catch {
                    // Skip a damaged theme without disabling the others.
                }
            }
        }
        document.adoptedStyleSheets = keep.concat(sheets);
    }

    function refresh() {
        if (!editor?.panel.isConnected) editor = null;
        apply(read());
    }

    function mount(panel) {
        panel.hidden = false;
        panel.open = safeMode;
        const find = selector => panel.querySelector(selector);
        const action = name => find('[data-action="' + name + '"]');
        const select = find("select");
        const name = find('[type="text"]');
        const css = find("textarea");
        const enabled = find('[type="checkbox"]');
        const file = find('[type="file"]');
        const status = find(".plus-theme-status");
        let themes = read();
        let index;
        let dirty = false;

        function load(position, draft) {
            index = themes[position] ? position : -1;
            const theme = draft || themes[index] || { name: "Mint", css: starter, enabled: true };
            select.replaceChildren();
            if (index < 0) select.add(new Option(draft ? "Unsaved theme" : "Mint · example", "-1"));
            themes.forEach((item, i) => select.add(new Option(item.name + (item.enabled ? " · on" : " · off"), i)));
            select.value = String(index);
            name.value = theme.name;
            css.value = theme.css;
            enabled.checked = theme.enabled;
            action("delete").disabled = index < 0;
            action("disable").disabled = !themes.some(item => item.enabled);
            dirty = Boolean(draft?.css);
            status.textContent = safeMode ? "Themes are off for this visit. Reload without themes=off to see changes." : "";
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
            next[index < 0 ? themes.length : index] = { name: title, css: css.value, enabled: enabled.checked };
            return next;
        }

        function save(next, position, message) {
            const active = list => JSON.stringify(list.filter(item => item.enabled).map(item => item.css));
            if (active(next) === active(themes)) return store(next, position, message);
            if (safeMode) {
                if (next.some(item => item.enabled && !themes.some(old => old.enabled && old.css === item.css))) {
                    status.textContent = "Clear “Use this theme” to save a draft while themes are off.";
                    return;
                }
                return store(next, position, message);
            }
            window.siseduPlus.confirmDisplay(
                () => apply(next),
                () => {
                    apply(read());
                    store(next, position, message);
                },
                () => {
                    apply(read());
                    status.textContent = "Reverted. Your edits are still here.";
                }
            );
        }

        function store(next, position, message) {
            if (JSON.stringify(read()) !== JSON.stringify(themes)) {
                status.textContent = "Themes changed in another tab. Export your draft and reload before saving.";
                return;
            }
            try {
                localStorage.setItem(key, JSON.stringify(next));
            } catch {
                status.textContent = "Couldn’t save. Check browser storage or export your CSS.";
                return;
            }
            themes = next;
            load(position);
            apply(themes);
            status.textContent = message;
        }

        select.onchange = () => {
            if (discard()) load(Number(select.value));
            else select.value = String(index);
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
                const header = text.match(/^\s*\/\*([\s\S]*?)\*\//)?.[1];
                const title = header?.match(/^\s*\*?\s*@name[ \t]+(.+)$/mi)?.[1].trim();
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
                save(themes.filter((_, i) => i !== index), 0, "Theme deleted.");
            }
        };
        action("disable").onclick = () => {
            if (discard()) save(themes.map(item => ({ ...item, enabled: false })), index, "All themes are off.");
        };
        action("save").onclick = () => {
            try {
                save(updated(), index < 0 ? themes.length : index, "Theme saved.");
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
            load(themes.length ? 0 : -1);
        }
        window.siseduPlus.mountCatalog?.(panel, {
            starter,
            draft() {
                compile(css.value);
                if (!name.value.trim()) throw new Error("Give your theme a name.");
                return { name: name.value.trim(), css: css.value };
            },
            review(theme) {
                if (!discard()) return;
                load(-1, { name: theme.name, css: theme.css, enabled: true });
                find(".plus-theme-library").open = false;
                css.focus();
                status.textContent = "Review this draft before applying it.";
            },
        });
        editor = { panel, sync };
        sync();
    }

    if (!window.siseduPlus || !("adoptedStyleSheets" in document)) return;
    window.siseduPlus.themes = { mount, refresh };
    window.addEventListener("storage", event => {
        if (event.key !== key && event.key !== null) return;
        window.siseduPlus.cancelDisplay?.();
        refresh();
        if (editor?.panel.isConnected) editor.sync();
    });
    window.addEventListener("pageshow", refresh);
    refresh();
})();
