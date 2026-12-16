const { WebSocket, WebSocketServer } = require("ws");
const { Readable } = require("node:stream");
const https = require("node:https");
const game = require("./jinxed.cjs");

async function handle(req, res) {
    try {
        const body = req.method === "POST" ? req.body : undefined;
        const headers = new Headers();
        for (const name of ["origin", "content-type"]) {
            if (req.headers[name]) headers.set(name, req.headers[name]);
        }
        const request = new Request(req.protocol + "://" + req.headers.host + req.originalUrl, {
            method: req.method, headers, body,
        });
        const response = await game.relay(request);
        res.status(response.status).set(Object.fromEntries(response.headers));
        if (!response.body) return res.end();
        Readable.fromWeb(response.body).on("error", () => res.destroy()).pipe(res);
    } catch {
        res.sendStatus(502);
    }
}

const sockets = new WebSocketServer({ noServer: true, maxPayload: 262144 });
function upgrade(req, socket, head) {
    const url = new URL(req.url, "https://localhost");
    const target = game.socketTarget(url, req.headers.origin, req.headers["sec-websocket-protocol"]);
    if (!target) return socket.destroy();
    const upstream = new WebSocket(target.replace(/^https:/, "wss:"), {
        agent: https.globalAgent, origin: game.site, handshakeTimeout: 10000, maxPayload: 1048576,
    });
    socket.once("close", () => upstream.terminate());
    upstream.on("error", () => socket.destroy());
    upstream.once("open", () => {
        if (socket.destroyed) return upstream.terminate();
        sockets.handleUpgrade(req, socket, head, client => {
            for (const [from, to] of [[client, upstream], [upstream, client]]) {
                from.on("message", (data, binary) => {
                    if (to.bufferedAmount > 1048576) return from.terminate();
                    if (to.readyState === WebSocket.OPEN) to.send(data, { binary });
                });
                from.on("close", () => to.close());
                from.on("error", () => to.terminate());
            }
        });
    });
}

module.exports = { handle, upgrade };
