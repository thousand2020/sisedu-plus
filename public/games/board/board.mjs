import { request, watch, replay } from "./lichess.mjs";
import { Chess } from "./chess.mjs";

const files = "abcdefgh";
const square = (index) => files[index % 8] + (8 - Math.floor(index / 8));
const chessPieces = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
// Shared silhouettes avoid platform emoji fonts overriding pawn colours.
const shapes = {
    p: "M17 31Q21 27 20 21A7 7 0 1 1 28 21Q27 27 31 31L34 36H14Z",
    r: "M12 7H17V12H21V7H27V12H31V7H36V17L32 21V30L35 36H13L16 30V21L12 17ZM13 17H35M16 21H32M16 30H32",
    n: "M12 36Q12 30 20 25L25 19L20 21L14 26L8 22L15 13L20 11L19 5L25 9L30 6L29 10Q39 16 36 36ZM19 15L20 15M12 21L13 20M28 15Q35 21 32 30",
    b: "M19 30Q9 21 24 9Q39 21 29 30L35 36H13ZM19 30H29M28 14L22 21M24 9A3 3 0 1 1 24.01 9Z",
    q: "M15 31L8 14L18 23L16 10L24 22L32 10L30 23L40 14L33 31L35 36H13ZM15 31Q24 27 33 31",
    k: "M16 30C3 15 16 10 24 20C32 10 45 15 32 30L35 36H13ZM16 30Q24 26 32 30M24 5V26M19 10H29",
};

function chessSymbol(piece) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 48 48");
    svg.classList.add(piece.color === "w" ? "white-piece" : "black-piece");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", shapes[piece.type] + " M13 36H35L38 42H10Z");
    svg.append(path);
    return svg;
}

const game = new URLSearchParams(location.search).get("game");
const checkers = game === "checkers";
const bot = game === "bot-easy" || game === "bot-hard";
const daily = game === "lichess";
const spectator = ["lichess-tv", "lichess-blitz", "lichess-replay"].includes(game);
let solution = [];
let feedback = "";
const chess = checkers ? null : new Chess();
const board = document.querySelector("#board");
const status = document.querySelector("#status");
const promotion = document.querySelector("#promotion");
document.querySelector("#title").textContent = daily ? "Lichess · Daily puzzle" : checkers ? "Checkers" : bot ? "Chess · You play White" : "Chess";

let selected = null;
let redTurn = false;
let mustContinue = false;
let pendingPromotion;
const pieces = Array.from({ length: 64 }, (_, index) => {
    const row = Math.floor(index / 8);
    return (row + index % 8) % 2 && (row < 3 || row > 4) ? { red: row > 4, king: false } : null;
});
const cells = Array.from({ length: 64 }, (_, index) => {
    const cell = document.createElement("button");
    cell.type = "button";
    cell.className = (Math.floor(index / 8) + index % 8) % 2 ? "square dark" : "square";
    cell.dataset.square = square(index);
    cell.addEventListener("click", () => choose(index));
    board.append(cell);
    return cell;
});

function checkerMoves(from, jumpsOnly = false) {
    const piece = pieces[from];
    if (!piece || piece.red !== redTurn) return [];
    const row = Math.floor(from / 8);
    const col = from % 8;
    const moves = [];
    for (const dy of piece.king ? [-1, 1] : [piece.red ? -1 : 1]) {
        for (const dx of [-1, 1]) {
            const adjacentRow = row + dy;
            const adjacentCol = col + dx;
            if (adjacentRow < 0 || adjacentRow > 7 || adjacentCol < 0 || adjacentCol > 7) continue;
            const adjacent = adjacentRow * 8 + adjacentCol;
            if (!pieces[adjacent]) {
                if (!jumpsOnly) moves.push({ from, to: adjacent });
                continue;
            }
            const targetRow = adjacentRow + dy;
            const targetCol = adjacentCol + dx;
            const to = targetRow * 8 + targetCol;
            if (pieces[adjacent].red !== piece.red && targetRow >= 0 && targetRow < 8 &&
                targetCol >= 0 && targetCol < 8 && !pieces[to]) {
                moves.push({ from, to, capture: adjacent });
            }
        }
    }
    return moves;
}

function allCheckerMoves() {
    if (mustContinue) return checkerMoves(selected, true);
    const moves = pieces.flatMap((piece, index) => piece ? checkerMoves(index) : []);
    const captures = moves.filter((move) => move.capture !== undefined);
    return captures.length ? captures : moves;
}

function movesFrom(index) {
    if (index === null) return [];
    return checkers
        ? allCheckerMoves().filter((move) => move.from === index)
        : chess.moves({ square: square(index), verbose: true });
}

async function loadBroadcast() {
    board.hidden = true;
    board.inert = true;
    const recorded = game === "lichess-replay";
    document.querySelector("#title").textContent = recorded ? "Lichess · Blitz replay" : "Lichess TV";
    status.textContent = "Loading game…";
    function update(fen, caption, move) {
        if (!recorded) chess.load(fen);
        board.hidden = false;
        render();
        for (const cell of cells) cell.classList.toggle("last", Boolean(move?.includes(cell.dataset.square)));
        status.textContent = caption;
    }
    try {
        if (recorded) await replay(chess, update);
        else await watch(game, update);
    } catch {
        status.textContent = "Game unavailable or disconnected. Select Restart to reconnect.";
    }
}

