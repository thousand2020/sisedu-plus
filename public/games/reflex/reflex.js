const memory = new URLSearchParams(location.search).get("game") === "human";
const message = document.querySelector("p");
const start = document.querySelector("#start");
const arena = document.querySelector("#arena");
document.querySelector("h1").textContent = memory ? "Human Check" : "Flash Tag";
message.textContent = memory ? "Memorize the numbered tiles. Tap them in order once they disappear."
    : "Tag the mint circles for 20 seconds. Red crosses cost a point.";
const tiles = Array.from({ length:16 }, (_, i) => {
    const tile = document.createElement("button");
    tile.ariaLabel = "Tile " + (i + 1);
    arena.append(tile);
    return tile;
});
let order;
let score;
let level;
let timer;
let endTime;

function clear() {
    for (const tile of tiles) {
        tile.className = "";
        tile.textContent = "";
        tile.disabled = true;
    }
}

function finish(text) {
    clearInterval(timer);
    clear();
    arena.hidden = true;
    message.textContent = text;
    start.textContent = "Play again";
    start.hidden = false;
}

function round() {
    clear();
    order = tiles.slice();
    for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
    }
    order.length = memory ? level : 3;
    order.forEach((tile, index) => {
        tile.className = memory || !index ? "lit" : "decoy";
        tile.textContent = memory ? index + 1 : index ? "×" : "●";
        tile.disabled = memory;
    });
    if (!memory) return;
    message.textContent = "Remember the order · " + level + " tiles";
    setTimeout(() => {
        clear();
        message.textContent = "Tap 1 through " + level;
        tiles.forEach(tile => tile.disabled = false);
    }, 700 + level * 300);
}

tiles.forEach(tile => {
    tile.onclick = () => {
        if (!memory) {
            score += tile === order[0] ? 1 : -1;
            round();
        } else if (tile !== order.shift()) {
            finish("Missed one! You cleared " + (level - 3) + " rounds.");
        } else {
            tile.disabled = true;
            tile.className = "lit";
            tile.textContent = level - order.length;
            if (!order.length) {
                if (++level > 10) finish("Human verified! All eight rounds cleared.");
                else round();
            }
        }
    };
});

start.onclick = () => {
    start.hidden = true;
    arena.hidden = false;
    score = 0;
    level = 3;
    round();
    if (!memory) {
        endTime = performance.now() + 20000;
        timer = setInterval(() => {
            const seconds = Math.ceil((endTime - performance.now()) / 1000);
            if (seconds <= 0) finish("Time up! Final score " + score);
            else message.textContent = score + (score === 1 ? " point · " : " points · ") + seconds + " s";
        }, 100);
    }
};
arena.hidden = true;
