import tables from "./table-relay.cjs";
import configureEditorNavigation from "./editor-navigation.cjs";
import createRelay from "./webracing.cjs";
import googleVerification from "./googlee31b11090d263f9c.html";

export class RacingRooms {
    constructor() {
        this.connect = createRelay();
        this.connectTable = tables.createTableRelay();
    }

    fetch(request) {
        const path = new URL(request.url).pathname;
        const [client, server] = Object.values(new WebSocketPair());
        server.accept();
        if (tables.route.test(path)) this.connectTable(server, path);
        else this.connect(server);
        return new Response(null, { status: 101, webSocket: client });
    }
}

//edited to work with cloudflare worker
const TARGET = "https://www.sisedu.org";

//strips Domain=... from Set-Cookie so cookies bind to the proxy's own domain, not sisedu.org
//also keeps multiple Set-Cookie headers separate instead of letting Headers merge them into one
function cleanHeaders(res) {
    const headers = new Headers();
    for (const [key, value] of res.headers) {
        const lower = key.toLowerCase();
        if (lower === "set-cookie") {
            headers.append("set-cookie", value.replace(/;\s*Domain=[^;]+/i, ""));
        } else if (lower !== "content-security-policy" && lower !== "x-frame-options") {
            headers.append(key, value);
        }
    }
    return headers;
}

export default {
    async fetch(req, env) {
        const url = new URL(req.url);

        if ((req.method === "GET" || req.method === "HEAD") && url.pathname === "/googlee31b11090d263f9c.html") {
            return new Response(googleVerification, {
                headers: { "Content-Type": "text/html; charset=utf-8" },
            });
        }

        const table = tables.route.test(url.pathname);
        if (table || url.pathname === "/games/webracing/relay") {
            if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
                return new Response(null, { status: 426 });
            }
            const origin = req.headers.get("Origin");
            if (origin && origin !== url.origin) return new Response(null, { status: 403 });
            const id = env.RACING_ROOMS.idFromName(table ? url.pathname : "webracing");
            return env.RACING_ROOMS.get(id).fetch(url.href, { headers: { Upgrade: "websocket" } });
        }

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

        //build the request going to the school site
        const upstreamUrl = TARGET + url.pathname + url.search;
        const upstreamReq = new Request(upstreamUrl, req);

        //make the school site think requests come from itself (fixes sveltekit origin checks) (& a epic prank)
        upstreamReq.headers.set("origin", TARGET);
        if (req.headers.get("referer")) {
            upstreamReq.headers.set("referer", TARGET + url.pathname);
        }

        let res = await fetch(upstreamReq, { redirect: "manual" });

        //keep redirects inside the proxy
        const loc = res.headers.get("location");
        if (loc) {
            try {
                // SvelteKit removes trailing slashes with relative redirects such as ../12345.
                const u = new URL(loc, upstreamUrl);
                if (u.host === new URL(TARGET).host) {
                    const headers = cleanHeaders(res);
                    headers.set("location", u.pathname + u.search + u.hash);
                    res = new Response(res.body, { status: res.status, headers });
                }
            } catch (e) {}
        }

        const type = res.headers.get("content-type") || "";
        const isHtml = type.includes("text/html");
        const isJs = type.includes("javascript");

        //non html/js (images, fonts, etc) just pass through, headers loosened + cookies fixed
        if (!isHtml && !isJs) {
            return new Response(res.body, { status: res.status, headers: cleanHeaders(res) });
        }

        const publicUrl = "https://" + url.host;
        let body = await res.text();
        body = body.split(TARGET).join(publicUrl); //make absolute links point at the proxy

        if (isJs) body = configureEditorNavigation(body);
        if (isHtml) {
            //early.js goes first in <head>, so it runs before the portal's own scripts
            body = body.replace(/<head[^>]*>/, (m) => m + '<script src="/plus/early.js"></script>');

            //skin files go at the end of <head>
            const inject =
                '<link rel="stylesheet" href="/plus/skin.css">' +
                '<script src="/plus/skin.js" defer></script>';
            body = body.replace("</head>", inject + "</head>");
        }

        const headers = cleanHeaders(res);
        headers.delete("content-length"); //body length changed since i edited it
        return new Response(body, { status: res.status, headers });
    },
};
