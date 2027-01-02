const { portalHeaders } = require("./portal-security.cjs");
const pictureHooks = require("./picture-hooks.cjs");
const configureEditorNavigation = require("./editor-navigation.cjs");

const TARGET = "https://www.sisedu.org";
const early = '<script src="/plus/early.js"></script><script src="/plus/themes.js" defer></script><script src="/plus/theme-catalog.js" defer></script><script src="/plus/profile-picture.js" defer></script><script src="/plus/privacy.js" defer></script>';
const skin = '<link rel="stylesheet" href="/plus/skin.css"><script src="/plus/plus-settings.js" defer></script><script src="/plus/skin.js" defer></script>';

function patchableType(type) {
    return /^(?:text\/html|(?:application|text)\/(?:x-)?javascript)\s*(?:;|$)/i.test(type);
}

function rewriteLocation(location, requestUrl) {
    if (!location) return location;
    try {
        // SvelteKit canonicalizes trailing slashes using relative paths like ../12345.
        const url = new URL(location, requestUrl);
        if (url.origin === TARGET && !url.pathname.startsWith("//")) {
            return url.pathname + url.search + url.hash;
        }
    } catch {
        // Leave an unrecognized redirect as supplied by the upstream server.
    }
    return location;
}

function injectAssets(source) {
    // Only scan the document prologue and head. Never guess at a missing boundary.
    const token = /\s*(?:<!--[\s\S]*?-->|<!doctype\s+[^>]*>|<(\/?[a-z]+)(?=[\s>\/])(?:[^<>"']|"[^"]*"|'[^']*')*>)/iy;
    let start = null;
    let match;
    while ((match = token.exec(source))) {
        const tag = match[1]?.toLowerCase();
        if (!tag) continue;
        if (start === null) {
            if (tag === "html") continue;
            if (tag !== "head") return source;
            start = token.lastIndex;
        } else if (tag === "/head") {
            const end = source.indexOf("<", match.index);
            if (/\/plus\/(?:early\.js|themes\.js|theme-catalog\.js|profile-picture\.js|privacy\.js|plus-settings\.js|skin\.(?:js|css))\b/.test(source.slice(start, end))) return source;
            return source.slice(0, start) + early + source.slice(start, end) + skin + source.slice(end);
        } else if (["script", "style", "title", "noscript"].includes(tag)) {
            // A script or title can contain a literal </head>.
            const close = new RegExp("</" + tag + "\\s*>", "ig");
            close.lastIndex = token.lastIndex;
            if (!close.exec(source)) return source;
            token.lastIndex = close.lastIndex;
        } else if (!["base", "link", "meta"].includes(tag)) {
            return source;
        }
    }
    return source;
}

function patchBody(source, type, publicOrigin) {
    if (!patchableType(type)) return source;
    try {
        const url = new URL(publicOrigin);
        if (url.origin !== publicOrigin || !["https:", "http:"].includes(url.protocol)) return source;
        const rewritten = source.replace(/https:\/\/www\.sisedu\.org(?=[/?#"'\x60\s)]|$)/g, () => publicOrigin);
        return /^text\/html/i.test(type) ? injectAssets(rewritten) : pictureHooks(configureEditorNavigation(rewritten));
    } catch {
        // A portal update must not turn a working upstream response into a proxy error.
        return source;
    }
}

// Transform a Fetch response without consuming binary streams or bodyless redirects.
async function patchResponse(response, requestUrl, publicOrigin) {
    const headers = new Headers();
    for (const [key, value] of response.headers) {
        const lower = key.toLowerCase();
        if (lower === "set-cookie") {
            // Keep each cookie separate and scoped to the proxy host.
            headers.append(key, value.replace(/;\s*Domain=[^;]+/i, ""));
        } else {
            headers.append(key, value);
        }
    }
    portalHeaders(name => headers.get(name), (name, value) => headers.set(name, value), name => headers.delete(name));
    const location = headers.get("location");
    if (location) headers.set("location", rewriteLocation(location, requestUrl));

    let body = response.body;
    const type = headers.get("content-type") || "";
    if (body && patchableType(type)) {
        body = patchBody(await response.text(), type, publicOrigin);
        headers.delete("content-length");
    }
    return new Response(body, { status: response.status, headers });
}

module.exports = { TARGET, patchableType, patchBody, patchResponse, rewriteLocation };
