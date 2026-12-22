const fs = require("node:fs/promises");
const { limit } = require("./feedback.cjs");

function createInboxStore(file) {
    let queue = Promise.resolve();

    async function transaction(method, item) {
        let items;
        try {
            items = JSON.parse(await fs.readFile(file, "utf8"));
            if (!Array.isArray(items)) throw new Error("Invalid inbox");
        } catch (error) {
            if (error.code !== "ENOENT") throw error;
            items = [];
        }
        if (method === "GET") return items;
        if (method === "DELETE") {
            items = items.filter(entry => entry.id !== item.id);
        } else {
            if (items.length >= limit) return 503;
            items.unshift(item);
        }
        await fs.writeFile(file + ".tmp", JSON.stringify(items), { mode: 0o600 });
        await fs.rename(file + ".tmp", file);
        return method === "POST" ? 201 : 204;
    }

    return (method, item) => {
        // Serialize the entire read-modify-rename cycle, including reads after writes.
        const result = queue.then(() => transaction(method, item));
        queue = result.catch(() => {});
        return result;
    };
}

module.exports = { createInboxStore };
