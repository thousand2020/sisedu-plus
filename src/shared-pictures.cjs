// Only send pseudonymous account and comment keys to shared storage.
// Never trust a browser-supplied owner, display name or initials.
const path = "/plus/profile-pictures";
const maxBytes = 24576;
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const recordId = /^(?:[\w-]{1,80})$/;
const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data, status = 200) => Response.json(data, { status, headers });

function currentAccount(payload) {
    // SvelteKit flattens each layout's data into an array of references.
    for (const node of payload?.nodes || []) {
        const values = node?.data;
        if (!Array.isArray(values)) continue;
        const user = values[values[0]?.current_user];
        const id = values[user?.id];
        if (typeof id === "string" && uuid.test(id)) return id.toLowerCase();
    }
    return null;
}

function discussion(input) {
    const match = typeof input.endpoint === "string" &&
        /^\/api\/(?:coursework\/discussions\/([\w-]{1,80})|class-announcements\/([\w-]{1,80})\/discussion)$/.exec(input.endpoint);
    if (!match || !["student", "staff"].includes(input.view)) return null;
    if (!Number.isSafeInteger(input.offset) || input.offset < 0 || input.offset > 100000) return null;
    const query = new URLSearchParams({ view: input.view, offset: input.offset });
    if (input.classId != null) {
        if (!recordId.test(String(input.classId))) return null;
        query.set("class", input.classId);
    }
    if (typeof input.replies !== "string" || input.replies.length > 2048 ||
        (input.replies && !input.replies.split(",").every(value => /^[\w-]{1,80}:\d{1,6}$/.test(value)))) return null;
    query.set("replies", input.replies);
    return input.endpoint + "?" + query;
}

async function identityKey(secret) {
    const encode = text => new TextEncoder().encode(text);
    const key = await crypto.subtle.importKey("raw", encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    return async value => {
        const data = await crypto.subtle.sign("HMAC", key, encode("profile-picture:" + value));
        return Array.from(new Uint8Array(data), byte => byte.toString(16).padStart(2, "0")).join("");
    };
}

async function handle(input, cookie, secret, store, request = fetch) {
    const action = input?.action;
    if (!cookie) return reply({}, 401);
    if (!secret || secret.length < 32) return reply({}, 503);
    if (!["share", "remove", "discussion", "chat"].includes(action)) return reply({}, 400);
    // A fixed 72x72 RGB raster, never an uploaded document or an image URL.
    if (action === "share" && (typeof input.pixels !== "string" || !/^[A-Za-z0-9+/]{20736}$/.test(input.pixels))) {
        return reply({}, 400);
    }
    const scope = action === "discussion" && discussion(input);
    if (action === "discussion" && !scope) return reply({}, 400);
    if (action === "chat" && (!Array.isArray(input.ids) || input.ids.length > 40 ||
        !input.ids.every(id => typeof id === "string" && uuid.test(id)))) return reply({}, 400);

    async function portal(route) {
        const response = await request("https://www.sisedu.org" + route, {
            headers: { Cookie: cookie, Accept: "application/json" }, redirect: "manual",
            cache: "no-store", signal: AbortSignal.timeout(9000),
        });
        if (!response.ok) return null;
        // SvelteKit may append streamed chunks after the initial JSON line.
        const body = await response.text();
        try {
            return JSON.parse(body);
        } catch {
            return JSON.parse(body.split("\n", 1)[0]);
        }
    }

    try {
        const account = currentAccount(await portal("/settings/account/__data.json"));
        if (!account) return reply({}, 401);
        const hash = await identityKey(secret);
        const owner = await hash("user:" + account);
        if (action === "share" || action === "remove") {
            return reply(await store({ action, owner, pixels: action === "share" ? input.pixels : undefined }));
        }
        const items = [];
        if (action === "chat") {
            for (const id of new Set(input.ids)) items.push({ id, user: await hash("user:" + id.toLowerCase()) });
        } else {
            const data = await portal(scope);
            if (!Array.isArray(data?.threads)) return reply({}, 403);
            for (const thread of data.threads) {
                for (const item of [thread, ...(thread.replies || [])]) {
                    if (item.removed || item.id == null || !recordId.test(String(item.id))) continue;
                    const post = await hash("post:" + input.endpoint + ":" + item.id);
                    const user = item.own === true ? owner : uuid.test(item.author_id) ?
                        await hash("user:" + item.author_id.toLowerCase()) : null;
                    items.push({ id: String(item.id), user, post, own: item.own === true });
                    if (items.length >= 200) break;
                }
                if (items.length >= 200) break;
            }
        }
        const result = await store({ action, owner, items: items.map(({ user, post, own }) => ({ user, post, own })) });
        return reply({ pictures: result.pictures, authors: items.map(({ id }, i) => [id, result.authors[i]]) });
    } catch {
        return reply({}, 503);
    }
}

function storage(exec) {
    exec("CREATE TABLE IF NOT EXISTS portraits (owner TEXT PRIMARY KEY, pixels TEXT NOT NULL)");
    exec("CREATE TABLE IF NOT EXISTS portrait_posts (post TEXT PRIMARY KEY, owner TEXT NOT NULL)");
    exec("CREATE INDEX IF NOT EXISTS portrait_owner ON portrait_posts(owner)");
    return ({ action, owner, pixels, items }) => {
        if (action === "share") {
            exec("INSERT OR REPLACE INTO portraits VALUES (?, ?)", owner, pixels);
            return { shared: true };
        }
        if (action === "remove") {
            exec("DELETE FROM portraits WHERE owner = ?", owner);
            exec("DELETE FROM portrait_posts WHERE owner = ?", owner);
            return { shared: false };
        }
        const own = items.some(item => item.own) && exec("SELECT 1 FROM portraits WHERE owner = ?", owner).length;
        const pictures = [];
        const slots = new Map();
        const authors = items.map(item => {
            if (own && item.own) exec("INSERT OR IGNORE INTO portrait_posts VALUES (?, ?)", item.post, owner);
            const user = item.user || exec("SELECT owner FROM portrait_posts WHERE post = ?", item.post)[0]?.owner;
            if (!user) return null;
            if (!slots.has(user)) {
                const image = exec("SELECT pixels FROM portraits WHERE owner = ?", user)[0]?.pixels;
                slots.set(user, image ? pictures.push(image) - 1 : null);
            }
            return slots.get(user);
        });
        return { pictures, authors };
    };
}

module.exports = { handle, storage, reply, path, maxBytes };
