const captcha = require("./theme-captcha.cjs");

const path = "/plus/themes";
const maxBytes = 300000;
const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
const json = (body, status = 200) => Response.json(body, { status, headers });
const error = (message, status) => json({ error: message }, status);

function permitted(method, origin, expected, type) {
    return method === "GET" || (method === "POST" && origin === expected && type?.split(";")[0] === "application/json");
}

function valid(name, css) {
    return typeof name === "string" && name.trim() && name.length <= 60 && !/[<>\p{C}]/u.test(name) &&
        typeof css === "string" && css.length <= 65536 && /[^{}\s]\s*\{[^{}]*:[^{}]+\}/.test(css) &&
        !/[<>\\\0]|@(?:import|font-face|namespace|document)|(?:url|src|image|image-set|cross-fade|paint|element)\s*\(/i.test(css);
}

function catalog(exec) {
    exec("CREATE TABLE IF NOT EXISTS themes (id TEXT PRIMARY KEY, name TEXT, css TEXT, created INTEGER, removal TEXT)");
    exec("CREATE TABLE IF NOT EXISTS checks (id TEXT PRIMARY KEY, source TEXT, created INTEGER, answer TEXT, uploaded INTEGER)");
    exec("CREATE INDEX IF NOT EXISTS checks_created ON checks(created)");
    exec("CREATE INDEX IF NOT EXISTS checks_source ON checks(source)");

    function get(id) {
        if (!id) return json(exec("SELECT id, name, created FROM themes ORDER BY created DESC"));
        const [theme] = exec("SELECT name, css FROM themes WHERE id = ?", id);
        return theme ? json(theme) : error("This theme is no longer available.", 404);
    }

    function challenge(source, now) {
        exec("DELETE FROM checks WHERE created <= ?", now - 180000);
        const [{ n, last }] = exec("SELECT COUNT(*) AS n, MAX(uploaded) AS last FROM checks WHERE source = ?", source);
        if (n >= 20 || (last !== null && last > now - 30000)) return error("Wait a moment before requesting another code.", 429);
        if (exec("SELECT COUNT(*) AS n FROM checks")[0].n >= 2000) return error("Try again in a few minutes.", 429);
        const id = crypto.randomUUID();
        const { answer, image, audio } = captcha.generate();
        exec("INSERT INTO checks VALUES (?, ?, ?, ?, NULL)", id, source, now, answer);
        return json({ id, image, audio });
    }

    // Synchronous SQL keeps consumption and publication together across concurrent requests.
    function post(input, source) {
        const now = Date.now();
        if (input?.action === "challenge") return challenge(source, now);
        if (input?.action === "remove" && typeof input.id === "string" && typeof input.removal === "string") {
            const removed = exec("DELETE FROM themes WHERE id = ? AND removal = ? RETURNING id", input.id, input.removal);
            return removed.length ? json({ removed: true }) : error("Couldn’t remove this theme.", 403);
        }
        if (input?.action !== "publish" || !valid(input.name, input.css)) {
            return error("Use a short name and plain CSS without imports, links or HTML.", 400);
        }
        const id = typeof input.challenge === "string" ? input.challenge : "";
        const [check] = exec("SELECT answer, created FROM checks WHERE id = ? AND source = ? AND answer IS NOT NULL", id, source);
        if (check) exec("UPDATE checks SET answer = NULL WHERE id = ?", id);
        if (!check || now - check.created >= 180000 || check.answer !== input.answer) {
            return error("The code was wrong or expired. Try the new one.", 403);
        }
        if (exec("SELECT id FROM checks WHERE source = ? AND uploaded > ?", source, now - 30000).length) {
            return error("Wait 30 seconds between uploads.", 429);
        }
        if (exec("SELECT COUNT(*) AS n FROM themes")[0].n >= 500) return error("The catalog is full.", 503);
        if (exec("SELECT id FROM themes WHERE name = ? COLLATE NOCASE", input.name.trim()).length) {
            return error("That name is taken. Pick another one.", 409);
        }
        const theme = { id: crypto.randomUUID(), removal: crypto.randomUUID() };
        exec("INSERT INTO themes VALUES (?, ?, ?, ?, ?)", theme.id, input.name.trim(), input.css, now, theme.removal);
        exec("UPDATE checks SET uploaded = ?, created = ? WHERE id = ?", now, now, id);
        return json(theme, 201);
    }

    return async function handle(method, id, input, source) {
        if (method === "GET") return get(id);
        if (method !== "POST") return error("Method not allowed.", 405);
        // Keep addresses out of catalog storage.
        const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
        return post(input, new Uint8Array(hash));
    };
}

module.exports = { catalog, permitted, path, maxBytes };
