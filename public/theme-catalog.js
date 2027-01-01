(() => {
    const endpoint = "/plus/themes";
    const removalKey = id => "sisedu-plus:remove-theme:" + id;

    async function request(data, id) {
        const options = { credentials: "omit", referrerPolicy: "origin", signal: AbortSignal.timeout(15000) };
        if (data) {
            options.method = "POST";
            options.headers = { "Content-Type": "application/json" };
            options.body = JSON.stringify(data);
        }
        const url = id ? endpoint + "?id=" + encodeURIComponent(id) : endpoint;
        const response = await fetch(url, options);
        const result = await response.json().catch(() => null);
        if (!response.ok || !result) throw new Error(result?.error || "Couldn’t reach the catalog. Try again.");
        return result;
    }

    window.siseduPlus.mountCatalog = function (panel, editor) {
        const library = panel.querySelector(".plus-theme-library");
        const list = library.querySelector(".plus-theme-list");
        const search = library.querySelector("input");
        const notice = library.querySelector("output");
        const share = panel.querySelector(".plus-theme-publish");
        const status = share.querySelector("output");
        const answer = share.querySelector("input");
        const action = name => panel.querySelector('[data-action="' + name + '"]');
        const publish = action("publish");
        const newCode = action("code");
        const included = [
            { name: "Mint", css: editor.starter },
            { name: "Violet", css: `:root.plus-dark {
    --plus-page: #171326;
    --plus-surface: #28203c;
    --plus-accent: #d6bcff;
}

#game-results button, .plus-settings-section {
    border-radius: 1rem;
    border-color: #9773c9 !important;
}` },
            { name: "Square corners", css: `.plus-settings-section, .catalog, #game-results button, .plus-settings-card {
    border-radius: 0 !important;
}` },
        ];
        let entries = [];
        let challenge;

        function render() {
            list.replaceChildren();
            for (const theme of [...included, ...entries]) {
                if (!theme.name.toLowerCase().includes(search.value.trim().toLowerCase())) continue;
                const row = document.createElement("div");
                const title = document.createElement("span");
                title.textContent = theme.name;
                const source = document.createElement("small");
                source.textContent = theme.id ? "Community · " + new Date(theme.created).toLocaleDateString() : "Built in";
                title.append(source);
                const review = document.createElement("button");
                review.type = "button";
                review.textContent = "Review CSS";
                review.onclick = async () => {
                    review.disabled = true;
                    try {
                        editor.review(theme.id ? await request(null, theme.id) : theme);
                    } catch (error) {
                        notice.textContent = error.message;
                    } finally {
                        review.disabled = false;
                    }
                };
                row.append(title, review);
                let removal;
                try {
                    if (theme.id) removal = localStorage.getItem(removalKey(theme.id));
                } catch {
                    // Public entries remain readable with storage disabled.
                }
                if (removal) {
                    const remove = document.createElement("button");
                    remove.type = "button";
                    remove.textContent = "Unpublish";
                    remove.onclick = async () => {
                        if (!confirm("Remove " + theme.name + " from the public catalog?")) return;
                        try {
                            await request({ action: "remove", id: theme.id, removal });
                            localStorage.removeItem(removalKey(theme.id));
                            await refresh();
                        } catch (error) {
                            notice.textContent = error.message;
                        }
                    };
                    row.append(remove);
                }
                list.append(row);
            }
            if (!list.childElementCount) list.textContent = "No matching themes.";
        }

        async function refresh() {
            notice.textContent = "Loading shared themes…";
            try {
                entries = await request();
                notice.textContent = "";
            } catch {
                notice.textContent = "Couldn’t load shared themes. Try refreshing the catalog.";
            }
            render();
        }

        async function code(message = "") {
            if (newCode.disabled) return;
            challenge = null;
            answer.value = "";
            publish.disabled = newCode.disabled = true;
            const image = share.querySelector("img");
            const audio = share.querySelector("audio");
            image.removeAttribute("src");
            audio.removeAttribute("src");
            status.textContent = "Getting a code…";
            try {
                const result = await request({ action: "challenge" });
                challenge = result.id;
                image.src = "data:image/bmp;base64," + result.image;
                audio.src = "data:audio/wav;base64," + result.audio;
                publish.disabled = false;
                status.textContent = message || "This code expires in three minutes.";
            } catch (error) {
                status.textContent = [message, error.message].filter(Boolean).join(" ");
            } finally {
                newCode.disabled = false;
            }
        }

        publish.onclick = async () => {
            if (!challenge || !/^\d{5}$/.test(answer.value)) {
                status.textContent = "Enter all five digits.";
                return;
            }
            let draft;
            try {
                draft = editor.draft();
            } catch (error) {
                status.textContent = error.message;
                return;
            }
            publish.disabled = newCode.disabled = true;
            status.textContent = "Publishing…";
            try {
                const item = await request({ action: "publish", ...draft, challenge, answer: answer.value });
                challenge = null;
                answer.value = "";
                share.querySelector("img").removeAttribute("src");
                share.querySelector("audio").removeAttribute("src");
                try {
                    localStorage.setItem(removalKey(item.id), item.removal);
                    status.textContent = "Published. You can unpublish from the catalog in this browser.";
                } catch {
                    status.textContent = "Published, but this browser couldn’t save the key to unpublish it.";
                }
                newCode.disabled = false;
                if (library.open) await refresh();
            } catch (error) {
                newCode.disabled = false;
                await code(error.message);
            }
        };

        library.ontoggle = () => {
            if (library.open) refresh();
        };
        search.oninput = render;
        action("reload").onclick = refresh;
        share.ontoggle = () => {
            if (share.open && !challenge) code();
        };
        newCode.onclick = () => code();
        render();
    };
})();
