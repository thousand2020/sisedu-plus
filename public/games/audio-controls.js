// Keep the player's mute in effect even when a game unmutes itself on resume.
(() => {
    const applyHowlerMute = Howler.mute.bind(Howler);
    let playerMuted = true;
    let gameMuted = false;

    function updateMute() {
        return applyHowlerMute(playerMuted || gameMuted);
    }

    Howler.mute = (muted) => {
        if (typeof muted === "boolean") gameMuted = muted;
        return updateMute();
    };
    updateMute();

    window.addEventListener("message", (event) => {
        if (event.source !== window.parent || event.origin !== location.origin ||
            event.data?.type !== "sisedu-game-audio" || typeof event.data.muted !== "boolean") {
            return;
        }
        playerMuted = event.data.muted;
        updateMute();
    });
})();
