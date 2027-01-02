// Run a synthetic portal in a temporary Firefox profile. No school account or upstream traffic.
const { spawn } = require("node:child_process");
const { createServer } = require("node:http");
const { WebSocketServer } = require("ws");
const { mkdtempSync, readFileSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { once } = require("node:events");
const { policies } = require("../src/static-node.cjs");
const { patchBody } = require("../src/portal.cjs");

async function exercisePromotion(piece, name) {
    const square = id => document.querySelector(`[data-square="${id}"]`);
    const dialog = document.querySelector("#promotion");
    const choose = async value => {
        if (!dialog.open) throw new Error("Promotion dialog did not open");
        const closed = new Promise(resolve => dialog.addEventListener("close", resolve, { once: true }));
        dialog.querySelector(`button[value="${value}"]`).click();
        if (dialog.open) throw new Error("Promotion button did not close the dialog");
        await closed;
    };
    // Race both pawns up the board, then capture the rook on a8.
    for (const id of "a2 a4 h7 h5 a4 a5 h5 h4 a5 a6 h4 h3 a6 b7 h3 g2 b7 a8".split(" ")) {
        square(id).click();
    }
    await choose("");
    if (square("b7").getAttribute("aria-label") !== "b7, white pawn") throw new Error("Cancel moved the pawn");
    square("a8").click();
    await choose(piece);
    if (square("a8").getAttribute("aria-label") !== "a8, white " + name ||
        !document.querySelector("#status").textContent.startsWith("Black to move")) {
        throw new Error("Failed to promote to " + name);
    }
}

async function exercisePortal(themeFixture, fixtureDigits, privacyFixture) {
    const check = (condition, message) => {
        if (!condition) throw new Error(message);
    };
    const settle = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const visit = async path => {
        history.pushState(null, "", path);
        document.body.append(document.createElement("br"));
        await settle();
    };
    const visible = selector => document.querySelector(selector)?.getClientRects().length > 0;
    await settle();
    check(!visible("#google") && !visible("#divider"), "Login provider still visible");
    check(visible("#password") && visible("#drive") && visible("#other") && visible("a[href='#classroom']"),
        "Unrelated content hidden");
    await visit("/settings?sisedu-plus=1");
    check(document.querySelectorAll(".plus-settings-panel").length === 1, "Missing or duplicate settings");
    const privacyLink = document.querySelector(".plus-developer-link a");
    const options = document.querySelector("#plus-developer-options");
    check(options.hidden && privacyLink, "Developer options should start closed");
    privacyLink.click();
    check(!options.hidden && privacyLink.getAttribute("aria-expanded") === "true", "Missing developer controls");
    const fixture = document.createElement("div");
    fixture.innerHTML = privacyFixture;
    document.body.append(fixture);
    const pick = selector => fixture.querySelector(selector);
    const label = selector => pick(selector).textContent.trim();
    const mask = name => options.querySelector('[data-mask="' + name + '"]').click();
    mask("self");
    check(label(".sidebar__user-name") === "Anonymous (you)" && label("#comment-d strong") === "Anonymous (you)" &&
        label(".profile-initials + span") === "Anonymous (you)" && label("#comment-a strong") === "Alex Sample",
        "Own name masking leaked or affected classmates");
    pick(".sidebar").remove();
    await settle();
    check(label("#comment-d strong") === "Anonymous (you)", "Lost own alias without sidebar");
    mask("people");
    const firstAlias = label("#comment-a strong");
    check(firstAlias.startsWith("Anonymous ") && firstAlias !== label("#comment-b strong") &&
        label(".mention").includes(firstAlias) && pick("#comment-a button").getAttribute("aria-label").includes(firstAlias),
        "Classmate aliases or tooltips were inconsistent");
    check(label("#comment-c strong") === "Oak Teacher", "Classmate masking affected teacher");
    mask("teachers");
    check(label(".lesson-teacher") === label("#comment-c strong") && !label(".class-meta").includes("Oak Teacher"),
        "Teacher alias missing");
    mask("classes");
    check(!label(".mention").includes("Y0 SAMPLE") && label(".lesson-subject") === "Mathematics",
        "Class code was left visible or subject changed");
    check(pick("textarea").value === "Alex Sample" && pick("input").value === "River Sample", "Edited a form value");
    const later = pick("#comment-b strong");
    later.firstChild.data = "ALEX SAMPLE";
    await settle();
    check(later.textContent === firstAlias, "Updated comment missed its alias");
    const all = options.querySelector("#plus-mask-all");
    all.click();
    check(!options.querySelector(":checked") && later.textContent === "ALEX SAMPLE" &&
        label(".mention") === "Alex Sample joined Y0 SAMPLE." && !fixture.querySelector("[data-plus-masked-avatar]"),
        "Disabling masking failed to restore current text");
    all.click();
    check(options.querySelectorAll(":checked").length === 4 && label("#comment-a strong") === firstAlias,
        "Hide all did not enable all switches");
    const passthrough = options.querySelector("#plus-picture-passthrough");
    const maskedAvatar = pick("#comment-a .rounded-full");
    const pictureVisible = () => getComputedStyle(maskedAvatar, "::after").visibility === "visible";
    maskedAvatar.classList.add("plus-comment-picture");
    check(!passthrough.checked && !pictureVisible(), "Picture passthrough should default off");
    passthrough.click();
    check(pictureVisible() && getComputedStyle(maskedAvatar).visibility === "hidden" &&
        label("#comment-a strong") === firstAlias, "Picture passthrough exposed names or initials");
    all.click();
    all.click();
    check(passthrough.checked && pictureVisible() && JSON.parse(localStorage.getItem("sisedu-plus:privacy")).includes("pictures"),
        "Name controls reset picture passthrough");
    passthrough.click();
    check(!pictureVisible() && label("#comment-a strong") === firstAlias, "Picture stayed visible");
    check(!localStorage.getItem("sisedu-plus:privacy").includes("Sample"), "Stored a name");
    all.click();
    privacyLink.click();
    fixture.remove();
    const sample = document.createElement("div");
    sample.innerHTML = themeFixture;
    document.body.append(sample);
    const style = selector => getComputedStyle(sample.querySelector(selector));
    check(style(".lesson").backgroundColor === "rgb(255, 255, 255)", "Light timetable changed");
    check(style(".class-context").backgroundImage.includes("255, 255, 255"), "Light banner changed");
    const dialogRoot = () => document.querySelector("#plus-display-confirm")?.shadowRoot;
    const respond = id => {
        const root = dialogRoot();
        check(root?.querySelector("dialog")?.open, "Missing display confirmation");
        root.getElementById(id).click();
        check(!dialogRoot(), "Display dialog stayed open");
    };
    const picture = document.querySelector(".plus-picture");
    const pictureAction = name => picture.querySelector('[data-picture="' + name + '"]').click();
    const pictureFile = picture.querySelector('[type="file"]');
    const crop = picture.querySelector("canvas");
    const [zoom, horizontal] = picture.querySelectorAll('[type="range"]');
    const selectPicture = async file => {
        const data = new DataTransfer();
        data.items.add(file);
        pictureFile.files = data.files;
        await pictureFile.onchange();
    };
    picture.open = true;
    await settle();
    await selectPicture(new File(["<svg/>"], "invalid.png", { type: "image/png" }));
    check(picture.querySelector("output").textContent.includes("JPEG"), "Accepted invalid picture");
    const stripes = document.createElement("canvas");
    stripes.width = 400;
    stripes.height = 200;
    const paint = stripes.getContext("2d");
    paint.fillStyle = "red";
    paint.fillRect(0, 0, 200, 200);
    paint.fillStyle = "blue";
    paint.fillRect(200, 0, 200, 200);
    const blob = await new Promise(resolve => stripes.toBlob(resolve));
    await selectPicture(new File([blob], "fixture.png", { type: "image/png" }));
    check(visible(".plus-picture canvas"), "Missing crop preview");
    zoom.value = 200;
    zoom.dispatchEvent(new Event("input"));
    horizontal.value = 100;
    horizontal.dispatchEvent(new Event("input"));
    const pixel = () => crop.getContext("2d").getImageData(12, 96, 1, 1).data;
    check(pixel()[2] > 240, "Crop didn't move to the blue half");
    pictureAction("save");
    for (const selector of [".profile-initials", ".sidebar__user-avatar"]) {
        const avatar = getComputedStyle(sample.querySelector(selector), "::after");
        check(avatar.backgroundImage.includes("data:image/jpeg"), "Missing picture on " + selector);
    }
    respond("revert");
    check(!document.documentElement.classList.contains("plus-has-picture"), "Reverted picture persisted");
    pictureAction("save");
    respond("keep");
    const savedPicture = JSON.parse(localStorage.getItem("sisedu-plus:profile-picture"));
    check(savedPicture.x === 100 && savedPicture.zoom === 200, "Picture adjustments lost");
    const thumbnail = new Image();
    thumbnail.src = savedPicture.crop;
    await thumbnail.decode();
    paint.drawImage(thumbnail, 0, 0);
    check(thumbnail.width === 192 && paint.getImageData(12, 96, 1, 1).data[2] > 240, "Wrong avatar crop saved");
    const waitFor = async (predicate, message) => {
        for (let i = 0; i < 100 && !predicate(); i++) await new Promise(resolve => setTimeout(resolve, 40));
        check(predicate(), message);
    };
    const section = document.createElement("section");
    section.className = "discussion";
    section.innerHTML = '<form><span class="rounded-full" aria-hidden="true">AB</span>' +
        '<div><div class="composer"><textarea></textarea></div></div></form>' +
        '<div id="comment-one"><span class="rounded-full" aria-hidden="true">AB</span></div>' +
        '<div id="comment-two"><span class="rounded-full" aria-hidden="true">AB</span></div><div></div>';
    sample.append(section);
    const row = section.lastElementChild;
    const pictures = window.siseduPlus.pictures;
    const localPreview = selector => getComputedStyle(section.querySelector(selector), "::after")
        .backgroundImage.includes("data:image/jpeg");
    check(localPreview("form span"), "Missing local discussion composer picture");
    pictures.discussion(section, "/api/class-announcements/sample/discussion", false, 0, {}, null,
        [{ id: "two", own: false, replies: [{ id: "one", own: true }] }]);
    await settle();
    check(localPreview("#comment-one span") && !localPreview("#comment-two span"), "Wrong local comment picture");
    const confirmShare = window.confirm;
    window.confirm = () => true;
    try {
        await picture.querySelector('[data-picture="share"]').onclick();
    } finally {
        window.confirm = confirmShare;
    }
    pictures.discussion(section, "/api/class-announcements/sample/discussion", false, 0, {}, null, [{ id: "one" }]);
    pictures.chat(row, "11111111-1111-4111-8111-111111111111");
    await waitFor(() => row.classList.contains("plus-chat-picture") &&
        section.querySelector("#comment-one .plus-comment-picture"), "Shared crop missing");
    check(!section.querySelector("#comment-two .plus-comment-picture"), "Matched by initials");
    pictures.chat(row, null);
    check(!row.classList.contains("plus-chat-picture"), "Stale avatar on reused chat row");
    await picture.querySelector('[data-picture="unshare"]').onclick();
    check(picture.querySelector(".plus-picture-sharing").textContent.startsWith("Sharing stopped"), "Unshare failed");
    pictures.discussion(section, "/api/class-announcements/sample/discussion", false, 0, {}, null,
        [{ id: "one", own: true }]);
    await settle();
    check(localPreview("#comment-one span"), "Local picture disappeared after unsharing");
    pictureAction("reset");
    check(pixel()[0] > 240 && zoom.value === "100", "Crop reset failed");
    pictureAction("remove");
    respond("keep");
    check(!localStorage.getItem("sisedu-plus:profile-picture") &&
        !document.documentElement.classList.contains("plus-has-picture"), "Initials not restored");
    check(!localPreview("form span") && !localPreview("#comment-one span"), "Local discussion picture not cleared");
    section.remove();
    picture.open = false;
    const toggleTheme = title => document.querySelector('.plus-theme-card input[aria-label="' + title + '"]').click();
    function checkPalette(dark) {
        for (const [title, lightColor, darkColor] of [
            ["Mint", "rgb(245, 255, 251)", "rgb(25, 53, 49)"],
            ["Violet", "rgb(252, 250, 255)", "rgb(40, 32, 60)"],
        ]) {
            toggleTheme(title);
            for (const selector of [".ca-panel", ".lesson", ".timeline-card"]) {
                check(style(selector).backgroundColor === (dark ? darkColor : lightColor),
                    title + " palette missing on " + selector + " in " + (dark ? "dark" : "light") + " mode");
            }
            check(document.documentElement.classList.contains("plus-dark") === dark, "Theme changed display mode");
            respond("revert");
        }
        const unchanged = [".lesson", ".timeline-card", ".notification-badge", ".sidebar"];
        const backgrounds = unchanged.map(selector => style(selector).backgroundColor);
        for (const [title, light, night, solid] of [
            ["Blue", "rgb(30, 64, 175)", "rgb(147, 197, 253)", "rgb(29, 78, 216)"],
            ["Green", "rgb(22, 101, 52)", "rgb(134, 239, 172)", "rgb(21, 128, 61)"],
            ["Red", "rgb(153, 27, 27)", "rgb(252, 165, 165)", "rgb(185, 28, 28)"],
        ]) {
            toggleTheme(title);
            for (const selector of [".term-control", ".profile-initials", ".nav-item--active"]) {
                check(style(selector).color === (dark ? night : light), title + " accent missing on " + selector);
            }
            check(style(".sidebar__user-avatar").backgroundColor === solid, title + " avatar color missing");
            check(unchanged.every((selector, i) => style(selector).backgroundColor === backgrounds[i]),
                title + " changed a background or notification badge");
            check(!document.documentElement.classList.contains("plus-palette"), title + " enabled a full palette");
            respond("revert");
        }
        toggleTheme("Square corners");
        check(getComputedStyle(document.querySelector(".plus-settings-section")).borderRadius === "0px", "Square corners missing");
        respond("revert");
    }
    checkPalette(false);
    check(style(".lesson").backgroundColor === "rgb(255, 255, 255)", "Light palette didn't revert");
    const scale = document.querySelector("#plus-ui-scale");
    const setScale = value => {
        scale.value = value;
        scale.dispatchEvent(new Event("change"));
    };
    setScale(400);
    check(document.documentElement.style.fontSize === "400%" &&
        getComputedStyle(dialogRoot().querySelector("dialog")).fontSize === "14px", "Dialog scaled with page");
    respond("revert");
    check(scale.value === "100" && !document.documentElement.style.fontSize, "Scale didn't revert");
    setScale(125);
    respond("keep");
    document.querySelector(".plus-scale button").click();
    respond("keep");
    check(localStorage.getItem("sisedu-plus:ui-scale") === "100", "Reset did not persist");
    document.querySelector("[data-preference=dark]").click();
    check(!localStorage.getItem("sisedu-plus:dark"), "Dark mode saved before confirmation");
    check(dialogRoot().getElementById("timer").textContent.includes("15"), "Missing countdown");
    await new Promise(resolve => setTimeout(resolve, 15500));
    check(!dialogRoot() && !document.documentElement.classList.contains("plus-dark"), "Dark mode timed out incorrectly");
    document.querySelector("[data-preference=dark]").click();
    respond("keep");
    check(document.documentElement.classList.contains("plus-dark"), "Dark mode toggle failed");
    for (const selector of [".ca-panel", ".class-context", ".pinned", ".preview-toolbar",
        ".timetable-paper", ".lesson", ".timeline-card"]) {
        const card = style(selector);
        check(card.backgroundColor === "rgb(27, 37, 53)" && card.backgroundImage === "none",
            "Light surface in dark mode " + selector);
        check(card.color === "rgb(237, 242, 249)", "Unreadable text in dark mode " + selector);
    }
    check(style(".timeline").backgroundColor === "rgb(16, 23, 34)", "Light timeline");
    for (const selector of [".empty-cell", ".via-white"]) {
        check(!style(selector).backgroundImage.includes("255, 255, 255"), "White gradient " + selector);
    }
    checkPalette(true);
    for (const selector of [".counseling-page .timetable", ".slot.occupied", '[class~="bg-white/85"]']) {
        check(style(selector).backgroundColor === "rgb(27, 37, 53)", "White panel " + selector);
    }
    for (const selector of [".booking-note", ".bg-gray-300"]) {
        check(style(selector).backgroundColor === "rgb(38, 52, 72)", "Pale badge " + selector);
    }
    check(style(".slot.chosen").backgroundColor !== style(".slot.occupied").backgroundColor, "Missing selection");
    for (const selector of [".slot-info strong", ".counseling-page label"]) {
        check(style(selector).color === "rgb(237, 242, 249)", "Dim label " + selector);
    }
    check(style(".text-amber-950").color === "rgb(255, 203, 119)" &&
        style(".text-amber-950 p").color === "rgb(255, 203, 119)", "Dim report notice");
    check(style(".via-blue-950 p").color === "rgb(219, 234, 254)", "Dim placement description");
    const theme = selector => document.querySelector(".plus-themes " + selector);
    const clickTheme = action => theme('[data-action="' + action + '"]').click();
    const cards = () => [...document.querySelectorAll(".plus-theme-card")];
    const themeSearch = theme(".plus-theme-filters input");
    const filter = theme(".plus-theme-filters select");
    check(cards().length === 6 && !visible(".plus-theme-edit"), "Installed themes should open first");
    const home = theme(".plus-theme-home");
    for (const width of [700, 320, 240]) {
        home.style.width = width + "px";
        await settle();
        const sameRow = cards()[0].offsetTop === cards()[1].offsetTop;
        check(sameRow === (width === 700) && home.scrollWidth <= width + 1, "Card grid overflow at " + width);
    }
    home.style.width = "";
    themeSearch.value = "purple";
    themeSearch.dispatchEvent(new Event("input"));
    check(cards().length === 1 && cards()[0].textContent.includes("Violet"), "Theme search failed");
    themeSearch.value = "";
    themeSearch.dispatchEvent(new Event("input"));
    toggleTheme("Mint");
    respond("revert");
    check(!theme(".plus-theme-card input").checked && !localStorage.getItem("sisedu-plus:themes"),
        "Reverting a card changed its saved state");
    theme(".plus-theme-gear").click();
    check(visible(".plus-theme-edit") && !visible(".plus-theme-grid"), "Gear did not open the theme editor");
    const share = theme(".plus-theme-publish");
    const library = theme(".plus-theme-library");
    const sharedStatus = share.querySelector("output");
    share.open = true;
    await waitFor(() => share.querySelector("img").naturalWidth === 160 && share.querySelector("audio").readyState >= 1,
        "Missing image or audio code");
    share.querySelector("input").value = fixtureDigits;
    clickTheme("publish");
    await waitFor(() => sharedStatus.textContent.startsWith("Published"), "Theme upload failed");
    clickTheme("back");
    library.open = true;
    const rows = () => theme(".plus-theme-list").children;
    await waitFor(() => rows().length === 7, "Published theme missing");
    library.querySelector("input").value = "mint";
    library.querySelector("input").dispatchEvent(new Event("input"));
    check(rows().length === 2, "Catalog search failed");
    rows()[1].querySelector("button").click();
    await waitFor(() => !library.open, "Shared theme did not open for review");
    check(!dialogRoot() && !localStorage.getItem("sisedu-plus:themes"), "Shared CSS applied without consent");
    clickTheme("back");
    library.open = true;
    const confirmBefore = window.confirm;
    window.confirm = () => true;
    rows()[1].querySelector("button:last-child").click();
    window.confirm = confirmBefore;
    await waitFor(() => rows().length === 1, "Unpublish failed");
    library.open = share.open = false;
    theme(".plus-theme-gear").click();
    theme(".plus-theme-edit [type=checkbox]").click();
    const starter = theme("textarea").value;
    for (const invalid of ["@import 'file.css'; body { color: red }", "a {background: URL(pic.png)}",
        "a {background: image-set('pic.png' 1x)}", "a {background: u\\72l(pic.png)}"]) {
        theme("textarea").value = invalid;
        clickTheme("save");
        check(theme(".plus-theme-status").textContent.includes("local CSS"), "Accepted a resource reference");
    }
    theme("textarea").value = starter;
    clickTheme("save");
    check(style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme preview missing");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    check(style(".lesson").backgroundColor === "rgb(27, 37, 53)", "Preview did not revert");
    clickTheme("save");
    respond("keep");
    check(style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme not applied");
    clickTheme("new");
    const prompt = theme(".plus-theme-prompt");
    check(!prompt.open, "Theme prompt should start closed");
    prompt.open = true;
    const clipboard = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    let copied = "";
    const paste = () => theme('[data-action="paste-css"]').onclick();
    const copy = () => theme('[data-action="copy-prompt"]').onclick();
    try {
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
        await copy();
        check(window.getSelection().toString().includes("--plus-page"), "Manual prompt copy missing");
        await paste();
        check(document.activeElement === theme("textarea"), "Manual paste did not focus CSS");
        Object.defineProperty(navigator, "clipboard", { configurable: true, value: {
            writeText: async text => { copied = text; },
            readText: async () => copied,
        } });
        await copy();
        check(copied.includes(":root.plus-dark") && copied.includes("@description"), "Missing theme syntax");
        const example = copied.slice(copied.indexOf("/*"), copied.indexOf("Use a unique name")).trim() +
            "\n" + copied.slice(copied.indexOf(":root:not"), copied.indexOf("Page is the background")).trim();
        copied = "```css\n" + example + "\n```";
        await paste();
        check(theme("textarea").value === example && theme('.plus-theme-edit input[type="text"]').value === "Sea Glass",
            "Paste did not fill theme name and CSS");
        check(!dialogRoot(), "Paste applied CSS before review");
        copied = "@import 'external.css';";
        await paste();
        check(theme("textarea").value === example && prompt.querySelector("output").textContent.includes("local CSS"),
            "Blocked CSS overwrote draft");
    } finally {
        if (clipboard) Object.defineProperty(navigator, "clipboard", clipboard);
        else delete navigator.clipboard;
    }
    let discardAsked = false;
    const confirmDiscard = window.confirm;
    window.confirm = () => { discardAsked = true; return true; };
    try {
        clickTheme("back");
    } finally {
        window.confirm = confirmDiscard;
    }
    check(discardAsked, "Pasted CSS did not trigger unsaved draft protection");
    clickTheme("new");
    check(!prompt.open, "Prompt stayed open for the next theme");
    theme('.plus-theme-edit input[type="text"]').value = "White surfaces";
    theme("textarea").value = `:root.plus-dark {
        --plus-page: #fff; --plus-raised: white; --plus-surface: rgb(255, 255, 255);
        --plus-line: #fff; --plus-accent: #fff;
    }`;
    clickTheme("save");
    const white = "rgb(255, 255, 255)";
    const ink = "rgb(17, 24, 39)";
    for (const selector of [".term-control", ".profile-initials", ".sidebar__user-avatar", ".nav-item--active",
        ".notification-badge", ".lesson"]) {
        check(style(selector).backgroundColor === white && style(selector).color === ink,
            "Unreadable white theme component " + selector + " " + style(selector).backgroundColor + " " + style(selector).color);
    }
    const darkControl = document.querySelector("[data-preference=dark]");
    check(getComputedStyle(darkControl).backgroundColor === white &&
        getComputedStyle(darkControl, "::before").backgroundColor === ink, "Switch lost contrast");
    check(getComputedStyle(theme("textarea")).color === ink, "Theme editor text lost contrast");
    respond("revert");
    check(style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Reverting did not restore Mint");
    clickTheme("back");
    const transfer = new DataTransfer();
    const custom = "/* @name Plum\n * @author Test author\n * @description Plum highlights */\n:root { --test-theme: plum; }";
    transfer.items.add(new File([custom], "import.theme.css", { type: "text/css" }));
    const input = theme('[type="file"]');
    input.files = transfer.files;
    await input.onchange();
    const token = (doc = document) => getComputedStyle(doc.documentElement).getPropertyValue("--test-theme").trim();
    check(!token() && theme('[type="text"]').value === "Plum", "CSS import should open a draft");
    const click = HTMLAnchorElement.prototype.click;
    let exported;
    HTMLAnchorElement.prototype.click = function () { exported = this; };
    try {
        clickTheme("export");
    } finally {
        HTMLAnchorElement.prototype.click = click;
    }
    check(exported.download === "Plum.theme.css" && await (await fetch(exported.href)).text() === custom,
        "Export changed the theme");
    clickTheme("save");
    respond("keep");
    check(token() === "plum" && style(".lesson").backgroundColor === "rgb(25, 53, 49)", "Theme stacking failed");
    filter.value = "on";
    filter.dispatchEvent(new Event("change"));
    check(cards().length === 2 && cards()[1].textContent.includes("by Test author") &&
        cards()[1].textContent.includes("Plum highlights"), "Enabled filter or theme metadata missing");
    toggleTheme("Plum");
    respond("keep");
    check(!token() && cards().length === 1, "Disabled theme still active");
    filter.value = "local";
    filter.dispatchEvent(new Event("change"));
    check(cards().length === 1, "Local filter failed");
    toggleTheme("Plum");
    respond("keep");
    sample.remove();
    await visit("/login");
    check(!token(), "Custom CSS leaked onto login");
    await visit("/student");
    check(!document.querySelector(".plus-settings-panel, .plus-settings-group"), "Settings leaked across routes");
    const control = document.createElement("button");
    control.textContent = "Sign in with Google";
    document.body.append(control);
    await settle();
    check(!control.hidden, "Login filter ran outside login");
    await visit("/settings#sisedu-plus");
    check(document.querySelector("[data-preference=dark]").checked, "Preference lost on navigation");

    const catalog = document.createElement("iframe");
    catalog.className = "plus-editor-games-frame";
    catalog.src = "/games/";
    const loaded = new Promise(resolve => catalog.addEventListener("load", resolve, { once: true }));
    document.body.append(catalog);
    await loaded;
    check(token() === "plum" && token(catalog.contentDocument) === "plum", "Saved theme missing after navigation");
    const boardFrame = catalog.contentDocument.querySelector("#game-player");
    const gameChoice = catalog.contentDocument.querySelector("#game-select");
    let boardStyle;
    function onBoardStyle(event) {
        if (event.source === boardFrame.contentWindow && event.data?.type === "test-board") boardStyle = event.data;
    }
    window.addEventListener("message", onBoardStyle);
    gameChoice.value = "lichess";
    gameChoice.dispatchEvent(new Event("change"));
    await waitFor(() => boardStyle?.surface === "rgb(25, 53, 49)", "Sandboxed board missed dark Mint")
        .catch(() => { throw new Error("Daily board check failed at " + boardFrame.src + " " + JSON.stringify(boardStyle)); });
    check(!boardFrame.contentDocument && boardStyle.light !== boardStyle.dark && boardStyle.white !== boardStyle.black,
        "Board lost sandbox isolation or piece contrast");
    const catalogColor = () => getComputedStyle(catalog.contentDocument.body).backgroundColor;
    check(catalogColor() === "rgb(16, 37, 34)", "Dark Mint missing from games");
    document.querySelector("[data-preference=dark]").click();
    respond("keep");
    await waitFor(() => catalogColor() === "rgb(224, 245, 239)", "Mint didn't switch to light in games");
    check(getComputedStyle(theme(".plus-theme-card")).backgroundColor === "rgb(224, 245, 239)",
        "Mint didn't switch to light in settings");
    await waitFor(() => boardStyle?.surface === "rgb(245, 255, 251)", "Board missed live light theme change");
    window.removeEventListener("message", onBoardStyle);
    gameChoice.value = "";
    gameChoice.dispatchEvent(new Event("change"));
    const safe = document.createElement("iframe");
    safe.style.cssText = "position:fixed;top:0;left:0";
    safe.src = "/settings?sisedu-plus=1&themes=off";
    const ready = new Promise(resolve => safe.onload = resolve);
    document.body.append(safe);
    await ready;
    await waitFor(() => safe.contentDocument.querySelector(".plus-themes")?.open, "Recovery settings did not open");
    check(!token(safe.contentDocument), "Recovery mode applied a theme");
    safe.remove();
    clickTheme("disable");
    respond("keep");
    await waitFor(() => !token() && !token(catalog.contentDocument), "Disable all missed the catalog");
    const libraryKey = "sisedu-plus:themes";
    const oldLibrary = JSON.parse(localStorage.getItem(libraryKey)).filter(item => !["Blue", "Green", "Red"].includes(item.name));
    localStorage.removeItem(libraryKey + ":accents");
    localStorage.setItem(libraryKey, JSON.stringify(oldLibrary));
    window.dispatchEvent(new StorageEvent("storage", { key: libraryKey }));
    check(cards().length === oldLibrary.length + 3 && cards().some(card => card.textContent.includes("Plum")),
        "Existing library lost a theme or missed the accent presets");
    const catalogLink = () => getComputedStyle(catalog.contentDocument.querySelector("#back-to-sisedu")).color;
    const originalLink = catalogLink();
    const originalPage = catalogColor();
    toggleTheme("Blue");
    respond("keep");
    await waitFor(() => catalogLink() === "rgb(30, 64, 175)", "Blue missing from catalog");
    toggleTheme("Green");
    respond("keep");
    await waitFor(() => catalogLink() === "rgb(22, 101, 52)", "Green missing from catalog");
    check(!theme('input[aria-label="Blue"]').checked && catalogColor() === originalPage, "Accent switch changed the page");
    toggleTheme("Green");
    respond("keep");
    await waitFor(() => catalogLink() === originalLink, "Default catalog accent not restored");
    const results = catalog.contentDocument.querySelector("#game-results");
    check(results.childElementCount > 200, "Game catalog did not load");
    for (const [width, height] of [[412, 660], [320, 520], [640, 320], [800, 600]]) {
        catalog.style.width = width + "px";
        catalog.style.height = height + "px";
        await settle();
        for (const card of results.children) {
            const bounds = card.getBoundingClientRect();
            for (const child of card.children) {
                const box = child.getBoundingClientRect();
                check(box.top >= bounds.top && box.bottom <= bounds.bottom && box.left >= bounds.left &&
                    box.right <= bounds.right, "Card overflow at " + width + "px in " + card.dataset.game);
            }
        }
    }
    const menu = catalog.contentDocument;
    const search = menu.querySelector("#game-search");
    menu.querySelector('#game-categories [value="experimental"]').click();
    check(results.childElementCount === 27, "Wrong Experimental results");
    search.value = "EasyFun";
    search.dispatchEvent(new Event("input"));
    const cloudIds = [...results.querySelectorAll("[data-game]")].map(card => card.dataset.game);
    check(cloudIds.length === 16, "Missing EasyFun games");
    search.value = "RPG";
    search.dispatchEvent(new Event("input"));
    check(results.childElementCount === 4, "Wrong RPG results");
    menu.querySelector('#game-modes [value="multi"]').click();
    check(results.childElementCount === 3 && !results.querySelector('[data-game="easyfun-honkai"]'),
        "Wrong multiplayer RPG results");
    menu.querySelector('#game-modes [value="all"]').click();
    search.value = "Puzzles";
    search.dispatchEvent(new Event("input"));
    check(results.querySelectorAll('[data-game^="quenq-"]').length === 3, "Missing Quenq puzzle results");
    search.value = "Quenq";
    search.dispatchEvent(new Event("input"));
    check(results.querySelectorAll("[data-game]").length === 11, "Missing Quenq games");
    menu.querySelector('#game-modes [value="multi"]').click();
    check(results.querySelectorAll("[data-game]").length === 2, "Unexpected Quenq multiplayer entries");
    results.querySelector('[data-game="quenq-driving"]').click();
    const player = menu.querySelector("#game-player");
    check(player.src === "https://static.quenq.com/apps/dr-driving/app.html", "Incorrect player URL");
    check(!player.sandbox.contains("allow-popups"), "Game can open a new tab");
    const select = menu.querySelector("#game-select");
    select.value = "quenq-minecraft";
    select.dispatchEvent(new Event("change"));
    const fallback = menu.querySelector("#fallback");
    check(!fallback.hidden && fallback.textContent.includes("Eaglercraft"), "Missing Minecraft backup");
    fallback.click();
    check(select.value === "eaglercraft" && fallback.hidden &&
        player.src === "https://client.eaglercraft.win/eagler-files/1.8/Main/index.html", "Wrong backup player");
    check(player.sandbox.contains("allow-pointer-lock") && !player.sandbox.contains("allow-forms"),
        "Unexpected Eaglercraft permissions");
    for (const id of cloudIds) {
        select.value = id;
        select.dispatchEvent(new Event("change"));
        check(player.src.startsWith("https://www.easyfun.gg/cloud-games/") &&
            !player.sandbox.contains("allow-popups") && !player.sandbox.contains("allow-top-navigation") &&
            !player.sandbox.contains("allow-forms"), "Unexpected EasyFun player or permissions " + id);
    }
    select.value = "fortnite";
    select.dispatchEvent(new Event("change"));
    const fortnite = "https://www.easyfun.gg/cloud-games/fortnite-battle-royale-cloud-online.html";
    check(player.src === fortnite && !fallback.hidden, "Missing Fortnite guest player");
    fallback.click();
    check(player.src === "https://web.cloudmoonapp.com/game/com.epicgames.fortnite/" &&
        player.sandbox.contains("allow-forms") && !player.sandbox.contains("allow-popups") &&
        !player.sandbox.contains("allow-top-navigation"), "Unexpected Fortnite player or permissions");
    fallback.click();
    check(player.src === fortnite && !player.sandbox.contains("allow-forms"), "Failed to restore EasyFun");
    // The fixture blocks all external frames. Simulate Neal.fun's documented completion event.
    select.value = "neal";
    select.dispatchEvent(new Event("change"));
    const neal = "https://embed.neal.fun";
    const complete = (origin = neal, source = player.contentWindow) => {
        const event = new MessageEvent("message", { origin, data: { type: "captcha-completed" } });
        Object.defineProperty(event, "source", { value: source });
        catalog.contentWindow.dispatchEvent(event);
    };
    const level = number => check(player.src === neal + "/not-a-robot/" + number, "Expected Neal.fun level " + number);
    level(1);
    player.dispatchEvent(new Event("load"));
    complete("https://other.example");
    complete(neal, window);
    level(1);
    complete();
    complete();
    level(2);
    const retry = menu.querySelector("#retry-level");
    check(retry && !retry.hidden, "Missing retry for blocked Neal.fun levels");
    retry.click();
    level(2);
    for (let number = 2; number <= 48; number++) {
        player.dispatchEvent(new Event("load"));
        complete();
        level(Math.min(number + 1, 48));
    }
    check(menu.querySelector("#player-message").textContent.includes("complete"), "Missing final level result");
    menu.querySelector("#restart-game").click();
    level(1);
    select.value = "fortnite";
    select.dispatchEvent(new Event("change"));
    complete();
    check(player.src === fortnite && retry.hidden, "Late completion or retry leaked into another game");
    const joined = new Promise(resolve => {
        function onRoom(event) {
            if (event.source !== player.contentWindow || event.data?.type !== "sisedu-chat-room") return;
            catalog.contentWindow.removeEventListener("message", onRoom);
            resolve(event.data.room);
        }
        catalog.contentWindow.addEventListener("message", onRoom);
    });
    catalog.contentWindow.location.hash = "chat=B";
    check(await joined === "B" && select.value === "chat", "Room link did not join chatroom B");
    const chat = player.contentWindow;
    const chatControl = id => chat.document.getElementById(id);
    player.style.setProperty("width", "320px", "important");
    player.style.setProperty("height", "480px", "important");
    await settle();
    check(chat.innerWidth <= 320 && chat.document.documentElement.scrollWidth <= chat.innerWidth,
        "Chat overflowed phone width");
    check(chatControl("compose").getBoundingClientRect().bottom <= chat.innerHeight, "Message bar clipped");
    check(chatControl("privacy").offsetHeight && chatControl("retention").offsetHeight, "Missing room warnings");
    chatControl("disappearing").click();
    check(chatControl("retention").textContent.includes("5 minutes"), "Expiry warning missing");
    chatControl("add").click();
    chatControl("invite").click();
    check(!chatControl("invitation").hidden && chatControl("attachment").hidden, "Invite menu missing");
    chatControl("attach").click();
    check(!chatControl("attachment").hidden && chatControl("invitation").hidden, "File menu missing");
    chatControl("add").click();
    check(chatControl("extras").hidden && !chatControl("portrait").checked, "Unexpected picture sharing or open menu");
    const avatar = chat.document.createElement("canvas");
    avatar.width = avatar.height = 20;
    chat.localStorage.setItem("sisedu-plus:profile-picture", JSON.stringify({ crop: avatar.toDataURL("image/jpeg") }));
    chatControl("portrait").click();
    const viewer = document.createElement("iframe");
    viewer.src = "/games/chat/?room=B";
    document.body.append(viewer);
    const other = selector => viewer.contentDocument?.querySelector(selector);
    await waitFor(() => other("#members canvas"), "Live portrait missing for another visitor");
    chatControl("message").value = "Sample post";
    chatControl("compose").requestSubmit();
    await waitFor(() => other("#log strong canvas"), "Live portrait missing on the message");
    check(chat.document.querySelector("#log .mine strong canvas"), "Missing sender picture");
    const sent = chat.document.querySelector("#log .mine time");
    check(sent?.dateTime && sent.dateTime === other("#log time")?.dateTime && sent.textContent, "Missing or inconsistent time");
    chat.receive({ data: JSON.stringify({ type: "history", entries: [
        { type: "message", id: "Guest 1002", text: "Old message", sentAt: 1609459200000 },
        { type: "message", id: "Guest 1003", text: "No timestamp" },
    ] }) });
    check(chatControl("log").querySelector("article:nth-last-child(2) time")?.textContent.includes("202"),
        "Missing date for old message");
    check(chatControl("log").lastElementChild.textContent.includes("Earlier"), "Invented a time for a legacy post");
    check(other("#log strong").textContent.includes("Disappears"), "Expiry setting missing from post");
    check(other("#portrait").checked, "Picture switch did not survive a second session");
    await waitFor(() => chatControl("members").querySelector("canvas"), "Picture not shared on rejoin");
    other("#message").value = "Saved with picture";
    other("#compose").requestSubmit();
    await waitFor(() => other("#log .mine strong canvas"), "Missing picture on saved post");
    const reloadChat = async () => {
        const loaded = new Promise(resolve => viewer.addEventListener("load", resolve, { once: true }));
        viewer.contentWindow.location.reload();
        await loaded;
        await waitFor(() => !other("#room").hidden, "Chat did not rejoin after reload");
    };
    await reloadChat();
    await waitFor(() => other("#log strong canvas"), "Saved picture missing after reload");
    check(other("#portrait").checked && other("#log").childElementCount === 1, "Reload lost preference or saved a disappearing post");
    chatControl("portrait").click();
    await waitFor(() => !other("#members canvas") && !other("#portrait").checked, "Live picture remained after disabling");
    await reloadChat();
    await waitFor(() => other("#log strong canvas"), "Disabling changed saved pictures");
    check(!other("#portrait").checked, "Disabled picture sharing returned after reload");
    other("#leave").click();
    await waitFor(() => !chatControl("members").childElementCount, "Disconnected member still present");
    viewer.remove();
    chat.localStorage.removeItem("sisedu-plus:profile-picture");
    const link = chat.document.querySelector("#room-link");
    check(link.value === location.origin + "/games/#chat=B", "Wrong chatroom link");
    Object.defineProperty(chat.navigator, "clipboard", { value: undefined });
    chat.document.querySelector("#copy-room").click();
    check(!link.hidden && link.selectionEnd === link.value.length, "Missing manual copy fallback");
    chat.receive({ data: JSON.stringify({ type: "file", kind: "text", id: "Guest 1002", data: "sample ✓" }) });
    const save = chat.document.querySelector('a[download="chat.txt"]');
    check(save?.protocol === "blob:", "Missing native TXT download");
    await settle();
    save.click();
    await new Promise(resolve => setTimeout(resolve, 1200));
    chat.document.querySelector("#leave").click();
    for (let i = 0; i < 50 && catalog.contentWindow.location.hash; i++) await settle();
    check(!catalog.contentWindow.location.hash, "Leaving chat kept the old room link");
    catalog.remove();

    for (const piece of ["q", "r", "b", "n"]) {
        const frame = document.createElement("iframe");
        frame.setAttribute("sandbox", "allow-scripts");
        frame.src = "/games/board/?piece=" + piece;
        const result = new Promise(resolve => {
            function receive(event) {
                if (event.source !== frame.contentWindow || typeof event.data !== "string") return;
                window.removeEventListener("message", receive);
                resolve(event.data);
            }
            window.addEventListener("message", receive);
        });
        document.body.append(frame);
        const message = await result;
        frame.remove();
        check(message === "ok", message);
    }
}

async function run() {
    const privacyFixture = readFileSync("test/fixtures/privacy.html", "utf8");
    const themeFixture = readFileSync("test/fixtures/dark-mode.html", "utf8");
    const html = readFileSync("test/fixtures/login.html", "utf8");
    const assets = new Map(["early.js", "themes.js", "theme-catalog.js", "profile-picture.js", "privacy.js", "skin.js", "skin.css", "plus-settings.js"].map(name =>
        ["/plus/" + name, readFileSync("public/" + name)]));
    for (const file of ["catalog.css", "catalog.js", "player-config.js",
        "chat/chat.css", "chat/chat.js", "chat/attachments.js", "chat/protocol.js", "game-menu.js", "chogan/catalog.js", "chogan-saves.js", "fit-player.js", "youtube.js",
        "editor-clock.js", "game-theme.js", "game-theme.css", "board/board.mjs", "board/chess.mjs", "board/lichess.mjs"]) {
        assets.set("/games/" + file, readFileSync("public/games/" + file));
    }
    const board = readFileSync("public/games/board/index.html", "utf8");
    const express = require("express");
    const catalog = express();
    const captcha = require("../src/theme-captcha.cjs");
    const fixture = captcha.generate();
    captcha.generate = () => fixture;
    catalog.all("/plus/themes", express.json(), require("../src/community-node.cjs").themeHandler(":memory:"));
    const pictures = require("../src/shared-pictures.cjs");
    const db = new (require("node:sqlite").DatabaseSync)(":memory:");
    const store = pictures.storage((sql, ...args) => db.prepare(sql).all(...args));
    const secret = crypto.randomUUID();
    catalog.post(pictures.path, express.json(), async (req, res) => {
        const portal = async url => url.endsWith("__data.json") ?
            Response.json({ nodes: [{ data: [{ current_user: 1 }, { id: 2 }, "11111111-1111-4111-8111-111111111111"] }] }) :
            Response.json({ threads: [{ id: "one", own: true }, { id: "two", own: false }] });
        const response = await pictures.handle(req.body, "fixture", secret, store, portal);
        res.status(response.status).json(await response.json());
    });
    const server = createServer((req, res) => {
        if (req.url === pictures.path) return catalog(req, res);
        if (req.url.startsWith("/plus/themes?") || req.url === "/plus/themes") return catalog(req, res);
        if (req.url.startsWith("/games/board/?game=lichess")) {
            res.setHeader("Content-Type", "text/html");
            res.setHeader("Content-Security-Policy", policies.get("board"));
            const probe = `<script>
                window.fetch = async () => Response.json({ game: { pgn: "1. e4 e5" }, puzzle: { solution: ["g1f3"] } });
                function inspectBoard() {
                    if (!document.querySelector(".white-piece")) {
                        top.postMessage({ type: "test-board", status: document.querySelector("#status").textContent }, "*");
                        return;
                    }
                    const style = selector => getComputedStyle(document.querySelector(selector));
                    top.postMessage({ type: "test-board", surface: style("body").backgroundColor,
                        light: style(".square").backgroundColor, dark: style(".square.dark").backgroundColor,
                        white: style(".white-piece").fill, black: style(".black-piece").fill }, "*");
                }
                addEventListener("load", inspectBoard);
                new MutationObserver(inspectBoard).observe(document.querySelector("#board"), { childList: true, subtree: true });
                new MutationObserver(inspectBoard).observe(document.documentElement, { attributes: true });
            </script>`;
            return res.end(board.replace("</body>", probe + "</body>"));
        }
        const piece = req.url.match(/^\/games\/board\/\?piece=([qrbn])$/)?.[1];
        if (piece) {
            const name = { q: "queen", r: "rook", b: "bishop", n: "knight" }[piece];
            res.setHeader("Content-Type", "text/html");
            const script = `<script>onload = () => (${exercisePromotion})("${piece}", "${name}").then(
                () => parent.postMessage("ok", "*"), error => parent.postMessage(error.message, "*"))</script>`;
            return res.end(board.replace("</body>", script + "</body>"));
        }
        if (req.url.startsWith("/games/chat/?")) {
            res.setHeader("Content-Security-Policy", policies.get("chat"));
            res.setHeader("Content-Type", "text/html");
            return res.end(readFileSync("public/games/chat/index.html"));
        }
        if (req.url === "/games/") {
            // The test exercises player selection without contacting external providers.
            res.setHeader("Content-Security-Policy", "frame-src " + origin + "/games/chat/ " + origin + "/games/board/ blob:");
            res.setHeader("Content-Type", "text/html");
            return res.end(readFileSync("public/games/index.html"));
        }
        if (req.url === "/settings?sisedu-plus=1&themes=off") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            return res.end(patchBody(html, "text/html", origin));
        }
        if (req.url === "/login") {
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            const script = `<script>onload = () => (${exercisePortal})(${JSON.stringify(themeFixture)}, ${JSON.stringify(fixture.answer)}, ${JSON.stringify(privacyFixture)}).then(() => fetch("/ok"),
                error => fetch("/fail?" + encodeURIComponent(error.message)))</script>`;
            return res.end(patchBody(html.replace("</body>", script + "</body>"), "text/html", origin));
        }
        if (assets.has(req.url)) {
            if (req.url.startsWith("/games/")) res.setHeader("Access-Control-Allow-Origin", "*");
            res.setHeader("Content-Type", req.url.endsWith(".css") ? "text/css" : "text/javascript");
            return res.end(assets.get(req.url));
        }
        if (req.url === "/ok" || req.url.startsWith("/fail?")) server.emit("result", req.url);
        res.writeHead(404).end();
    });
    const chat = new WebSocketServer({ server, path: "/games/chat/socket" });
    const rooms = require("../src/chat.cjs");
    const history = require("../src/chat-history.cjs")((sql, ...args) => db.prepare(sql).all(...args));
    chat.on("connection", socket => {
        const peers = () => [...chat.clients].filter(peer => peer.state && peer.readyState === 1 && peer.protocol === socket.protocol);
        socket.serializeAttachment = value => { socket.state = value; };
        socket.deserializeAttachment = () => socket.state;
        rooms.join(socket, peers(), rooms.channel(socket.protocol), history);
        socket.on("message", raw => rooms.message(socket, peers(), raw.toString(), history));
        socket.on("close", () => rooms.leave(socket, peers()));
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const origin = "http://localhost:" + server.address().port;
    const profile = mkdtempSync(join(tmpdir(), "plus-firefox-"));
    writeFileSync(join(profile, "user.js"), [
        'user_pref("browser.download.folderList", 2);',
        'user_pref("browser.download.dir", ' + JSON.stringify(profile) + ');',
        'user_pref("browser.download.useDownloadDir", true);',
        'user_pref("browser.helperApps.neverAsk.saveToDisk", "text/plain");',
    ].join("\n"));
    const browser = spawn("firefox", ["--headless", "--no-remote", "--profile", profile, origin + "/login"]);
    browser.stderr.pipe(process.stderr);
    const closed = new Promise(resolve => browser.once("close", resolve));
    try {
        const [result] = await Promise.race([
            once(server, "result", { signal: AbortSignal.timeout(50000) }),
            once(browser, "exit").then(() => { throw new Error("Firefox exited before checks completed"); }),
        ]);
        if (result !== "/ok") throw new Error(decodeURIComponent(result.slice(6)));
        if (readFileSync(join(profile, "chat.txt"), "utf8") !== "sample ✓") throw new Error("Incorrect TXT download");
        console.log("Firefox chat links, TXT download, login, navigation, preferences, profile picture cropping, theme publishing, dark mode, game catalog layout and chess promotions passed");
    } finally {
        server.close();
        browser.kill();
        await closed;
        rmSync(profile, { recursive: true, force: true });
    }
}

run().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
