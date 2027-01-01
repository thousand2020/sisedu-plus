"use strict";

const element = (id) => document.getElementById(id);
const statusLine = element("status");
const log = element("log");
const muted = new Set();
let socket;
let selfId;

const portraits = new Map();
const portrait = element("portrait");

async function savedCrop() {
    const crop = JSON.parse(localStorage.getItem("sisedu-plus:profile-picture"))?.crop;
    if (typeof crop !== "string" || !/^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/.test(crop)) throw new Error();
    const bytes = Uint8Array.from(atob(crop.split(",")[1]), ch => ch.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: "image/jpeg" }));
    try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 20;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0, 20, 20);
        const rgba = ctx.getImageData(0, 0, 20, 20).data;
        let rgb = "";
        for (let i = 0; i < rgba.length; i += 4) rgb += String.fromCharCode(rgba[i], rgba[i + 1], rgba[i + 2]);
        return btoa(rgb);
    } finally {
        bitmap.close();
    }
}

let portraitKey;
let loadingPortrait = false;

function rememberPortrait(enabled) {
    try {
        if (enabled) localStorage.setItem(portraitKey, "1");
        else localStorage.removeItem(portraitKey);
    } catch {
        statusLine.textContent = "Couldn’t save the picture setting in this browser.";
    }
}

async function sharePortrait() {
    const current = socket;
    if (!portrait.checked) {
        loadingPortrait = false;
        send({ type: "portrait", portrait: null });
        rememberPortrait(false);
        return;
    }
    loadingPortrait = true;
    try {
        const pixels = await savedCrop();
        if (current !== socket || !portrait.checked) return;
        send({ type: "portrait", portrait: pixels, savePortrait: true });
        rememberPortrait(true);
    } catch {
        if (current !== socket) return;
        portrait.checked = false;
        rememberPortrait(false);
        statusLine.textContent = "Save a profile picture in Sisedu Plus settings on this device first.";
    } finally {
        if (current === socket) loadingPortrait = false;
    }
}

portrait.onchange = sharePortrait;
window.addEventListener("storage", event => {
    if (!socket || !portrait.checked) return;
    if (event.key === null || event.key === "sisedu-plus:profile-picture" ||
        (event.key === portraitKey && !event.newValue)) {
        portrait.checked = false;
        sharePortrait();
    }
});

function drawPortrait(label, pixels = portraits.get(label.dataset.guest)) {
    label.querySelector("canvas")?.remove();
    if (!pixels) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 20;
    canvas.setAttribute("aria-hidden", "true");
    canvas.getContext("2d").putImageData(pixels, 0, 0);
    label.prepend(canvas);
}

function decodePortrait(value) {
    if (typeof value !== "string" || !/^[a-zA-Z0-9+/]{1600}$/.test(value)) return null;
    const raw = atob(value);
    const pixels = new ImageData(20, 20);
    for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
        pixels.data[j] = raw.charCodeAt(i);
        pixels.data[j + 1] = raw.charCodeAt(i + 1);
        pixels.data[j + 2] = raw.charCodeAt(i + 2);
        pixels.data[j + 3] = 255;
    }
    return pixels;
}

function updatePortrait(id, value) {
    const pixels = decodePortrait(value);
    if (pixels) portraits.set(id, pixels);
    else portraits.delete(id);
    for (const label of document.querySelectorAll("[data-guest]")) {
        if (label.dataset.guest !== id) continue;
        drawPortrait(label);
    }
}

function members(users) {
    for (const label of log.querySelectorAll("[data-guest]")) {
        if (users.includes(label.dataset.guest)) continue;
        label.querySelector("canvas")?.remove();
        delete label.dataset.guest;
    }
    for (const id of portraits.keys()) {
        if (!users.includes(id)) updatePortrait(id, null);
    }
    element("count").textContent = "You’re " + selfId + " · " + users.length + " in room";
    const list = element("members");
    list.replaceChildren();
    for (const id of users) {
        if (id === selfId) continue;
        const row = document.createElement("div");
        row.className = "row";
        const label = document.createElement("span");
        label.textContent = id;
        label.dataset.guest = id;
        drawPortrait(label);
        const mute = document.createElement("button");
        function update() {
            mute.textContent = muted.has(id) ? "Unmute" : "Mute";
            mute.setAttribute("aria-label", mute.textContent + " " + id);
        }
        update();
        mute.onclick = () => {
            if (muted.has(id)) muted.delete(id);
            else muted.add(id);
            update();
        };
        row.append(label, mute);
        list.append(row);
    }
}

function panel(active) {
    element("extras").hidden = !active;
    element("add").setAttribute("aria-expanded", String(Boolean(active)));
    for (const [button, form] of [["invite", "invitation"], ["attach", "attachment"]]) {
        element(form).hidden = active !== button;
        element(button).setAttribute("aria-expanded", String(active === button));
    }
}

