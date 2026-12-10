// The player sandbox gives this game an opaque origin.
const gameStorage = new Map();
const hextrisStorage = {
    getItem: (key) => gameStorage.get(key) ?? null,
    setItem: (key, value) => gameStorage.set(key, String(value)),
};
