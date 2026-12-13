(() => {
    const fromCatalog = new URLSearchParams(location.search).get("catalog") === "1" ||
        window.frameElement?.id === "game-player";
    if (window.parent === window || !fromCatalog) return;

    let playerMuted = true;
    const outputs = new Map();
    const AudioContextType = window.AudioContext || window.webkitAudioContext;

    if (AudioContextType && window.AudioNode) {
        const { connect, disconnect } = AudioNode.prototype;
        AudioNode.prototype.connect = function (destination, ...ports) {
            const context = this.context;
            if (!(context instanceof AudioContextType) || destination !== context.destination) {
                return connect.call(this, destination, ...ports);
            }

            // Route only the final output through a gain shared by this context.
            let output = outputs.get(context);
            if (!output) {
                output = context.createGain();
                output.gain.value = playerMuted ? 0 : 1;
                connect.call(output, destination);
                outputs.set(context, output);
            }
            connect.call(this, output, ...ports);
            return destination;
        };

        AudioNode.prototype.disconnect = function (...args) {
            if (args[0] === this.context.destination && outputs.has(this.context)) {
                args[0] = outputs.get(this.context);
            }
            return disconnect.apply(this, args);
        };
    }

    const media = HTMLMediaElement.prototype;
    const mute = Object.getOwnPropertyDescriptor(media, "muted");
    const play = media.play;
    const gameMuted = new WeakMap();
    const playing = new Set();

    function applyMediaMute(element) {
        const requestedMute = gameMuted.get(element) ?? mute.get.call(element);
        gameMuted.set(element, requestedMute);
        mute.set.call(element, playerMuted || requestedMute);
    }

    Object.defineProperty(media, "muted", {
        ...mute,
        get() { return gameMuted.get(this) ?? mute.get.call(this); },
        set(value) {
            gameMuted.set(this, Boolean(value));
            applyMediaMute(this);
        },
    });

    function trackMedia(element) {
        applyMediaMute(element);
        if (playing.has(element)) return;
        playing.add(element);
        const events = new AbortController();
        const stopTracking = () => {
            events.abort();
            playing.delete(element);
        };
        for (const type of ["pause", "ended", "error", "emptied"]) {
            element.addEventListener(type, stopTracking, { signal: events.signal });
        }
    }

    media.play = function (...args) {
        applyMediaMute(this);
        const playback = play.apply(this, args);
        playback?.then(() => {
            if (!this.paused) trackMedia(this);
        }, () => {});
        return playback;
    };
    document.addEventListener("play", (event) => {
        if (event.target instanceof HTMLMediaElement) trackMedia(event.target);
    }, true);

    window.addEventListener("message", (event) => {
        if (event.source !== window.parent || event.origin !== location.origin ||
            event.data?.type !== "sisedu-game-audio" || typeof event.data.muted !== "boolean") {
            return;
        }
        playerMuted = event.data.muted;
        outputs.forEach((output, context) => {
            if (context.state === "closed") {
                outputs.delete(context);
            } else {
                output.gain.value = playerMuted ? 0 : 1;
            }
        });
        playing.forEach(applyMediaMute);
    });
})();
