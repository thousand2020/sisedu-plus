// Only relay the public player and guest gameplay. Never forward browser cookies,
// authorization, redirects or upstream Set-Cookie headers through the school site.
const site = "https://jinxed.party";
const api = "https://api.jinxed.party";
const prefix = "/games/jinxed";
const assets = /^\/(?:assets\/[\w.-]+\.(?:js|css|woff2?|png|svg|webp|ogg|m4a|mp3|jpg|avif)|favicon\.svg|favicon-96\.png|apple-touch-icon\.png|icon-192\.png|version\.json|notice\.json)$/;
const reads = /^\/api\/(?:config|health|live|me|daily|rooms\/find)$/;
const writes = /^\/api\/(?:rooms(?:\/(?:find\/)?[a-zA-Z0-9_-]{1,64}\/join)?|quickplay|daily\/[\w-]+|inventory|me|arrival|visit|sound|share)$/;
const limit = 65536;
const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, HEAD, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
};

function socketTarget(url, origin, protocol) {
    if (origin !== "null" || url.search || !url.pathname.startsWith(prefix + "/")) return null;
    const path = url.pathname.slice(prefix.length);
    if (!/^\/(?:w\d{1,4}\/)?ws$/.test(path) || !/^jinxed\.[a-zA-Z0-9_-]{1,4096}$/.test(protocol || "")) return null;
    try {
        const [code, token] = JSON.parse(atob(protocol.slice(7).replace(/-/g, "+").replace(/_/g, "/")));
        if (typeof code !== "string" || !/^[\w-]{1,32}$/.test(code) || typeof token !== "string" || !token) return null;
        return api + path + "?" + new URLSearchParams({ code, token });
    } catch {
        return null;
    }
}

function rewrite(source, path) {
    if (path === "/") {
        return source.replace(/<head\b[^>]*>/i, head => head +
            '<script src="/games/audio-controls.js?v=3"></script><script src="/games/jinxed-player.js"></script>')
            .replace(/(\b(?:src|href)=["'])\/(?!\/|games\/)/gi, "$1" + prefix + "/")
            .replace(/<link\b[^>]*rel="manifest"[^>]*>/gi, "");
    }
    return source.replaceAll("/assets/", prefix + "/assets/");
}

async function relay(request, fetchUpstream = fetch) {
    const url = new URL(request.url);
    const path = url.pathname.slice(prefix.length);
    const method = request.method;
    const fail = status => new Response(null, { status, headers: cors });
    const player = path === "/";
    const read = player || assets.test(path) || reads.test(path);
    if (method === "OPTIONS" && (read || writes.test(path))) return fail(204);
    if (method === "POST") {
        if (!writes.test(path) || request.headers.get("origin") !== "null" ||
            !/^application\/json\b/i.test(request.headers.get("content-type") || "")) return fail(403);
        if (Number(request.headers.get("content-length")) > limit) return fail(413);
    } else if (!read || !["GET", "HEAD"].includes(method)) return fail(404);

    const isApi = path.startsWith("/api/");
    const headers = new Headers({ Origin: site, Referer: site + "/" });
    let body;
    if (method === "POST") {
        const reader = request.body?.getReader();
        if (!reader) return fail(400);
        const buffer = new Uint8Array(limit);
        let size = 0;
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (size + value.length > limit) {
                await reader.cancel();
                return fail(413);
            }
            buffer.set(value, size);
            size += value.length;
        }
        body = new TextDecoder().decode(buffer.subarray(0, size));
        headers.set("Content-Type", "application/json");
    }
    const response = await fetchUpstream((isApi ? api : site) + path + (isApi ? url.search : ""), {
        method, headers, body, redirect: "manual",
    });
    if (response.status >= 300 && response.status < 400) return fail(502);
    const type = response.headers.get("content-type") || "application/octet-stream";
    const output = new Headers(cors);
    output.set("Content-Type", type);
    // An opaque origin even when opened directly. Only our fixed guest relay is reachable.
    const base = url.origin + prefix + "/";
    output.set("Content-Security-Policy", [
        "sandbox allow-scripts allow-forms", "form-action 'none'", "frame-ancestors 'self'", "default-src 'none'", "base-uri 'none'",
        "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' blob: data:",
        "connect-src " + base + " " + base.replace(/^http/, "ws"),
    ].join("; "));
    if (player && (!response.ok || !/^text\/html/i.test(type))) {
        return new Response("Jinxed couldn’t load. Select Restart to try again.", { status: 502, headers: cors });
    }
    if (path.startsWith("/assets/") && response.ok) output.set("Cache-Control", "public, max-age=3600");
    const patch = player || /\.(?:js|css)$/.test(path);
    const data = response.body && patch ? rewrite(await response.text(), path) : response.body;
    return new Response(data, { status: response.status, headers: output });
}

module.exports = { prefix, site, relay, socketTarget };
