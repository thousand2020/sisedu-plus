const crawlerPolicy = require("./crawler-policy.cjs");
const { catalog } = require("./routes.cjs");
const browser = require("./anubis-browser.cjs");
const prefix = "/.within.website/";
const base = prefix + "x/cmd/anubis/";
const pass = base + "api/pass-challenge";
const activity = prefix + "activity";
const session = "__Host-plus-visit";
const marker = "__Host-plus-active";
const testCookie = "plus-check-cookie-verification";
const lifetime = 4 * 60 * 60;
const encoder = new TextEncoder();

function cookie(header, name) {
    return header.split(";").map(part => part.trim()).find(part => part.startsWith(name + "="))?.slice(name.length + 1);
}

function portalCookies(header) {
    if (!header.includes("__Host-plus-") && !header.includes(testCookie)) return header;
    return header.split(";").map(item => item.trim()).filter(item =>
        ![session, marker, testCookie].includes(item.split("=", 1)[0])).join("; ");
}

function protectedPage(method, url, headers) {
    if (method !== "GET" || headers.has("upgrade")) return false;
    const path = url.pathname;
    if (["/health", "/robots.txt", "/sitemap.xml", "/googlee31b11090d263f9c.html"].includes(path)) return false;
    if (catalog.has(path)) return true;
    if (/^\/(?:api|_app|games|plus)(?:\/|$)/.test(path)) return false;
    // Never replace a background data response or a download with a challenge.
    const dest = headers.get("sec-fetch-dest");
    if (dest) return dest === "document";
    return headers.get("accept")?.includes("text/html") || !/\.[a-z0-9]+$/i.test(path);
}

function reply(status, body = null, type = "text/plain; charset=utf-8") {
    return new Response(body, { status, headers: {
        "Content-Type": type, "Cache-Control": "private, no-store",
        "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff",
    } });
}

