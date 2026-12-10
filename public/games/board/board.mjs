import { Chess } from "./chess.mjs";

const files = "abcdefgh";
const square = (index) => files[index % 8] + (8 - Math.floor(index / 8));
const chessPieces = { k: "king", q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" };
const chessSymbols = { k: "♚", q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
const checkers = new URLSearchParams(location.search).get("game") === "checkers";
const chess = checkers ? null : new Chess();
const board = document.querySelector("#board");
const status = document.querySelector("#status");
const promotion = document.querySelector("#promotion");
document.querySelector("#title").textContent = checkers ? "Checkers" : "Chess";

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

function choose(index) {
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
            chess.move(move);
            selected = null;
        }
    } else if (!mustContinue) {
        selected = index !== selected && movesFrom(index).length ? index : null;
    }
    render();
}

promotion.addEventListener("close", () => {
    if (promotion.returnValue && pendingPromotion) {
        chess.move({ ...pendingPromotion, promotion: promotion.returnValue });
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
            const symbol = document.createElement("span");
            symbol.setAttribute("aria-hidden", "true");
            symbol.className = checkers ? (piece.red ? "checker red" : "checker")
                : (piece.color === "w" ? "white-piece" : "black-piece");
            symbol.textContent = checkers ? (piece.king ? "♛" : "") : chessSymbols[piece.type];
            cell.append(symbol);
        }
    });

    if (checkers) {
        const moves = allCheckerMoves();
        const turn = redTurn ? "Red" : "Black";
        status.textContent = !moves.length ? `${redTurn ? "Black" : "Red"} wins.`
            : mustContinue ? `${turn} must continue the jump.`
            : `${turn} to move.${moves[0].capture !== undefined ? " A jump is required." : ""}`;
    } else {
        const turn = chess.turn() === "w" ? "White" : "Black";
        status.textContent = chess.isCheckmate() ? `Checkmate. ${turn === "White" ? "Black" : "White"} wins.`
            : chess.isDraw() ? "Draw." : `${turn} to move.${chess.isCheck() ? " Check." : ""}`;
    }
}

render();
