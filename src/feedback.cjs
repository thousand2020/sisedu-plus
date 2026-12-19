const path = "/plus/feedback";

function parse(input) {
    if (!["Issue", "Suggestion"].includes(input?.kind) || typeof input.text !== "string") return null;
    const text = input.text.trim();
    if (!text || text.length > 1500) return null;
    return { kind: input.kind, text, id: crypto.randomUUID(), created: Date.now() };
}

// Only authenticated requests may list or delete submissions.
function authorized(provided, secret, equal) {
    if (!secret || secret.length < 24 || !provided) return false;
    const encoder = new TextEncoder();
    const actual = encoder.encode(provided);
    const expected = encoder.encode("Bearer " + secret);
    return actual.length === expected.length && equal(actual, expected);
}

function permitted(method, origin, host, type) {
    if (method === "GET") return true;
    return ["POST", "DELETE"].includes(method) && origin === host &&
        type?.split(";")[0] === "application/json";
}

const limit = 200;

function allow(cooldowns, source) {
    const now = Date.now();
    for (const [key, until] of cooldowns) {
        if (until > now) break;
        cooldowns.delete(key);
    }
    if (cooldowns.has(source)) return false;
    cooldowns.set(source, now + 10000);
    return true;
}

module.exports = { path, parse, authorized, permitted, limit, allow };