async function loadPuzzle() {
    board.hidden = true;
    status.textContent = "Loading today’s puzzle…";
    try {
        const response = await request("/api/puzzle/daily");
        const { game, puzzle } = await response.json();
        chess.loadPgn(game.pgn);
        if (!puzzle.solution?.length) throw new Error("Missing solution");
        solution = puzzle.solution;
        if (chess.turn() === "b") board.append(...cells.slice().reverse());
        board.hidden = false;
        render();
    } catch {
        status.textContent = "Couldn’t load the daily puzzle. Try Select Restart to reconnect.";
    }
}

function playChessMove(move) {
    chess.move(move);
    if (bot && !chess.isGameOver()) {
        setTimeout(() => {
            chess.move(botReply());
            render();
        }, 300);
    }
    if (!daily) return;
    if (move.from + move.to + (move.promotion || "") !== solution[0] && !chess.isCheckmate()) {
        chess.undo();
        feedback = "Try another move.";
        return;
    }
    solution.shift();
    if (chess.isCheckmate()) solution = [];
    if (solution.length) {
        const reply = solution.shift();
        chess.move({ from: reply.slice(0, 2), to: reply.slice(2, 4), promotion: reply[4] });
    }
    feedback = solution.length ? "Correct! Keep going." : "Puzzle solved!";
}

function botReply() {
    const value = { p: 1, n: 3, b: 3, r: 5, q: 9 };
    const gain = (move) => move.san.endsWith("#") ? 1000 :
        (value[move.captured] || 0) + (value[move.promotion] || 1) - 1;
    const moves = chess.moves({ verbose: true });
    if (game === "bot-easy") return moves[Math.floor(Math.random() * moves.length)];
    let best = -Infinity;
    let choice;
    for (const move of moves) {
        chess.move(move);
        const risk = Math.max(0, ...chess.moves({ verbose: true }).map(gain));
        const score = gain(move) - risk + (chess.isCheck() ? 0.3 : 0)
            + (/[de][45]/.test(move.to) ? 0.2 : 0) + Math.random() * 0.15;
        chess.undo();
        if (score > best) {
            best = score;
            choice = move;
        }
    }
    return choice;
}

function choose(index) {
    if (bot && chess.turn() === "b") return;
    if (daily && !solution.length) return;
    if (chess?.isGameOver()) return;
    const moves = movesFrom(selected).filter((move) => move.to === (checkers ? index : square(index)));
    if (moves.length) {
        const move = moves[0];
        if (checkers) {
            const piece = pieces[move.from];
            pieces[move.from] = null;
            pieces[index] = piece;
            if (move.capture !== undefined) pieces[move.capture] = null;
            const crowned = !piece.king && (piece.red ? index < 8 : index >= 56);
            if (crowned) piece.king = true;
            mustContinue = move.capture !== undefined && !crowned && checkerMoves(index, true).length > 0;
            if (mustContinue) {
                selected = index;
            } else {
                selected = null;
                redTurn = !redTurn;
            }
        } else if (move.promotion) {
            pendingPromotion = { from: move.from, to: move.to };
            promotion.returnValue = "";
            promotion.showModal();
        } else {
            playChessMove(move);
            selected = null;
        }
    } else if (!mustContinue) {
        selected = index !== selected && movesFrom(index).length ? index : null;
    }
    render();
}

// The game sandbox blocks form submission, including method="dialog".
for (const button of promotion.querySelectorAll("button")) {
    button.addEventListener("click", () => promotion.close(button.value));
}

promotion.addEventListener("close", () => {
    if (promotion.returnValue && pendingPromotion) {
        playChessMove({ ...pendingPromotion, promotion: promotion.returnValue });
        selected = null;
        render();
    }
    pendingPromotion = null;
});

function render() {
    const targets = new Set(movesFrom(selected).map((move) => checkers ? square(move.to) : move.to));
    cells.forEach((cell, index) => {
        const coordinate = square(index);
        const piece = checkers ? pieces[index] : chess.get(coordinate);
        const label = !piece ? "empty" : checkers
            ? `${piece.red ? "red" : "black"} ${piece.king ? "king" : "checker"}`
            : `${piece.color === "w" ? "white" : "black"} ${chessPieces[piece.type]}`;
        cell.setAttribute("aria-label", `${coordinate}, ${label}`);
        cell.setAttribute("aria-pressed", String(index === selected));
        cell.classList.toggle("legal", targets.has(coordinate));
        cell.classList.toggle("occupied", Boolean(piece));
        cell.replaceChildren();
        if (piece) {
            const symbol = checkers ? document.createElement("span") : chessSymbol(piece);
            symbol.setAttribute("aria-hidden", "true");
            if (checkers) {
                symbol.className = piece.red ? "checker red" : "checker";
                if (piece.king) symbol.textContent = "♛";
            }
            cell.append(symbol);
        }
    });

    if (spectator) return;
    if (checkers) {
        const moves = allCheckerMoves();
        const turn = redTurn ? "Red" : "Black";
        status.textContent = !moves.length ? `${redTurn ? "Black" : "Red"} wins.`
            : mustContinue ? `${turn} must continue the jump.`
            : `${turn} to move.${moves[0].capture !== undefined ? " A jump is required." : ""}`;
    } else {
        const turn = chess.turn() === "w" ? "White" : "Black";
        if (daily) {
            status.textContent = feedback || turn + " to move. Find the best move.";
            return;
        }
        status.textContent = chess.isCheckmate() ? `Checkmate. ${turn === "White" ? "Black" : "White"} wins.`
            : chess.isDraw() ? "Draw." : `${turn} to move.${chess.isCheck() ? " Check." : ""}`;
    }
}

if (spectator) loadBroadcast();
else if (daily) loadPuzzle();
else render();
