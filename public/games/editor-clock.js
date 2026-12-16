// Only virtualize time inside the editor's local player. Leave the portal,
// standalone games, live broadcasts and network transports on their own clocks.
(() => {
    const query = new URLSearchParams(location.search);
    if (window === parent || !query.has("editor") || query.get("game")?.startsWith("lichess-tv")) return;

    const now = performance.now.bind(performance);
    const epoch = Date.now;
    const schedule = window.setTimeout.bind(window);
    const cancel = window.clearTimeout.bind(window);
    const frame = window.requestAnimationFrame.bind(window);
    const cancelFrame = window.cancelAnimationFrame.bind(window);
    const pending = new Map();
    let nextId = 0;
    let stopped = null;
    let offset = 0;

    // Keep deadlines in game time so resuming never runs a backlog of ticks.
    performance.now = () => (stopped ?? now()) - offset;
    Date.now = () => epoch() - Math.round(offset + (stopped === null ? 0 : now() - stopped));

    function arm(id, task) {
        if (stopped !== null) return;
        if (task.frame) {
            task.handle = frame(timestamp => {
                pending.delete(id);
                task.callback(timestamp - offset);
            });
            return;
        }
        task.handle = schedule(() => {
            if (task.repeat) {
                task.due = performance.now() + task.delay;
                arm(id, task);
            } else pending.delete(id);
            task.callback.apply(window, task.args);
        }, Math.max(0, task.due - performance.now()));
    }

    function add(task) {
        const id = ++nextId;
        pending.set(id, task);
        arm(id, task);
        return id;
    }

    function remove(id) {
        const task = pending.get(id);
        if (!task) return;
        (task.frame ? cancelFrame : cancel)(task.handle);
        pending.delete(id);
    }

    function timer(repeat) {
        return (callback, delay = 0, ...args) => {
            delay = Math.max(0, Number(delay) || 0);
            return add({ callback, args, repeat, delay, due: performance.now() + delay });
        };
    }

    window.setTimeout = timer(false);
    window.setInterval = timer(true);
    window.requestAnimationFrame = callback => add({ callback, frame: true });
    window.clearTimeout = window.clearInterval = window.cancelAnimationFrame = remove;

    window.addEventListener("message", ({ source, origin, data }) => {
        if (source !== parent || origin !== location.origin || data?.type !== "sisedu-editor-pause") return;
        if (data.paused && stopped === null) {
            stopped = now();
            for (const task of pending.values()) (task.frame ? cancelFrame : cancel)(task.handle);
        } else if (!data.paused && stopped !== null) {
            offset += now() - stopped;
            stopped = null;
            pending.forEach((task, id) => arm(id, task));
        }
    });
})();
