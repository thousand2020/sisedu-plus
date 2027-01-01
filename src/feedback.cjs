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

// Validate before either storage adapter touches the inbox.
function prepare(method, input, cooldowns, source) {
    if (method === "GET") return {};
    if (method === "DELETE") {
        return typeof input?.id === "string" ? { item: { id: input.id } } : { error: 400 };
    }
    const item = method === "POST" && parse(input);
    if (!item) return { error: 400 };
    if (!allow(cooldowns, source)) return { error: 429 };
    return { item };
}

module.exports = { path, prepare, parse, authorized, permitted, limit, allow };
