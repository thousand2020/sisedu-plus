//hide googlelogin
const hide = () =>
document.querySelectorAll("button, a").forEach((el) => {
    if (/google/i.test(el.textContent)) el.style.display = "none";
});
new MutationObserver(hide).observe(document.documentElement, { childList: true, subtree: true });
hide();

const editorRoute = /^\/student\/classroom\/[^/]+\/[^/]+\/[^/]+\/editor\/?$/;
const settingsNavigation = ".settings-shell .settings-body > .navigation > nav[aria-label=\"Settings categories\"]";

function closeEditorGames() {
    document.querySelectorAll(".plus-editor-games-frame").forEach((frame) => frame.remove());
    document.querySelectorAll(".plus-editor-games-option[aria-current]").forEach((button) => {
        button.classList.remove("current");
        button.removeAttribute("aria-current");
    });
}

function addEditorGamesOption() {
    if (!editorRoute.test(location.pathname)) {
        closeEditorGames();
        document.querySelectorAll(".plus-editor-games-option").forEach((button) => button.remove());
        return;
    }

    document.querySelectorAll(".plus-editor-games-frame").forEach((frame) => {
        if (!frame.parentElement.querySelector(".plus-editor-games-option")) frame.remove();
    });

    document.querySelectorAll(settingsNavigation).forEach((nav) => {
        if (nav.querySelector(".plus-editor-games-option")) return;

        const button = document.createElement("button");
        button.type = "button";
        button.className = (nav.querySelector(".nav-item")?.className || "nav-item")
            .split(/\s+/).filter((name) => name !== "current").join(" ");
        button.classList.add("plus-editor-games-option");

        const label = document.createElement("strong");
        label.textContent = "Games";
        const labelContainer = document.createElement("span");
        labelContainer.append(label);
        button.append(labelContainer);

        button.addEventListener("click", () => {
            if (!editorRoute.test(location.pathname)) return;
            const detail = nav.closest(".settings-body").querySelector(":scope > .detail");
            if (!detail || detail.parentElement.querySelector(".plus-editor-games-frame")) return;

            const frame = document.createElement("iframe");
            frame.className = "plus-editor-games-frame";
            frame.title = "Games";
            frame.src = "/games";
            frame.allow = "autoplay; fullscreen";
            detail.after(frame);
            button.classList.add("current");
            button.setAttribute("aria-current", "page");
        });

        nav.append(button);
    });
}

document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest('.settings-shell nav[aria-label="Settings categories"] button:not(.plus-editor-games-option), .settings-shell .header-actions button')) {
        closeEditorGames();
    }
}, true);
document.addEventListener("input", (event) => {
    if (event.target instanceof Element && event.target.matches('.settings-shell .navigation input[type="search"]')) {
        closeEditorGames();
    }
});
window.addEventListener("popstate", addEditorGamesOption);
new MutationObserver(addEditorGamesOption).observe(document.documentElement, { childList: true, subtree: true });
addEditorGamesOption();
