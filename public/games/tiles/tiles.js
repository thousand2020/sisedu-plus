const cascade = new URLSearchParams(location.search).get("game") === "cascade";
const width = 7;
const height = cascade ? 11 : 7;
const colors = ["#7ee8bd", "#ffaf69", "#84bfff", "#fa86a7", "#d3a4ff"];
const symbols = ["●", "▲", "◆", "♥", "✚"];
const grid = document.querySelector("#grid");
const tray = document.querySelector("#tray");
const controls = document.querySelector("#controls");
const cells = Array(width * height).fill(null);
let score = 0;
let done = false;
const random = (count) => Math.floor(Math.random() * count);
grid.style.gridTemplateColumns = "repeat(7,1fr)";
grid.style.width = cascade ? "min(100%,max(140px, calc(63dvh - 86px)))" : "min(100%,max(155px,100dvh - 174px))";
const buttons = cells.map((_, index) => {
    const button = document.createElement("button");
    button.disabled = cascade;
    button.ariaLabel = "Row " + (1 + Math.floor(index / width)) + ", column " + (1 + index % width);
    grid.append(button);
    return button;
});

function paint(hint, falling = []) {
    document.querySelector("h1").textContent = (cascade ? "Cascade" : "Pocket Mosaic") + " · " + score;
    document.querySelector("p").textContent = done ? "Game over. Restart to play again." : hint;
    buttons.forEach((button, i) => {
        const color = cells[i];
        button.className = color === null ? "" : "gem";
        button.style.background = colors[color] || "";
        button.textContent = cascade && color !== null ? symbols[color] : "";
    });
    for (const [i, color] of falling) {
        buttons[i].className = "fall gem";
        buttons[i].style.background = colors[color];
        buttons[i].textContent = symbols[color];
    }
}

function mosaic() {
    const shapes = [[0], [0,1], [0,7], [0,1,7], [0,1,2], [0,7,14], [0,1,7,8], [0,7,8], [0,1,2,8], [0,1,8], [0,8,16]];
    const pieces = Array.from({ length:3 }, () => shapes[random(shapes.length)]);
    let selected = 0;
    const fits = (piece, i) => piece.every(offset => i % width + offset % width < width && cells[i + offset] === null);
    function draw(hint = "Choose a piece, then tap where its first tile goes. Fill a row or column to clear it.") {
        tray.replaceChildren();
        pieces.forEach((piece, index) => {
            const button = document.createElement("button");
            button.style.background = "#293857";
            button.ariaPressed = String(selected === index);
            button.ariaLabel = "Piece " + (index + 1);
            button.disabled = done;
            for (const offset of piece) {
                const tile = document.createElement("i");
                tile.style.gridArea = (1 + Math.floor(offset / width)) + " / " + (1 + offset % width);
                tile.style.background = colors[index];
                button.append(tile);
            }
            button.onclick = () => {
                selected = index;
                draw();
            };
            tray.append(button);
        });
        paint(hint);
    }
    buttons.forEach((button, i) => {
        button.onclick = () => {
            if (done) return;
            const piece = pieces[selected];
            if (!fits(piece, i)) return draw("That won’t fit. Try another cell or piece.");
            for (const offset of piece) cells[i + offset] = selected;
            score += piece.length;
            const full = new Set();
            for (let n = 0; n < width; n++) {
                for (const step of [1, width]) {
                    const line = Array.from({ length:width }, (_, k) => (step === 1 ? n * width : n) + k * step);
                    if (line.every(j => cells[j] !== null)) line.forEach(j => full.add(j));
                }
            }
            for (const j of full) cells[j] = null;
            score += full.size * 3;
            pieces[selected] = shapes[random(shapes.length)];
            done = !pieces.some(p => cells.some((_, j) => fits(p, j)));
            draw();
        };
    });
    draw();
}

// Find connected groups, then let each column settle before scoring the next chain.
function settle() {
    for (let chain = 1; ; chain++) {
        const seen = new Set();
        const matches = [];
        cells.forEach((color, i) => {
            if (color === null || seen.has(i)) return;
            const group = [i];
            seen.add(i);
            for (const j of group) {
                for (const k of [j - width, j + width, j - 1, j + 1]) {
                    if (Math.abs(k % width - j % width) > 1 || cells[k] !== color || seen.has(k)) continue;
                    seen.add(k);
                    group.push(k);
                }
            }
            if (group.length >= 4) matches.push(...group);
        });
        if (!matches.length) return;
        score += matches.length * chain * 10;
        for (const i of matches) cells[i] = null;
        for (let x = 0; x < width; x++) {
            let next = cells.length - width + x;
            for (let i = next; i >= 0; i -= width) {
                if (cells[i] === null) continue;
                const gem = cells[i];
                cells[i] = null;
                cells[next] = gem;
                next -= width;
            }
        }
    }
}

function startCascade() {
    controls.hidden = false;
    tray.hidden = true;
    let top = 3;
    let gems = [random(5), random(5), random(5)];
    let paused = false;
    const fits = i => gems.every((_, n) => cells[i + n * width] === null);
    const falling = () => gems.map((color, n) => [top + n * width, color]);
    function act(action) {
        if (done) return;
        if (action === "p") {
            paused = !paused;
            controls.lastElementChild.textContent = paused ? "Resume" : "Pause";
        }
        if (paused) return paint("Paused", falling());
        if (action === "ArrowUp") gems.unshift(gems.pop());
        if (action === "ArrowLeft" && top % width && fits(top - 1)) top--;
        if (action === "ArrowRight" && top % width < width - 1 && fits(top + 1)) top++;
        if (action === " ") while (fits(top + width)) top += width;
        if (action === "ArrowDown" || action === " ") {
            if (fits(top + width)) top += width;
            else {
                for (const [i, color] of falling()) cells[i] = color;
                settle();
                top = 3;
                gems = [random(5), random(5), random(5)];
                done = !fits(top);
            }
        }
        paint("Connect 4 matching gems. ↑ cycles colors · Space drops.", done ? [] : falling());
    }
    const keys = ["ArrowLeft", "ArrowUp", "ArrowRight", " ", "p"];
    Array.from(controls.children).forEach((button, i) => button.onclick = () => act(keys[i]));
    window.onkeydown = event => {
        if (!keys.includes(event.key) && event.key !== "ArrowDown") return;
        event.preventDefault();
        act(event.key);
    };
    document.onvisibilitychange = () => {
        if (document.hidden && !paused) act("p");
    };
    act();
    const timer = setInterval(() => {
        if (done) clearInterval(timer);
        else if (!paused) act("ArrowDown");
    }, 850);
}

if (cascade) startCascade();
else mosaic();
