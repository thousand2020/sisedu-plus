import portal from "./portal.cjs";
import { routeRoom } from "./game-room.mjs";
import googleVerification from "./googlee31b11090d263f9c.html";

export { GameRoom } from "./game-room.mjs";

const { TARGET, patchResponse } = portal;

export default {
    async fetch(req, env) {
        const url = new URL(req.url);

        if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/googlee31b11090d263f9c.html") {
            return new Response(googleVerification, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
            });
        }

        if (req.method === "GET" && url.pathname === "/health") {
            return Response.json({ status: "ok" });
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
