"use strict";

const form = document.querySelector("form");
const list = document.querySelector("section");
const statusLine = document.querySelector("#status");
const closeInbox = document.querySelector("#close");
let token;

function clearInbox() {
    token = "";
    form.reset();
    form.hidden = false;
    closeInbox.hidden = true;
    list.replaceChildren();
    statusLine.textContent = "";
}

async function request(id) {
    const response = await fetch("/plus/feedback", {
        method: id ? "DELETE" : "GET",
        credentials: "omit",
        headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
        body: id ? JSON.stringify({ id }) : undefined,
    });
    if (!response.ok) throw new Error();
    if (!id) return response.json();
}

form.onsubmit = async (event) => {
    event.preventDefault();
    token = document.querySelector("#token").value;
    form.reset();
    form.hidden = true;
    statusLine.textContent = "Loading…";
    try {
        const items = await request();
        if (!token) return;
        closeInbox.hidden = false;
        statusLine.textContent = items.length ? "" : "No feedback yet.";
        for (const item of items) {
            const article = document.createElement("article");
            const heading = document.createElement("strong");
            heading.textContent = item.kind + " · " + new Date(item.created).toLocaleString();
            const text = document.createElement("p");
            text.textContent = item.text;
            const remove = document.createElement("button");
            remove.textContent = "Delete";
            remove.onclick = async () => {
                if (remove.textContent === "Delete") {
                    remove.textContent = "Confirm deletion";
                    return;
                }
                try {
                    await request(item.id);
                    article.remove();
                    statusLine.textContent = "Feedback deleted.";
                } catch {
                    statusLine.textContent = "Couldn’t delete this entry. Try again.";
                }
            };
            article.append(heading, text, remove);
            list.append(article);
        }
    } catch {
        clearInbox();
        statusLine.textContent = "Couldn’t open the inbox. Check your token and connection.";
    }
};
closeInbox.onclick = clearInbox;
window.addEventListener("pagehide", clearInbox);
