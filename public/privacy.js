(() => {
    const key = "sisedu-plus:privacy";
    const categories = ["self", "people", "classes", "teachers"];
    const aliases = new Map();
    const counts = { people: 0, classes: 0, teachers: 0 };
    const labels = { people: "Anonymous", classes: "Class", teachers: "Anonymous teacher" };
    const edits = new WeakMap();
    const attributes = ["aria-label", "title", "alt"];
    const ignored = ".plus-settings-panel, script, style, noscript, textarea, input, [contenteditable], option:not([value])";
    let passthrough = false;
    let hidden = read();
    let panel;
    let running = false;

    function read() {
        passthrough = false;
        try {
            const saved = JSON.parse(localStorage.getItem(key));
            if (Array.isArray(saved)) {
                passthrough = saved.includes("pictures");
                return new Set(categories.filter(name => saved.includes(name)));
            }
        } catch {
            // Storage may be unavailable.
        }
        return new Set();
    }

    // Keep original strings in memory only. If the portal updates a reused
    // node, the new value replaces the previous original.
    function original(node) {
        const edit = edits.get(node);
        return edit && node.nodeValue === edit.masked ? edit.source : node.nodeValue;
    }

    function replace(node, source, masked) {
        if (source === masked) edits.delete(node);
        else edits.set(node, { source, masked });
        if (node.nodeValue !== masked) node.nodeValue = masked;
    }

    function normalize(value) {
        return value.trim().replace(/\s+/g, " ").toLowerCase();
    }

    function alias(kind, name) {
        if (kind === "self") return "Anonymous (you)";
        const id = kind + ":" + normalize(name);
        if (!aliases.has(id)) aliases.set(id, labels[kind] + " " + ++counts[kind]);
        return aliases.get(id);
    }

    function maskPage() {
        observer.disconnect();
        const fields = new Map();
        const known = new Map();
        const own = new Set();
        const avatars = new Set();
        const body = document.body;
        if (!body) return;
        function mark(node, kind, value = original(node).trim()) {
            if (!value || /^(?:TBA|Unknown|Assigned HRT|School Admin|You|[-–—])$/i.test(value)) return;
            const id = normalize(value);
            if (kind === "self") own.add(id);
            if (own.has(id) && kind !== "classes") kind = "self";
            fields.set(node, { kind, value });
            if (hidden.has(kind) && value.length >= 3) known.set(id, alias(kind, value));
            return kind;
        }
        function field(element, kind) {
            if (!element || element.closest(ignored)) return;
            for (const node of element.childNodes) {
                if (node.nodeType === Node.TEXT_NODE && node.data.trim()) {
                    kind = fields.get(node)?.kind || mark(node, kind) || kind;
                }
            }
            return kind;
        }
        function group(selector, kind) {
            for (const element of body.querySelectorAll(selector)) field(element, kind);
        }
        function hideAvatar(element, kind) {
            if (element && hidden.has(kind)) avatars.add(element);
        }

        const nodes = [];
        const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
        while (walker.nextNode()) {
            const node = walker.currentNode;
            if (!node.data.trim() || node.parentElement.closest(ignored)) continue;
            nodes.push(node);
            if (!hidden.size || node.parentElement.closest(".discussion")) continue;
            const text = original(node).trim();
            const label = /^(Welcome,|HRT:|Teacher:|Class(?: Code| Name)?:)\s+(.+)$/i.exec(text);
            if (label) {
                const kind = /^welcome/i.test(label[1]) ? "self" : /^class/i.test(label[1]) ? "classes" : "teachers";
                mark(node, kind, label[2]);
            }
        }

        if (hidden.size) {
            group(".sidebar__user-name, #portal-account-menu > div:first-child > p:first-child, .profile-name, [data-current-user-name]", "self");
            for (const element of body.querySelectorAll('[aria-controls="portal-account-menu"] .profile-initials + span')) {
                // A shortened first name should only change in the account button.
                for (const node of element.childNodes) {
                    if (node.nodeType === Node.TEXT_NODE) fields.set(node, { kind: "self", value: original(node).trim() });
                }
            }
            for (const avatar of body.querySelectorAll(".profile-initials, .sidebar__user-avatar, .discussion form > span.rounded-full")) {
                hideAvatar(avatar, "self");
            }
            group(".teacher-name, [data-teacher-name], .lesson-teacher, .period-card-meta > span:nth-child(2), .next-counselor", "teachers");
            group(".class-name, .class-code, [data-class-name], .student-timetable-page .school-heading h1", "classes");
            group(".student-name, .author-name, [data-student-name], [data-author-name], .mb-1.flex > span.text-indigo-700.capitalize", "people");
            group(".announcement-card .card-meta .author-avatar + div > strong, article > header span.inline-flex:has(+ time)", "teachers");
            if (location.pathname.startsWith("/student/classroom")) {
                group(".flex.items-center.text-sm.text-gray-600 > span.truncate", "teachers");
                group("button > span.flex.flex-col.items-center > span.text-xs.opacity-75", "classes");
            }
            group(".student-classroom-sidebar button > span.min-w-0 > span.block.truncate.opacity-75", "classes");
            if (location.pathname === "/student/timeline") {
                group("div.flex.min-w-0.items-center.gap-2 > svg.h-4.w-4 + span.truncate", "teachers");
            }
            for (const label of body.querySelectorAll("span.font-medium, dt, th")) {
                const text = label.textContent.trim().replace(/:$/, "");
                const kind = /^(Teacher|Class Teacher|Homeroom Teacher)$/.test(text) ? "teachers" :
                    /^(Class|Class Code|Class Name)$/.test(text) ? "classes" : null;
                if (!kind) continue;
                if (label.matches("span") && label.parentElement.matches("span")) field(label.parentElement, kind);
                else if (label.nextElementSibling?.matches("dd, td")) field(label.nextElementSibling, kind);
            }
            for (const row of body.querySelectorAll('.discussion [id^="comment-"]')) {
                const header = row.querySelector(":scope > div > header");
                if (!header) continue;
                const avatar = row.querySelector(":scope > span.rounded-full");
                const teacher = Array.from(header.querySelectorAll("span")).some(tag => tag.textContent.trim() === "Teacher");
                const role = avatar?.classList.contains("plus-own-picture") ? "self" : teacher ? "teachers" : "people";
                hideAvatar(avatar, field(header.querySelector("strong"), role));
            }
            for (const avatar of body.querySelectorAll(".announcement-card .author-avatar")) hideAvatar(avatar, "teachers");
        }

        for (const avatar of body.querySelectorAll("[data-plus-masked-avatar]")) {
            if (!avatars.has(avatar)) avatar.removeAttribute("data-plus-masked-avatar");
        }
        for (const avatar of avatars) avatar.toggleAttribute("data-plus-masked-avatar", true);

        for (const el of body.querySelectorAll("[aria-label], [title], [alt]")) {
            if (el.closest(ignored)) continue;
            for (const key of attributes) {
                const attr = el.getAttributeNode(key);
                if (attr) nodes.push(attr);
            }
        }

        // Replace repeated names in prose and tooltips without matching parts of words.
        const names = [...known.keys()].sort((a, b) => b.length - a.length)
            .map(name => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replaceAll(" ", "\\s+"));
        const pattern = names.length ? new RegExp("(?<![\\p{L}\\p{N}])(?:" + names.join("|") + ")(?![\\p{L}\\p{N}])", "giu") : null;
        for (const node of nodes) {
            const source = original(node);
            const entry = fields.get(node);
            let masked = source;
            if (entry && hidden.has(entry.kind) && entry.value) {
                masked = source.replace(entry.value, alias(entry.kind, entry.value));
            } else if (!entry && pattern) {
                masked = source.replace(pattern, match => known.get(normalize(match)) ?? match);
            }
            replace(node, source, masked);
        }
        running = hidden.size > 0;
        if (running) observer.observe(body, {
            subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: attributes,
        });
    }

    const observer = new MutationObserver(maskPage);

    function refresh() {
        document.documentElement.classList.toggle("plus-picture-passthrough", passthrough);
        if (panel?.isConnected) {
            panel.querySelector("#plus-picture-passthrough").checked = passthrough;
            for (const input of panel.querySelectorAll("[data-mask]")) input.checked = hidden.has(input.dataset.mask);
            panel.querySelector("button").textContent = hidden.size === categories.length ? "Show all names" : "Hide all names";
        }
        if (running || hidden.size) maskPage();
    }

    function save() {
        try {
            localStorage.setItem(key, JSON.stringify(passthrough ? [...hidden, "pictures"] : [...hidden]));
            panel.querySelector("output").textContent = "";
        } catch {
            panel.querySelector("output").textContent = "These settings only apply to this page.";
        }
        refresh();
    }

    function mount(settings) {
        panel = settings.querySelector("#plus-developer-options");
        const link = settings.querySelector(".plus-developer-link a");
        link.onclick = event => {
            event.preventDefault();
            panel.hidden = !panel.hidden;
            link.setAttribute("aria-expanded", String(!panel.hidden));
            if (!panel.hidden) {
                panel.querySelector("h2").focus({ preventScroll: true });
                panel.scrollIntoView({ block: "nearest" });
            }
        };
        panel.onchange = event => {
            if (event.target.id === "plus-picture-passthrough") {
                passthrough = event.target.checked;
                save();
                return;
            }
            const kind = event.target.dataset.mask;
            if (!categories.includes(kind)) return;
            if (event.target.checked) hidden.add(kind);
            else hidden.delete(kind);
            save();
        };
        panel.querySelector("button").onclick = () => {
            hidden = new Set(hidden.size === categories.length ? [] : categories);
            save();
        };
        queueMicrotask(refresh);
    }

    window.siseduPlus.privacy = { mount };
    window.addEventListener("storage", event => {
        if (event.key === key || event.key === null) {
            hidden = read();
            refresh();
        }
    });
    window.addEventListener("pageshow", refresh);
    refresh();
})();
