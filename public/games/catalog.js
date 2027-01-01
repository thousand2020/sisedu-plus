"use strict";

if (window.frameElement?.classList.contains("plus-editor-games-frame")) {
    document.documentElement.classList.add("embedded");
    document.querySelector("#restart-game").textContent = "Restart";
}

const fullscreenButton = document.querySelector("#toggle-fullscreen");
const exitExpandedButton = document.querySelector("#exit-expanded-game");
const gameSelect = document.querySelector("#game-select");
const gamePlayer = document.querySelector("#game-player");
const gameStage = document.querySelector("#game-stage");
const fitPlayer = createPlayerFit(gameStage, gamePlayer);
const playerControls = document.querySelector("#player-controls");
const audioButton = document.querySelector("#toggle-audio");
const restartButton = document.querySelector("#restart-game");
const gameCredits = document.querySelector("#game-credits");
const fallback = document.querySelector("#fallback");
const gameNote = document.querySelector("#game-note");
const playerMessage = document.querySelector("#player-message");
const saves = createChoganSaves(gamePlayer, () => {
    gameNote.hidden = false;
    playerMessage.textContent = "Couldn’t save your progress. Check that your browser allows site data and has space left.";
});
const youtube = createYoutubeBrowser(gamePlayer, playerControls, gameNote);
const browse = document.querySelector("#game-browse");
const quenq = quenqGames(location.hostname);
createGameMenu(gameSelect, window.choganGames || [], quenq);
const creditsDialog = document.querySelector("#credits-dialog");
const retryLevel = document.querySelector("#retry-level");
const nealLevels = 48;
let nealLevel = 1;
let nealReady = false;
const localPermissions = gamePlayer.allow;
let selection = 0;
let useCloudMoon = false;
let muted = true;
let gameResizeObserver;
let editorPaused = false;
const embedded = document.documentElement.classList.contains("embedded");

const players = createPlayerConfig(quenq, embedded, window.crossOriginIsolated);
const { embeds, nealOrigin } = players;

// Close live chat and cross-origin players when leaving the editor.
function canPauseEditorGame() {
    return embedded && gameSelect.value && !["youtube", "chat"].includes(gameSelect.value) && !Object.hasOwn(embeds, gameSelect.value);
}

function setEditorPaused(paused) {
    editorPaused = paused;
    if (paused) saves.checkpoint();
    if (!canPauseEditorGame()) return;
    gamePlayer.contentWindow.postMessage({ type: "sisedu-editor-pause", paused }, "*");
    sendAudioState();
}

const inviteButton = document.querySelector("#invite-players");
const inviteDialog = document.querySelector("#invite-dialog");
const inviteChat = document.querySelector("#invite-chat");

function currentRoom(game) {
    const doc = gamePlayer.contentDocument;
    if (!doc) return "";
    if (game === "delcard") return doc.location.pathname.split("/game/")[1]?.split("/")[0];
    if (game === "connect-four") return doc.querySelector('input[aria-label="Room code"]')?.value;
    if (game === "webracing") return doc.querySelector("#roomCode:not(.hidden)")?.textContent;
    return doc.querySelector("#room")?.textContent.match(/^Room ([A-Z2-9]{6}) /)?.[1];
}

inviteButton.onclick = () => {
    const game = gameSelect.value;
    if (!Object.hasOwn(chatProtocol.games, game)) return;
    const code = currentRoom(game);
    const params = new URLSearchParams({ game });
    if (chatProtocol.validInvite(game, code)) params.set("code", code);
    inviteChat.src = "/games/chat/#" + params;
    inviteDialog.showModal();
};
inviteDialog.onclose = () => inviteChat.removeAttribute("src");

function joinInvite(game, code) {
    if (!chatProtocol.validInvite(game, code)) return;
    selectGame(game, { inviteCode: code });
}

window.addEventListener("message", (event) => {
    if (event.origin !== location.origin || event.data?.type !== "sisedu-join-game") return;
    const { game, code } = event.data;
    if (!chatProtocol.validInvite(game, code)) return;
    if (inviteDialog.open && event.source === inviteChat.contentWindow) {
        if (!confirm("Leave your current game and join " + chatProtocol.games[game][0] + "?")) return;
        inviteDialog.close();
    } else if (gameSelect.value !== "chat" || event.source !== gamePlayer.contentWindow) return;
    joinInvite(game, code);
});

function setChatRoom(room) {
    const url = new URL(location.href);
    if (!room && !chatProtocol.roomFromUrl(url)) return;
    url.searchParams.delete("chat");
    if (url.searchParams.get("game") === "chat") {
        url.searchParams.delete("game");
        url.searchParams.delete("room");
    }
    url.hash = room ? "chat=" + room : "";
    history.replaceState(history.state, "", url);
}

