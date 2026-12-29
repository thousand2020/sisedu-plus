// Cross-origin frames cannot report their content size. Give each player enough
// layout space for its controls, then scale the whole viewport uniformly.
function playerLayout(game, width, height) {
    // Keep Phaser's canvas stable across rotations and fullscreen transitions.
    if (game === "webdashers") {
        const unit = Math.max(72, Math.ceil(Math.min(width / 16, height / 9)));
        return { width: unit * 16, height: unit * 9, scale: Math.min(width / 16, height / 9) / unit };
    }
    const portrait = height > width * 1.15;
    let minimum = portrait ? [360, 560] : [640, 420];
    switch (game) {
        case "skribbl":
            minimum = [960, 720];
            break;
        case "jinxed":
            minimum = portrait ? [420, 800] : [1024, 700];
            break;
        case "moomoo":
        case "eaglercraft":
        case "fortnite":
        case "krunker":
            minimum = [960, 600];
            break;
        case "neal":
            minimum = [400, 540];
            break;
        case "drift-n-nitro":
        case "flip-duel":
        case "basket-random":
        case "soccer-random":
        case "tic-tac-toe":
            minimum = [720, 405];
            break;
    }
    if (game.startsWith("easyfun-")) minimum = [960, 600];
    if (game.startsWith("quenq-")) minimum = [800, 450];
    const [minWidth, minHeight] = minimum;
    const scale = Math.min(1, width / minWidth, height / minHeight);
    // Avoid very tall or very wide render buffers on rotated phones.
    return {
        width: Math.min(Math.max(minWidth, Math.floor(width / scale)), Math.max(width, minWidth * 1.25)),
        height: Math.min(Math.max(minHeight, Math.floor(height / scale)), Math.max(height, minHeight * 1.25)),
        scale,
    };
}

function createPlayerFit(stage, frame) {
    const observer = new ResizeObserver(() => {
        if (!stage.dataset.game || !stage.clientWidth || !stage.clientHeight) return;
        const layout = playerLayout(stage.dataset.game, stage.clientWidth, stage.clientHeight);
        frame.style.width = layout.width + "px";
        frame.style.height = layout.height + "px";
        frame.style.setProperty("--player-scale", layout.scale);
    });
    return game => {
        observer.disconnect();
        frame.style.removeProperty("width");
        frame.style.removeProperty("height");
        frame.style.removeProperty("--player-scale");
        if (game) {
            stage.dataset.game = game;
            observer.observe(stage);
        } else {
            delete stage.dataset.game;
        }
    };
}
