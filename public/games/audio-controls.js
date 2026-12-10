// This runs after Howler and before any game code starts playing audio.
Howler.volume(0);

window.addEventListener("message", (event) => {
    if (event.source !== window.parent || event.origin !== location.origin ||
        event.data?.type !== "sisedu-game-audio" || typeof event.data.muted !== "boolean") {
        return;
    }
    Howler.volume(event.data.muted ? 0 : 1);
});
