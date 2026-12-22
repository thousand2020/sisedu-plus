const { pipeline } = require("node:stream");
const { TARGET, rewriteLocation } = require("./portal.cjs");

function publicOrigin(req) {
    // Render terminates HTTPS before forwarding. Only local development defaults to HTTP.
    const host = req.headers.host;
    const local = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
    return (local && !req.secure ? "http://" : "https://") + host;
}

function streamResponse(upstream, req, res) {
    const skip = new Set(["connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
        "te", "trailer", "transfer-encoding", "upgrade"]);
    for (const name of (upstream.headers.connection || "").split(",")) skip.add(name.trim().toLowerCase());
    res.statusCode = upstream.statusCode;
    for (const [name, value] of Object.entries(upstream.headers)) {
        if (value === undefined || skip.has(name)) continue;
        if (name === "location") {
            res.setHeader(name, rewriteLocation(value, TARGET + req.originalUrl));
        } else if (name === "set-cookie") {
            res.setHeader(name, value.map(cookie => cookie.replace(/;\s*Domain=[^;]+/i, "")));
        } else {
            res.setHeader(name, value);
        }
    }
    // Pipeline propagates backpressure and closes both streams on disconnect.
    pipeline(upstream, res, error => {
        if (error && !res.destroyed) res.destroy(error);
    });
}

module.exports = { publicOrigin, streamResponse };
