// One database per room. Keep file data out of the join response.
function history(exec) {
    exec("CREATE TABLE IF NOT EXISTS messages (slot INTEGER PRIMARY KEY, seq INTEGER UNIQUE, entry TEXT NOT NULL, attachment TEXT)");
    return {
        list() {
            return exec("SELECT seq, entry FROM messages ORDER BY seq").map(({ seq, entry }) => {
                const event = JSON.parse(entry);
                if (event.type === "file") event.seq = seq;
                return event;
            });
        },
        append(event) {
            const { data, ...entry } = event;
            // Replace the oldest slot atomically. Sequence numbers never refer to a reused file.
            exec(`INSERT OR REPLACE INTO messages (slot, seq, entry, attachment)
                SELECT n % 100, n, ?, ? FROM (SELECT COALESCE(MAX(seq), 0) + 1 AS n FROM messages)`,
                JSON.stringify(entry), data ?? null);
        },
        file(seq) {
            const [row] = exec("SELECT entry, attachment FROM messages WHERE seq = ? AND attachment IS NOT NULL", seq);
            if (row) return { ...JSON.parse(row.entry), data: row.attachment };
        },
    };
}

module.exports = history;
