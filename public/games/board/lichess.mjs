// Lichess public API. Fetch only the mode selected by the player.
export async function request(path, signal = AbortSignal.timeout(12000)) {
    const response = await fetch("https://lichess.org" + path, {
        credentials: "omit", referrerPolicy: "no-referrer", signal,
    });
    if (!response.ok) throw new Error("Lichess unavailable");
    return response;
}

export async function watch(channel, update) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    window.addEventListener("pagehide", () => controller.abort(), { once: true });
    try {
        const response = await request(channel === "lichess-blitz" ? "/api/tv/blitz/feed" : "/api/tv/feed", controller.signal);
        const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
        let pending = "";
        let players;
        while (true) {
            const { value, done } = await reader.read();
            if (done) throw new Error("Broadcast ended");
            pending += value;
            const lines = pending.split("\n");
            pending = lines.pop();
            for (const line of lines) {
                if (!line.trim()) continue;
                const { t, d } = JSON.parse(line);
                if (t === "featured") players = d.players.map((player) => player.user?.name || player.color).join(" vs ");
                if (t !== "featured" && t !== "fen") continue;
                clearTimeout(timer);
                update(d.fen, players, d.lm);
            }
        }
    } finally {
        clearTimeout(timer);
        controller.abort();
    }
}

export async function replay(chess, update) {
    const response = await request("/game/export/MPJcy1JW");
    chess.loadPgn(await response.text());
    const moves = chess.history({ verbose: true });
    chess.reset();
    const controls = document.querySelector("#replay");
    const [previous, next] = controls.querySelectorAll("button");
    let index = 0;
    function draw() {
        previous.disabled = index === 0;
        next.disabled = index === moves.length;
        const last = moves[index - 1];
        update(chess.fen(), `${index} / ${moves.length} · ${last?.san || "Starting position"}`, last?.lan);
    }
    previous.onclick = () => {
        chess.undo();
        index--;
        draw();
    };
    next.onclick = () => {
        chess.move(moves[index++]);
        draw();
    };
    controls.hidden = false;
    draw();
}
