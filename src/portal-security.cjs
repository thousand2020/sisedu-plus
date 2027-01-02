// Check the browser's original request before either proxy rewrites Origin and Referer.
function permitsPortalRequest(method, expected, origin, referer, site) {
    if (method === "GET" || method === "HEAD") return true;
    if (site && site !== "same-origin") return false;
    if (origin != null) return origin === expected;
    if (!referer) return site === "same-origin";
    try {
        return new URL(referer).origin === expected;
    } catch {
        return false;
    }
}

// Keep upstream restrictions and limit portal documents to same-origin frames at most.
function portalHeaders(get, set, remove) {
    remove("access-control-allow-origin");
    remove("access-control-allow-credentials");
    set("x-content-type-options", "nosniff");
    if (!get("x-frame-options")) set("x-frame-options", "SAMEORIGIN");
    const policy = get("content-security-policy");
    if (!/(?:^|[;,])\s*frame-ancestors\b/i.test(policy || "")) {
        const ancestors = get("x-frame-options").toUpperCase() === "DENY" ? "'none'" : "'self'";
        const directive = "frame-ancestors " + ancestors;
        set("content-security-policy", policy ? policy + "; " + directive : directive);
    }
}

module.exports = { permitsPortalRequest, portalHeaders };
