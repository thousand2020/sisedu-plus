const sketch = new URLSearchParams(location.search).get("game") === "sketch";
const prefix = sketch ? "party-sketch-" : "party-rare-";
const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const play = document.querySelector("#play");
const room = document.querySelector("#room");
document.querySelector("h1").textContent = sketch ? "Sketch Relay" : "Odd One In";
const topics = ["An animal with stripes", "An island country", "A fruit with seeds", "A city in Asia",
    "A ball sport", "A musical instrument", "A word ending in Y", "Something you can recycle",
    "A planet", "A food you eat cold", "A green vegetable", "A colour starting with B"]
    .sort(() => Math.random() - 0.5);
let peer;
let channel;
let code;
let turn = 0;
let stage = "lobby";
let players = [null];
let chains;
let answers = new Map();
let scores;

function element(tag, text, parent = play) {
    const node = document.createElement(tag);
    node.textContent = text;
    parent.append(node);
    return node;
}

function button(label, click, parent) {
    const node = element("button", label, parent);
    node.onclick = click;
}

function field(label, submit, length = 64) {
    const form = element("div", "");
    form.className = "row";
    const input = element("input", "", form);
    input.placeholder = label;
    input.ariaLabel = label;
    input.maxLength = length;
    input.required = true;
    input.autocomplete = "off";
    const send = () => {
        if (input.value.trim()) submit(input.value.trim());
    };
    button(length === 6 ? "Join" : "Submit", send, form);
    input.onkeydown = event => {
        if (event.key === "Enter" && !event.isComposing) send();
    };
}

function home(message = "") {
    peer?.destroy();
    channel = null;
    players = [null];
    stage = "lobby";
    room.textContent = message;
    play.replaceChildren();
    element("p", sketch ? "Write a phrase, swap drawings and guess what changed." :
        "Five categories. Score a point for each answer nobody else gives. Check each other’s answers!");
    element("p", "2–8 players. Anyone with the code can join and see the results.");
    button("Create room", () => connect());
    element("p", "or enter a friend’s code");
    field("Room code", value => {
        if (/^[A-HJ-NP-Z2-9]{6}$/i.test(value)) connect(value.toUpperCase());
        else room.textContent = "Check the six-character code.";
    }, 6);
}

function connect(joinCode) {
    play.replaceChildren();
    code = joinCode || Array.from(crypto.getRandomValues(new Uint8Array(6)), n => alphabet[n % 32]).join("");
    room.textContent = "Connecting…";
    peer = new TablePeer(joinCode ? undefined : prefix + code);
    peer.on("error", () => home("Couldn’t open room. Check your connection and code."));
    peer.on("disconnected", () => home("Room disconnected."));
    if (joinCode) {
        channel = peer.connect(prefix + code);
        channel.on("data", show);
        channel.on("close", () => home("Room closed, full or already playing."));
        return;
    }
    peer.on("open", lobby);
    peer.on("connection", guest => {
        if (stage !== "lobby" || players.length >= 8) {
            guest.on("open", () => guest.close());
            return;
        }
        guest.on("open", () => {
            players.push(guest);
            lobby();
        });
        guest.on("data", data => accept(guest, data));
        guest.on("close", () => {
            players = players.filter(player => player !== guest);
            lobby("A player left. Start a new game.");
        });
    });
}

// Only the host keeps the full chains. Each player receives a single prompt per turn.
function broadcast(state, extra = () => ({})) {
    players.forEach((player, index) => {
        const packet = { ...state, seat:index + 1, count:players.length, ...extra(index) };
        if (player) player.send(packet);
        else show(packet);
    });
}

function lobby(message = "") {
    stage = "lobby";
    broadcast({ stage, message });
}

function start() {
    turn = 0;
    scores = players.map(() => 0);
    chains = players.map(() => []);
    round();
}

function round() {
    answers.clear();
    stage = !sketch ? "text" : turn % 2 ? "draw" : "text";
    broadcast({ stage, turn }, i => ({
        prompt: sketch ? chains[(i - turn + players.length) % players.length].at(-1) : topics[turn],
    }));
}

