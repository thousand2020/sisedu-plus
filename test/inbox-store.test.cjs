const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const { tmpdir } = require("node:os");
const { join } = require("node:path");
const { createInboxStore } = require("../src/inbox-store.cjs");

test("concurrent inbox operations retain order and recover from read errors", async t => {
    const dir = await fs.mkdtemp(join(tmpdir(), "plus-inbox-"));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));
    const file = join(dir, "items.json");
    const store = createInboxStore(file);
    await fs.writeFile(file, "invalid");
    await assert.rejects(store("POST", { id: "first" }));
    assert.equal(await fs.readFile(file, "utf8"), "invalid");
    await fs.unlink(file);
    const results = await Promise.all([
        store("POST", { id: "a" }), store("POST", { id: "b" }),
        store("DELETE", { id: "a" }), store("GET"),
    ]);
    assert.deepEqual(results, [201, 201, 204, [{ id: "b" }]]);
});
