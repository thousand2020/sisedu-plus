import robots from "../public/robots.txt";
import anubis from "./anubis.cjs";
import security from "./portal-security.cjs";
import routes from "./routes.cjs";
import { routeCommunity } from "./community.mjs";
export { Community } from "./community.mjs";
import jinxed from "./jinxed.cjs";
import youtube from "./youtube.cjs";
import portal from "./portal.cjs";
import { routeRoom } from "./game-room.mjs";
import googleVerification from "./googlee31b11090d263f9c.html";

export { GameRoom } from "./game-room.mjs";

const { TARGET, patchResponse } = portal;
const crawlers = anubis.crawlerPolicy(robots);

async function relayJinxed(req, url) {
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

// Return null only for requests that should continue to the portal.
function serveAsset(req, url, env) {
    const read = req.method === "GET" || req.method === "HEAD";
    if (read) {
        for (const [path, status, target] of routes.redirects) {
            if (url.pathname === path || url.pathname === path + "/") {
                return new Response(null, { status, headers: { Location: target } });
            }
        }
    }

    if (read && routes.catalog.has(url.pathname)) {
        url.pathname = "/games/";
    } else if (read && routes.delcard.test(url.pathname)) {
        url.pathname = "/games/delcard/";
    } else if (url.pathname.startsWith("/plus/")) {
        // The assets binding serves files relative to public/.
        const assetPath = url.pathname.slice("/plus".length);
        if (!routes.assets.includes(assetPath)) return new Response(null, { status: 404 });
        url.pathname = assetPath;
    } else {
        return null;
    }
    return env.ASSETS.fetch(new Request(url, req));
}

export default {
    async fetch(req, env) {
        const url = new URL(req.url);
        if (!env.ANUBIS_URL && url.pathname.startsWith(anubis.assets)) {
            url.pathname = "/anubis/" + url.pathname.slice(anubis.assets.length);
            return env.ASSETS.fetch(new Request(url, req));
        }
        const check = await anubis.handle(req.method, url, req.headers, env,
            req.headers.get("CF-Connecting-IP") || "127.0.0.1", req.cf?.botManagement?.verifiedBot, crawlers);
        if (check) return check;

        if (["/plus/profile-pictures", "/plus/themes", "/plus/feedback", "/games/chat/socket"].includes(url.pathname)) {
            return routeCommunity(req, env);
        }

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
            return relayJinxed(req, url);
        }

        const room = routeRoom(req, env);
        if (room) return room;

        const asset = serveAsset(req, url, env);
        if (asset) return asset;

        if (!security.permitsPortalRequest(req.method, url.origin, req.headers.get("origin"),
            req.headers.get("referer"), req.headers.get("sec-fetch-site"))) {
            return new Response(null, { status: 403 });
        }

        // Keep upstream requests on the portal origin.
        const upstreamUrl = TARGET + url.pathname + url.search;
        const upstreamReq = new Request(upstreamUrl, req);

        const cookies = anubis.portalCookies(req.headers.get("cookie") || "");
        if (cookies) upstreamReq.headers.set("cookie", cookies);
        else upstreamReq.headers.delete("cookie");
        upstreamReq.headers.set("origin", TARGET);
        if (req.headers.get("referer")) {
            upstreamReq.headers.set("referer", TARGET + url.pathname);
        }

        const res = await fetch(upstreamReq, { redirect: "manual" });
        return patchResponse(res, upstreamUrl, url.origin);
    },
};