for (const [game, [name]] of Object.entries(chatProtocol.games)) {
    element("game").add(new Option(name, game));
}
const params = new URLSearchParams(location.hash.slice(1));
const suggested = params.get("game");
if (Object.hasOwn(chatProtocol.games, suggested)) {
    element("game").value = suggested;
    if (chatProtocol.validInvite(suggested, params.get("code"))) element("code").value = params.get("code");
    panel("invite");
}
element("add").onclick = () => panel(element("extras").hidden ? "menu" : null);
document.addEventListener("click", event => {
    if (!element("room").hidden && !event.target.closest("#extras, #add")) panel(null);
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !element("extras").hidden) {
        panel(null);
        element("add").focus();
    }
});
element("invite").onclick = () => panel(element("invitation").hidden ? "invite" : "menu");
element("attach").onclick = () => panel(element("attachment").hidden ? "attach" : "menu");
element("game").onchange = () => { element("code").value = ""; };

const disappearing = element("disappearing");
function updateRetention() {
    element("retention").textContent = disappearing.checked
        ? "Disappearing · Your new posts vanish after 5 minutes. People here can still save copies."
        : "Saved · Anyone who joins can read the last 100 saved posts.";
}
disappearing.onchange = updateRetention;
updateRetention();

function send(data) {
    if (socket?.readyState !== WebSocket.OPEN) return;
    if (loadingPortrait && data.type !== "portrait" && data.type !== "load-file") {
        statusLine.textContent = "Your picture is loading. Try sending again in a moment.";
        return;
    }
    statusLine.textContent = "";
    socket.send(JSON.stringify({ ...data, disappearing: disappearing.checked }));
}

element("invitation").onsubmit = (event) => {
    event.preventDefault();
    const game = element("game").value;
    const code = element("code").value.trim().toUpperCase();
    if (!chatProtocol.validInvite(game, code)) {
        statusLine.textContent = "Enter a valid " + chatProtocol.games[game][1] + "-character room code.";
        return;
    }
    send({ type: "invite", game, code });
};

function showInvite(bubble, { game, code }, mine) {
    if (!chatProtocol.validInvite(game, code)) return;
    const name = chatProtocol.games[game][0];
    bubble.append(name + " · Room " + code);
    if (mine) return;
    const join = document.createElement("button");
    join.textContent = "Join " + name;
    join.onclick = () => {
        if (parent === window) location.assign("/games/#game=" + game + "&code=" + code);
        else parent.postMessage({ type: "sisedu-join-game", game, code }, location.origin);
    };
    bubble.append(join);
}

element("attachment").onsubmit = async (event) => {
    event.preventDefault();
    const current = socket;
    const input = element("file");
    const file = input.files[0];
    const button = event.submitter || element("attachment").querySelector("button");
    button.disabled = true;
    const payload = await chatAttachments.prepareFile(file).catch(() => null);
    button.disabled = false;
    if (socket !== current || file !== input.files[0]) return;
    if (payload) send({ type: "file", ...payload });
    else statusLine.textContent = "Choose a nonempty UTF-8 text file or a PNG/JPEG within the size limit.";
};

function showStoredFile(bubble, event) {
    const load = document.createElement("button");
    load.textContent = event.kind === "text" ? "View TXT" : "View image";
    load.onclick = () => send({ type: "load-file", seq: event.seq });
    bubble.dataset.file = event.seq;
    bubble.append(load);
}

function removeBubble(bubble) {
    clearTimeout(bubble.expiryTimer);
    chatAttachments.release(bubble);
    bubble.remove();
}

const roomLink = element("room-link");

function updateRoom(room) {
    roomLink.hidden = true;
    roomLink.value = room ? location.origin + "/games/#chat=" + room : "";
    if (parent !== window) {
        parent.postMessage({ type: "sisedu-chat-room", room }, location.origin);
    } else {
        const url = new URL(location.href);
        url.searchParams.delete("chat");
        url.searchParams.delete("room");
        url.hash = room ? "chat=" + room : "";
        history.replaceState(history.state, "", url);
    }
}

element("copy-room").onclick = async () => {
    const link = roomLink.value;
    try {
        await navigator.clipboard.writeText(link);
        if (link === roomLink.value) statusLine.textContent = "Chatroom link copied.";
    } catch {
        if (link !== roomLink.value) return;
        roomLink.hidden = false;
        roomLink.select();
        statusLine.textContent = "Copy the selected link to share this room.";
    }
};

