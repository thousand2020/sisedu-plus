import { routeCommunity } from "./community.mjs";
export { Community } from "./community.mjs";
import jinxed from "./jinxed.cjs";
import youtube from "./youtube.cjs";
import portal from "./portal.cjs";
import { routeRoom } from "./game-room.mjs";
import googleVerification from "./googlee31b11090d263f9c.html";

export { GameRoom } from "./game-room.mjs";

const { TARGET, patchResponse } = portal;

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        if (url.pathname === "/plus/feedback" || url.pathname === "/games/chat/socket") return routeCommunity(req, env);

        if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/googlee31b11090d263f9c.html") {
            return new Response(googleVerification, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
            });
        }

        if (req.method === "GET" && url.pathname === "/health") {
            return Response.json({ status: "ok" });
        }

        if (url.pathname === "/games/youtube/browse" && req.method === "GET") {
            const result = await youtube.browse(url.searchParams, env.YOUTUBE_API_KEY);
            return Response.json(result, { status: result.error || 200, headers: { "Cache-Control": "no-store" } });
        }

        if (url.pathname === jinxed.prefix || url.pathname.startsWith(jinxed.prefix + "/")) {
            try {
                if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return await jinxed.relay(req);
                const protocol = req.headers.get("Sec-WebSocket-Protocol");
                const target = jinxed.socketTarget(url, req.headers.get("Origin"), protocol);
                if (!target) return new Response(null, { status: 403 });
                const upstream = await fetch(target, {
                    headers: { Upgrade: "websocket", Origin: jinxed.site }, redirect: "manual",
                });
                if (!upstream.webSocket) return new Response(null, { status: 502 });
                return new Response(null, {
                    status: 101, webSocket: upstream.webSocket, headers: { "Sec-WebSocket-Protocol": protocol },
                });
            } catch {
                return new Response("Jinxed unavailable", { status: 502 });
            }
        }

        const room = routeRoom(req, env);
        if (room) return room;

        if ((req.method === "GET" || req.method === "HEAD") &&
            (url.pathname === "/plus/settings" || url.pathname === "/plus/settings/")) {
            return new Response(null, { status: 308, headers: { Location: "/settings/plus" } });
        }

        if ((req.method === "GET" || req.method === "HEAD") &&
            (url.pathname === "/settings/plus" || url.pathname === "/settings/plus/")) {
            return new Response(null, { status: 302, headers: { Location: "/settings?sisedu-plus=1" } });
        }

        if ((req.method === "GET" || req.method === "HEAD") &&
            (url.pathname === "/games" || url.pathname === "/games/")) {
            url.pathname = "/games/";
            return env.ASSETS.fetch(new Request(url, req));
        }

        if ((req.method === "GET" || req.method === "HEAD") &&
            /^\/games\/delcard\/(?:join|stats|(?:game|games|decks|dice|lab)(?:\/[\w-]+)*)\/?$/.test(url.pathname)) {
            url.pathname = "/games/delcard/";
            return env.ASSETS.fetch(new Request(url, req));
        }

        // The assets binding serves files relative to public/.
        if (url.pathname.startsWith("/plus/")) {
            const assetPath = url.pathname.slice("/plus".length);
            if (!["/skin.js", "/skin.css", "/early.js", "/sisedu-plus.svg"].includes(assetPath)) {
                return new Response(null, { status: 404 });
            }
            url.pathname = assetPath;
            return env.ASSETS.fetch(new Request(url, req));
        }

        // Keep upstream requests on the portal origin.
        const upstreamUrl = TARGET + url.pathname + url.search;
        const upstreamReq = new Request(upstreamUrl, req);

        upstreamReq.headers.set("origin", TARGET);
        if (req.headers.get("referer")) {
            upstreamReq.headers.set("referer", TARGET + url.pathname);
        }

        const res = await fetch(upstreamReq, { redirect: "manual" });
        return patchResponse(res, upstreamUrl, url.origin);
    },
};
