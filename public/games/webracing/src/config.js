export function relayFor(location) {
    const protocol = location.protocol === "https:" ? "wss:" : "ws:";
    return `${protocol}//${location.host}/games/webracing/relay`;
}

// Keep lap records in this browser.
export function boardFor() {
    return null;
}