function accept(player, packet) {
    if (!players.includes(player) || answers.has(player) || packet?.turn !== turn || !["text", "draw"].includes(stage)) return;
    const value = packet.value;
    if (typeof value !== "string" || !value.trim()) return;
    if (stage === "draw" ? !validImage(value) : value.length > 64) return;
    answers.set(player, value);
    if (answers.size !== players.length) return;
    const values = players.map(p => answers.get(p));
    if (sketch) {
        values.forEach((value, i) => chains[(i - turn + players.length) % players.length].push(value));
        // Finish on a guess, including for two players.
        if (++turn < (players.length | 1)) return round();
        stage = "gallery";
        reveal(0);
    } else {
        const keys = values.map(v => v.normalize("NFKC").toLowerCase().replace(/[\p{P}\s]/gu, ""));
        keys.forEach((key, i) => {
            if (key && keys.indexOf(key) === keys.lastIndexOf(key)) scores[i]++;
        });
        stage = "scores";
        broadcast({ stage, scores, values, turn, prompt:topics[turn] });
    }
}

function reveal(index) {
    broadcast({ stage, index, chain:chains[index] });
}

function validImage(value) {
    return typeof value === "string" && value.length < 28500 && /^data:image\/png;base64,[a-zA-Z0-9+/]+=*$/.test(value);
}

function drawing(send) {
    const canvas = element("canvas", "");
    canvas.width = 360;
    canvas.height = 240;
    const pen = canvas.getContext("2d");
    pen.lineCap = "round";
    pen.lineWidth = 5;
    pen.strokeStyle = "#1d2950";
    let drawn = false;
    function stroke(event) {
        if (!canvas.hasPointerCapture(event.pointerId)) return;
        const x = event.offsetX * canvas.width / canvas.clientWidth;
        const y = event.offsetY * canvas.height / canvas.clientHeight;
        if (event.type === "pointerdown") pen.moveTo(x, y);
        pen.lineTo(x, y);
        drawn = true;
        pen.stroke();
    }
    canvas.onpointerdown = event => {
        canvas.setPointerCapture(event.pointerId);
        pen.beginPath();
        stroke(event);
    };
    canvas.onpointermove = stroke;
    const row = element("div", "");
    row.className = "row";
    button("Clear", () => {
        pen.clearRect(0, 0, canvas.width, canvas.height);
        drawn = false;
    }, row);
    button("Send drawing", () => {
        if (!drawn) return;
        const data = canvas.toDataURL();
        if (validImage(data)) send(data);
        else room.textContent = "This drawing is too large to send. Clear it and use fewer strokes.";
    }, row);
}

function picture(value, parent) {
    if (validImage(value)) element("img", "", parent).src = value;
}

function show(state) {
    const { stage, seat, count, turn, prompt } = state;
    room.textContent = "Room " + code + " · Player " + seat + " of " + count;
    play.replaceChildren();
    if (stage === "lobby") {
        element("p", state.message || "Share the code with friends playing the same game.");
        if (!channel && count >= 2) button("Start game", start);
        else element("p", channel ? "Waiting for host…" : "Waiting for another player…");
        button("Leave", () => home());
    } else if (stage === "gallery") {
        element("p", "Chain " + (state.index + 1) + " of " + count);
        state.chain.forEach((value, i) => {
            const card = element("article", "Player " + ((state.index + i) % count + 1));
            if (i % 2) picture(value, card);
            else element("p", value, card);
        });
        if (!channel) {
            if (state.index + 1 < count) button("Next chain", () => reveal(state.index + 1));
            else button("Back to lobby", () => lobby());
        }
    } else if (stage === "scores") {
        element("p", prompt + (turn === 4 ? " · Final scores" : ""));
        state.values.forEach((value, i) => element("article", "P" + (i + 1) + " · " + value + " · Total " + state.scores[i]));
        if (!channel) button(turn === 4 ? "Back to lobby" : "Next round", next);
    } else {
        const send = value => {
            play.replaceChildren();
            element("p", "Waiting for the other players…");
            if (channel) channel.send({ turn, value });
            else accept(null, { turn, value });
        };
        if (stage === "draw") {
            element("p", "Draw “" + prompt + "”");
            drawing(send);
        } else {
            if (!sketch) element("p", "Round " + (turn + 1) + " / 5 · " + prompt);
            else if (turn) picture(prompt);
            field(sketch ? turn ? "Guess the drawing" : "Write a phrase" : "Your answer", send);
        }
    }
}

function next() {
    if (++turn === 5) lobby();
    else round();
}

const invitedRoom = new URLSearchParams(location.hash.slice(1)).get("invite");
if (/^[A-HJ-NP-Z2-9]{6}$/.test(invitedRoom)) connect(invitedRoom);
else home();
