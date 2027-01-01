"use strict";

const element = (id) => document.getElementById(id);
const statusLine = element("status");
const log = element("log");
const muted = new Set();
let socket;
let selfId;

function members(users) {
    element("count").textContent = "You’re " + selfId + " · " + users.length + " in room";
    const list = element("members");
    list.replaceChildren();
    for (const id of users) {
        if (id === selfId) continue;
        const row = document.createElement("div");
        row.className = "row";
        const label = document.createElement("span");
        label.textContent = id;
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
element("invite").onclick = () => panel(element("invitation").hidden ? "invite" : null);
element("attach").onclick = () => panel(element("attachment").hidden ? "attach" : null);
element("game").onchange = () => { element("code").value = ""; };

const disappearing = element("disappearing");
function updateRetention() {
    element("retention").textContent = disappearing.checked
        ? "Only people here now see your posts. They can still save copies."
        : "Anyone who joins can see the last 100 saved posts.";
}
disappearing.onchange = updateRetention;
updateRetention();

function send(data) {
    if (socket?.readyState !== WebSocket.OPEN) return;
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
        updateRoom(event.room);
        element("room-name").textContent = "Chatroom " + event.room;
        element("lobby").hidden = true;
        element("room").hidden = false;
        element("room").querySelector("details").open = false;
        statusLine.textContent = "This room is public. Keep personal details private.";
        element("message").focus();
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

function showPost(event, saved) {
    const mine = !saved && event.id === selfId;
    const follow = !saved && (mine || log.scrollHeight - log.scrollTop - log.clientHeight < 48);
    const bubble = document.createElement("article");
    const author = document.createElement("strong");
    author.textContent = mine ? "You" : event.id;
    if (mine) bubble.className = "mine";
    if (saved) author.append(" · Earlier");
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