function receive({ data }) {
    const event = JSON.parse(data);
    if (event.type === "error") {
        statusLine.textContent = event.text;
    } else if (event.type === "joined") {
        selfId = event.id;
        portrait.disabled = !event.savedPortraits;
        portraitKey = "sisedu-plus:chat-picture:" + event.room;
        try {
            portrait.checked = !portrait.disabled && localStorage.getItem(portraitKey) === "1";
        } catch {
            portrait.checked = false;
        }
        if (portrait.checked) sharePortrait();
        updateRoom(event.room);
        element("room-name").textContent = "Chatroom " + event.room;
        element("lobby").hidden = true;
        element("room").hidden = false;
        element("room").querySelector("details").open = false;
        statusLine.textContent = portrait.disabled ? "This server needs an update to share pictures." : "";
        if (matchMedia("(pointer: fine)").matches && element("extras").hidden) element("message").focus();
    } else if (event.type === "portrait") {
        if (event.retry) {
            portrait.checked = Boolean(event.portrait);
            rememberPortrait(portrait.checked);
            statusLine.textContent = "Wait two seconds before sharing your picture again.";
        }
        updatePortrait(event.id, event.portrait);
    } else if (event.type === "members") {
        members(event.users);
    } else if (event.type === "history") {
        for (const entry of event.entries) showPost(entry, true);
        log.scrollTop = log.scrollHeight;
    } else if (event.type === "stored-file" && Number.isSafeInteger(event.seq)) {
        const bubble = log.querySelector('[data-file="' + event.seq + '"]');
        if (!bubble || muted.has(event.id)) return;
        delete bubble.dataset.file;
        bubble.querySelector("button").remove();
        chatAttachments.showFile(bubble, event, statusLine);
    } else if (["message", "invite", "file"].includes(event.type) && !muted.has(event.id)) {
        showPost(event, false);
    }
}

const localTime = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const localDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });

function postTime(sentAt) {
    const date = new Date(sentAt);
    const now = new Date();
    const time = document.createElement("time");
    time.dateTime = date.toISOString();
    time.title = date.toLocaleString();
    time.setAttribute("aria-label", time.title);
    let day = "";
    if (date.getFullYear() !== now.getFullYear()) day = date.toLocaleDateString() + " · ";
    else if (date.toDateString() !== now.toDateString()) day = localDate.format(date) + " · ";
    time.textContent = day + localTime.format(date);
    return time;
}

function showPost(event, saved) {
    const mine = !saved && event.id === selfId;
    const follow = !saved && (mine || log.scrollHeight - log.scrollTop - log.clientHeight < 48);
    const bubble = document.createElement("article");
    const author = document.createElement("strong");
    author.textContent = mine ? "You" : event.id;
    if (mine) bubble.className = "mine";
    if (Number.isSafeInteger(event.sentAt) && event.sentAt > 0 && event.sentAt <= 8640000000000000) {
        author.append(postTime(event.sentAt));
    } else if (saved) {
        author.append(" · Earlier");
    }
    if (event.portrait) {
        drawPortrait(author, decodePortrait(event.portrait));
    } else if (event.disappearing) {
        author.dataset.guest = event.id;
        drawPortrait(author);
    }
    if (event.disappearing) {
        author.append(" · Disappears in 5 min");
        bubble.expiryTimer = setTimeout(() => removeBubble(bubble), 300000);
    }
    bubble.append(author);
    if (event.type === "invite") showInvite(bubble, event, mine);
    else if (saved && event.type === "file") showStoredFile(bubble, event);
    else if (event.type === "file") chatAttachments.showFile(bubble, event, statusLine);
    else bubble.append(event.text);
    if (mine && event.type !== "message") {
        panel(null);
        if (event.type === "file") element("attachment").reset();
    }
    log.append(bubble);
    if (log.childElementCount > 100) removeBubble(log.firstElementChild);
    if (follow) log.scrollTop = log.scrollHeight;
    if (mine && element("message").value.trim() === event.text) element("message").value = "";
}

function connect(button) {
    if (socket) return;
    statusLine.textContent = "Connecting…";
    const url = new URL("/games/chat/socket", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    socket = new WebSocket(url, "chat." + button.dataset.room);
    socket.onmessage = receive;
    socket.onclose = (event) => {
        socket = null;
        updateRoom(null);
        element("lobby").hidden = false;
        element("room").hidden = true;
        element("message").value = "";
        panel(null);
        element("attachment").reset();
        while (log.firstElementChild) removeBubble(log.firstElementChild);
        element("members").replaceChildren();
        muted.clear();
        portraits.clear();
        loadingPortrait = false;
        portrait.checked = false;
        statusLine.textContent = event.reason || "You lost connection. Select a room to reconnect.";
        button.focus();
    };
}

for (const button of document.querySelectorAll("[data-room]")) {
    button.onclick = () => connect(button);
}
const initialRoom = chatProtocol.roomFromUrl(new URL(location.href));
if (initialRoom) connect(document.querySelector('[data-room="' + initialRoom + '"]'));
window.addEventListener("hashchange", () => {
    if (chatProtocol.roomFromUrl(new URL(location.href))) location.reload();
});

element("compose").onsubmit = (event) => {
    event.preventDefault();
    send({ text: element("message").value });
    element("message").focus();
};
element("leave").onclick = () => socket?.close(1000, "You left the room.");
window.addEventListener("pagehide", () => socket?.close());
