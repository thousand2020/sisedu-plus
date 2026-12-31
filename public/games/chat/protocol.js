"use strict";

// Shared by the catalog, chat frame and both server runtimes.
const chatProtocol = (() => {
    const games = {
        delcard: ["DelCard", 4],
        "connect-four": ["Connect Four", 6],
        webracing: ["WebRacing", 4],
        sketch: ["Sketch Relay", 6],
        rare: ["Odd One In", 6],
    };
    const textLimit = 16384;
    const edge = 192;
    const pixels = 192 * 144;
    const maxPayload = 150000;

    function roomFromUrl(url) {
        const hash = new URLSearchParams(url.hash.slice(1));
        const query = url.searchParams;
        const room = hash.get("chat") ?? query.get("chat") ??
            (url.pathname.startsWith("/games/chat/") || query.get("game") === "chat" ? query.get("room") : null);
        return /^[A-F]$/i.test(room) ? room.toUpperCase() : null;
    }

    function validInvite(game, code) {
        return typeof game === "string" && Object.hasOwn(games, game) &&
            typeof code === "string" && code.length === games[game][1] && /^[A-HJ-NP-Z2-9]+$/.test(code);
    }

    // Never forward filenames, MIME types, URLs or original image containers.
    function attachment({ kind, data, width, height }) {
        if (typeof data !== "string" || !data) return null;
        if (kind === "text") {
            if (data.length > textLimit || new TextEncoder().encode(data).length > textLimit ||
                /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(data)) return null;
            return { kind, data };
        }
        if (kind !== "pixels" || !Number.isInteger(width) || !Number.isInteger(height) ||
            width < 1 || height < 1 || width > edge || height > edge || width * height > pixels) return null;
        const bytes = width * height * 4;
        if (data.length !== 4 * Math.ceil(bytes / 3) || /[^A-Za-z0-9+/=]/.test(data)) return null;
        try {
            if (atob(data).length === bytes) return { kind, data, width, height };
        } catch { /* Invalid base64. */ }
        return null;
    }

    return { games, roomFromUrl, validInvite, attachment, maxPayload, textLimit, edge, pixels };
})();

if (typeof module !== "undefined") module.exports = chatProtocol;