window.addEventListener("message", event => {
    if (event.origin !== location.origin || event.source !== gamePlayer.contentWindow ||
        gameSelect.value !== "chat" || event.data?.type !== "sisedu-chat-room") return;
    const room = event.data.room;
    if (room === null || (typeof room === "string" && /^[A-F]$/.test(room))) setChatRoom(room);
});

function openYoutube() {
    gamePlayer.hidden = playerControls.hidden = audioButton.hidden = fallback.hidden = true;
    gamePlayer.removeAttribute("src");
    gamePlayer.title = "YouTube video";
    gamePlayer.referrerPolicy = "strict-origin-when-cross-origin";
    gamePlayer.allow = "fullscreen; encrypted-media; picture-in-picture; autoplay 'none'";
    // Keep YouTube's own player controls and user-activated links functional.
    gamePlayer.setAttribute("sandbox", "allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox");
    gamePlayer.dataset.youtube = "";
    gameCredits.dataset.source = "";
    playerMessage.textContent = "";
    gameNote.hidden = false;
    youtube.open();
}

function configureFallback(game) {
    const alternative = {
        neal: "human",
        krunker: "flash",
        "quenq-minecraft": "eaglercraft",
    }[game];
    fallback.hidden = !alternative && game !== "fortnite";
    if (game === "fortnite") {
        fallback.textContent = useCloudMoon ? "Try EasyFun" : "Try CloudMoon";
        fallback.onclick = () => {
            useCloudMoon = !useCloudMoon;
            openGame();
            gamePlayer.focus();
        };
    } else if (alternative) {
        const label = gameSelect.querySelector(`option[value="${alternative}"]`).text.split(" · ")[0];
        fallback.textContent = "Try " + label;
        fallback.onclick = () => selectGame(alternative);
        playerMessage.textContent += " If the game won’t load, try " + label + ".";
    }
}

function selectGame(game, options) {
    gameSelect.value = game;
    openGame(options);
    gamePlayer.focus();
}

async function openGame({ inviteCode, chatRoom } = {}) {
    // Ignore a slower save if the user already picked another game.
    const request = ++selection;
    const closing = saves.close();
    if (closing) await closing;
    if (request !== selection) return;
    const { value: game, textContent: title } = gameSelect.selectedOptions[0];
    if (!chatRoom) setChatRoom(null);
    inviteButton.hidden = !Object.hasOwn(chatProtocol.games, game);
    if (inviteDialog.open) inviteDialog.close();
    retryLevel.hidden = game !== "neal";
    nealReady = false;
    if (game !== "fortnite") useCloudMoon = false;
    gameResizeObserver?.disconnect();
    gamePlayer.style.removeProperty("--inline-game-height");
    browse.hidden = Boolean(game);
    fullscreenButton.textContent = "Fullscreen";
    delete gamePlayer.dataset.youtube;
    youtube.close();
    fitPlayer(Object.hasOwn(embeds, game) || game === "jinxed" ? game : null);
    if (!game) {
        gamePlayer.hidden = playerControls.hidden = gameNote.hidden = true;
        gamePlayer.removeAttribute("src");
        return;
    }

    if (game === "youtube") return openYoutube();

    const config = players.describe(game, title, useCloudMoon);
    configureControls(game, config);
    showPlayer(game, title, config, { inviteCode, chatRoom, request, saves });
}

function configureControls(game, config) {
    muted = true;
    audioButton.hidden = !config.audio;
    audioButton.textContent = "Unmute";
    audioButton.disabled = true;
    playerMessage.textContent = config.note;
    configureFallback(game);
    gameNote.hidden = !playerMessage.textContent;
    gameCredits.dataset.source = config.credits;
}

function showPlayer(game, title, config, launch) {
    // Apply the new permissions before navigating the iframe.
    gamePlayer.title = title;
    gamePlayer.referrerPolicy = "no-referrer";
    gamePlayer.allow = config.allow || localPermissions;
    gamePlayer.setAttribute("sandbox", config.sandbox);
    if (game === "neal") loadNealLevel(1);
    else gamePlayer.src = config.src || players.localSource(game, config.folder, launch);
    gamePlayer.hidden = false;
    playerControls.hidden = false;
}

// Neal.fun embeds one puzzle per URL. The parent advances on completion.
function loadNealLevel(number) {
    nealLevel = number;
    nealReady = false;
    playerMessage.textContent = `Level ${number} of ${nealLevels}. If the puzzle won’t load, select Retry level.`;
    gamePlayer.src = embeds.neal + number;
}

retryLevel.addEventListener("click", () => loadNealLevel(nealLevel));
window.addEventListener("message", event => {
    if (!nealReady || gameSelect.value !== "neal" || event.source !== gamePlayer.contentWindow ||
        event.origin !== nealOrigin || event.data?.type !== "captcha-completed") return;
    if (nealLevel === nealLevels) {
        nealReady = false;
        retryLevel.hidden = true;
        playerMessage.textContent = "All " + nealLevels + " levels complete!";
        return;
    }
    loadNealLevel(nealLevel + 1);
});