async function visitKey(secret) {
    return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

function visitSession(url, headers, secret, now) {
    const agent = headers.get("user-agent");
    const payload = expiry => encoder.encode(JSON.stringify([url.origin, agent, expiry]));
    let importedKey;
    const key = () => importedKey ??= visitKey(secret);

    async function valid(value) {
        const token = value?.match(/^(\d{10})\.([A-Za-z0-9+/]{43}=)$/);
        if (!token || Number(token[1]) <= now || Number(token[1]) > now + lifetime) return false;
        const signature = Uint8Array.from(atob(token[2]), ch => ch.charCodeAt(0));
        return crypto.subtle.verify("HMAC", await key(), signature, payload(token[1]));
    }

    async function issue(response) {
        const expiry = String(now + lifetime);
        const signature = await crypto.subtle.sign("HMAC", await key(), payload(expiry));
        const value = expiry + "." + btoa(String.fromCharCode(...new Uint8Array(signature)));
        const flags = "; Path=/; Secure; SameSite=Lax; Max-Age=" + lifetime;
        response.headers.append("Set-Cookie", session + "=" + value + "; HttpOnly" + flags);
        // Non-sensitive hint for early.js. Only the signed HttpOnly cookie grants access.
        response.headers.append("Set-Cookie", marker + "=1" + flags);
        return response;
    }

    return { valid, issue, key };
}

function redirectTarget(url) {
    const redir = url.searchParams.get("redir");
    if (!redir || !URL.canParse(redir, url.origin)) return null;
    const destination = new URL(redir, url.origin);
    if (destination.origin !== url.origin || destination.username || destination.password ||
        destination.pathname.startsWith(prefix)) return null;
    return destination;
}

function finish(visit, destination) {
    const response = reply(303);
    response.headers.set("Location", destination.href);
    response.headers.append("Set-Cookie", testCookie + "=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0");
    return visit.issue(response);
}

async function localCheck({ url, visit, destination, agent, now, testValue, asset }) {
    if (asset) return reply(404);
    const key = await visit.key();
    if (destination) {
        if (!await browser.verified(key, url.origin, agent, now, testValue, url.searchParams)) {
            return reply(403, "The check expired or your browser blocked cookies. Allow cookies, then go back and reload.");
        }
        return finish(visit, destination);
    }
    const test = testValue || crypto.randomUUID();
    const html = await browser.challenge(key, url.origin, agent, now, test);
    const response = reply(200, html, "text/html; charset=utf-8");
    response.headers.set("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'");
    response.headers.append("Set-Cookie", testCookie + "=" + test + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=300");
    return response;
}

async function remoteCheck({ url, visit, destination, agent, testValue, internal }, verifier, ip) {
    // Optional native Anubis service. Never send the portal URL or school cookies.
    const target = new URL(internal ? url.pathname : "/", verifier.origin);
    const outgoing = new Headers({ "X-Real-IP": ip, "User-Agent": agent });
    if (destination) {
        for (const key of ["id", "response", "nonce", "elapsedTime"]) {
            target.searchParams.set(key, url.searchParams.get(key) || "");
        }
        target.searchParams.set("redir", "/");
        if (testValue) outgoing.set("cookie", testCookie + "=" + testValue);
    }
    const result = await fetch(target, { headers: outgoing, redirect: "manual", signal: AbortSignal.timeout(15000) });
    const set = result.headers.getSetCookie();
    if (destination && result.status === 302 && result.headers.get("location") === "/" &&
        set.some(line => /^plus-check-auth=[^;\s]+;/.test(line))) {
        await result.body?.cancel();
        return finish(visit, destination);
    }
    if (result.status !== 200) {
        await result.body?.cancel();
        return reply(result.status >= 500 ? 503 : 403, "The browser check failed. Go back and reload the page.");
    }
    const response = reply(200, result.body, result.headers.get("content-type") || "application/octet-stream");
    const test = set.find(line => line.startsWith(testCookie + "="));
    if (test) response.headers.append("Set-Cookie", test);
    return response;
}

async function handle(method, url, headers, env, ip, verifiedBot, policy) {
    const path = url.pathname;
    const internal = path.startsWith(prefix);
    if (!env.ANUBIS_SECRET && !env.ANUBIS_URL) return internal ? reply(404) : null;
    if (!internal) {
        if (!protectedPage(method, url, headers)) return null;
        const rule = policy?.(headers.get("user-agent") || "", path, verifiedBot);
        if (rule === "disallow") return reply(403, "Crawler excluded by robots.txt");
        // Without platform verification, only anonymous requests can claim a listed name.
        if (rule === "allow" && verifiedBot !== false && !headers.has("authorization") &&
            !portalCookies(headers.get("cookie") || "")) return null;
    }
    try {
        const verifier = env.ANUBIS_URL ? new URL(env.ANUBIS_URL) : null;
        if (!env.ANUBIS_SECRET || env.ANUBIS_SECRET.length < 32 ||
            (verifier && verifier.protocol !== "https:" &&
                !(verifier.protocol === "http:" && ["localhost", "127.0.0.1"].includes(verifier.hostname))) ||
            verifier?.origin === url.origin) return reply(503, "Verification is not configured correctly.");

        const cookies = headers.get("cookie") || "";
        const now = Math.floor(Date.now() / 1000);
        const visit = visitSession(url, headers, env.ANUBIS_SECRET, now);
        if (!internal || path === activity) {
            if (internal && (method !== "POST" || headers.get("origin") !== url.origin)) return reply(403);
            if (await visit.valid(cookie(cookies, session))) return internal ? await visit.issue(reply(204)) : null;
            if (internal) return reply(401);
        }

        const asset = path.startsWith(base + "static/") || path === prefix + "x/xess/xess.min.css";
        if (internal && (method !== "GET" || (!asset && path !== pass))) return reply(404);
        const destination = path === pass ? redirectTarget(url) : null;
        if (path === pass && !destination) return reply(400);
        const check = {
            url, visit, now, internal, asset, destination,
            agent: headers.get("user-agent") || "browser",
            testValue: cookie(cookies, testCookie),
        };
        // Await inside the guard so verifier errors never fall through to the portal.
        if (verifier) return await remoteCheck(check, verifier, ip);
        return await localCheck(check);
    } catch {
        return reply(503, "The browser check is unavailable. Try again later.");
    }
}

module.exports = { handle, portalCookies, crawlerPolicy, assets: browser.assets };
