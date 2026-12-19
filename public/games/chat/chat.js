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

function receive({ data }) {
    const event = JSON.parse(data);
    if (event.type === "error") {
        statusLine.textContent = event.text;
    } else if (event.type === "joined") {
        selfId = event.id;
        element("room-name").textContent = "Chatroom " + event.room;
        element("lobby").hidden = true;
        element("room").hidden = false;
        element("room").querySelector("details").open = false;
        statusLine.textContent = "Public room. Keep personal details private.";
        element("message").focus();
    } else if (event.type === "members") {
        members(event.users);
    } else if (event.type === "message" && !muted.has(event.id)) {
        const mine = event.id === selfId;
        const follow = mine || log.scrollHeight - log.scrollTop - log.clientHeight < 48;
        const bubble = document.createElement("article");
        const author = document.createElement("strong");
        author.textContent = mine ? "You" : event.id;
        if (mine) bubble.className = "mine";
        bubble.append(author, event.text);
        log.append(bubble);
        if (log.childElementCount > 100) log.firstElementChild.remove();
        if (follow) log.scrollTop = log.scrollHeight;
        if (mine && element("message").value.trim() === event.text) element("message").value = "";
    }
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
        element("lobby").hidden = false;
        element("room").hidden = true;
        element("message").value = "";
        log.replaceChildren();
        element("members").replaceChildren();
        muted.clear();
        statusLine.textContent = event.reason || "Disconnected. Check your connection and try again.";
        button.focus();
    };
}

for (const button of document.querySelectorAll("[data-room]")) {
    button.onclick = () => connect(button);
}
element("compose").onsubmit = (event) => {
    event.preventDefault();
    if (socket?.readyState !== WebSocket.OPEN) return;
    statusLine.textContent = "";
    socket.send(JSON.stringify({ text: element("message").value }));
    element("message").focus();
};
element("leave").onclick = () => socket?.close(1000, "You left the room.");
window.addEventListener("pagehide", () => socket?.close());