gameSelect.addEventListener("change", () => openGame());
browse.addEventListener("click", (event) => {
    const button = event.target.closest("#game-results [data-game]");
    if (!button) return;
    selectGame(button.dataset.game);
});

window.addEventListener("message", (event) => {
    const expected = gameSelect.value.startsWith("chogan/") ? "null" : location.origin;
    if (event.source !== gamePlayer.contentWindow || event.origin !== expected ||
        event.data?.type !== "sisedu-close-game") return;
    gameSelect.value = "";
    openGame();
    gameSelect.focus();
});

gameCredits.addEventListener("click", async () => {
    const text = creditsDialog.querySelector("pre");
    const source = gameCredits.dataset.source;
    text.textContent = "Loading credits…";
    creditsDialog.showModal();
    if (!source) {
        const sourceLabel = gameSelect.value === "jinxed" ? "Jinxed by M3K Labs LLC · jinxed.party" : gamePlayer.src;
        text.textContent = gameSelect.selectedOptions[0].textContent + "\n" + playerMessage.textContent + "\n" + sourceLabel;
        return;
    }
    try {
        const response = await fetch(source);
        if (!response.ok) throw new Error("Credits unavailable");
        text.textContent = await response.text();
    } catch {
        text.textContent = "Couldn’t load the credits. Reopen Credits to try again.";
    }
});

gamePlayer.addEventListener("load", () => {
    if (gameSelect.value === "neal") nealReady = true;
    if (editorPaused) setEditorPaused(true);
    if (gameSelect.value && !audioButton.hidden) {
        sendAudioState();
        audioButton.disabled = false;
    }
    gameResizeObserver?.disconnect();
    gamePlayer.style.removeProperty("--inline-game-height");
    if (gameSelect.value !== "connect-four" || embedded) return;

    // Measure the game itself because the document is at least as tall as the frame.
    const content = gamePlayer.contentDocument?.querySelector("body.g-connect-four > main.wrap");
    if (!content) return;
    const fitGame = () => {
        const height = Math.ceil(content.getBoundingClientRect().height);
        gamePlayer.style.setProperty("--inline-game-height", `${height + 2}px`);
    };
    fitGame();
    gameResizeObserver = new ResizeObserver(fitGame);
    gameResizeObserver.observe(content);
});

function sendAudioState() {
    // A sandboxed frame has an opaque origin.
    gamePlayer.contentWindow.postMessage({ type: "sisedu-game-audio", muted: muted || editorPaused }, "*");
}

audioButton.addEventListener("click", () => {
    muted = !muted;
    sendAudioState();
    audioButton.textContent = muted ? "Unmute" : "Mute";
});

restartButton.addEventListener("click", () => {
    if (gameSelect.value === "youtube") gamePlayer.src = gamePlayer.src;
    else openGame();
});

function closeExpandedGame() {
    gameStage.classList.remove("is-expanded");
    gamePlayer.classList.remove("is-expanded");
    document.documentElement.classList.remove("has-expanded-game");
    exitExpandedButton.hidden = true;
    fullscreenButton.focus();
}

fullscreenButton.addEventListener("click", async () => {
    const target = gameStage.dataset.game ? gameStage : gamePlayer;
    try {
        await target.requestFullscreen();
        gamePlayer.focus();
    } catch {
        if (gameSelect.value === "youtube") {
            // The fallback exit button would cover the embedded player.
            fullscreenButton.textContent = "Use YouTube fullscreen";
            return;
        }
        target.classList.add("is-expanded");
        document.documentElement.classList.add("has-expanded-game");
        exitExpandedButton.hidden = false;
        exitExpandedButton.focus();
    }
});

function openSharedChat() {
    const room = chatProtocol.roomFromUrl(new URL(location.href));
    if (!room) return;
    gameSelect.value = "chat";
    openGame({ chatRoom: room });
}

window.addEventListener("hashchange", openSharedChat);
const sharedGame = location.hash.slice(1);
const sharedInvite = new URLSearchParams(sharedGame);
if (chatProtocol.validInvite(sharedInvite.get("game"), sharedInvite.get("code"))) {
    joinInvite(sharedInvite.get("game"), sharedInvite.get("code"));
} else if (sharedGame.startsWith("chogan/") && [...gameSelect.options].some(option => option.value === sharedGame)) {
    gameSelect.value = sharedGame;
    openGame();
} else {
    openSharedChat();
}

exitExpandedButton.addEventListener("click", closeExpandedGame);
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && !exitExpandedButton.hidden) closeExpandedGame();
});
