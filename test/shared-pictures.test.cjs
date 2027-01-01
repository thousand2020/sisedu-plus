const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const hooks = require("../src/picture-hooks.cjs");
const pictures = require("../src/shared-pictures.cjs");

for (const type of ["discussion", "chat"]) {
    test("official " + type + " hook is optional and applied once", () => {
        const source = readFileSync("test/fixtures/official-" + type + ".txt", "utf8");
        const patched = hooks(source);
        assert.ok(patched.includes("pictures?." + type));
        assert.doesNotThrow(() => new (require("node:vm").Script)(patched));
        assert.equal(hooks(patched), patched);
        const changed = source.replace(/created_by|announcementId/, "unknown");
        assert.equal(hooks(changed), changed);
    });
}

const discussion = { action: "discussion", endpoint: "/api/class-announcements/sample/discussion",
    view: "student", replies: "", offset: 0 };
const secret = crypto.randomUUID();
const pixels = "A".repeat(20736);

test("only the verified account can publish and link its visible comments", async t => {
    const db = new DatabaseSync(":memory:");
    t.after(() => db.close());
    const store = pictures.storage((sql, ...args) => db.prepare(sql).all(...args));
    const owner = crypto.randomUUID();
    const reader = crypto.randomUUID();
    function query(account, input) {
        return pictures.handle(input, "fixture", secret, store, async (url, options) => {
            assert.equal(options.redirect, "manual");
            if (url === "https://www.sisedu.org/settings/account/__data.json") {
                return Response.json({ nodes: [null, { data: [{ current_user: 1 }, { id: 2 }, account] }] });
            }
            assert.equal(url, "https://www.sisedu.org" + discussion.endpoint + "?view=student&offset=0&replies=");
            return Response.json({ threads: [{ id: "first", own: account === owner, replies: [
                { id: "reply", own: account === reader }, { id: "hidden", removed: true },
            ] }] });
        }).then(response => response.json());
    }
    assert.deepEqual(await query(owner, { action: "share", pixels, owner: reader }), { shared: true });
    const chat = { action: "chat", ids: [owner, reader] };
    assert.deepEqual((await query(reader, chat)).authors, [[owner, 0], [reader, null]]);
    assert.deepEqual((await query(reader, { ...discussion, own: true })).pictures, []);
    await query(owner, discussion);
    await query(reader, { action: "remove", owner });
    const result = await query(reader, discussion);
    assert.deepEqual(result.authors, [["first", 0], ["reply", null]]);
    assert.equal(result.pictures[0], pixels);
    const link = db.prepare("SELECT * FROM portrait_posts").get();
    assert.notEqual(link.owner, owner);
    assert.notEqual(link.post, "first");
    await query(owner, { action: "remove" });
    assert.deepEqual((await query(reader, chat)).pictures, []);
    assert.deepEqual(db.prepare("SELECT * FROM portrait_posts").all(), []);
});

test("picture sharing rejects missing sessions, invalid images and arbitrary portal URLs", async () => {
    const call = (input, cookie = "fixture") => pictures.handle(input, cookie, secret, null, async () => Response.json({}));
    assert.equal((await call(discussion, "")).status, 401);
    assert.equal((await call(discussion)).status, 401);
    assert.equal((await call({ ...discussion, endpoint: "/api/other" })).status, 400);
    assert.equal((await call({ action: "share", pixels: "<svg/>" })).status, 400);
    assert.equal((await call({ action: "chat", ids: ["AB"] })).status, 400);
});
