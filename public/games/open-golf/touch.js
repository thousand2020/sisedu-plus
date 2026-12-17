// The WebAssembly build samples canvas-relative mouse positions on each frame.
(() => {
    const canvas = document.getElementById("canvas");
    canvas.style.touchAction = "none";
    canvas.style.webkitTouchCallout = "none";
    let drag;
    let release;

    function mouse(type, point, buttons) {
        // Emscripten subtracts the canvas offset from clientX/Y. The game runs
        // without high DPI, so coordinates here stay in CSS pixels on Retina.
        canvas.dispatchEvent(new MouseEvent(type, {
            bubbles: true, cancelable: true, view: window, buttons, button: 0,
            clientX: point.clientX, clientY: point.clientY,
        }));
    }

    canvas.addEventListener("pointerdown", event => {
        if (event.pointerType === "mouse" || !event.isPrimary || drag) return;
        event.preventDefault();
        release?.();
        drag = { id: event.pointerId, start: event };
        canvas.setPointerCapture(drag.id);
        mouse("mouseenter", event, 0);
        mouse("mousemove", event, 0);
        mouse("mousedown", event, 1);
    });
    canvas.addEventListener("pointermove", event => {
        if (drag?.id === event.pointerId) mouse("mousemove", event, 1);
    });

    function finish(event) {
        if (drag?.id !== event.pointerId) return;
        // lostpointercapture can report (0, 0) on iPad. Only pointerup has
        // a shot endpoint. On interruption return to the start for zero power.
        const point = event.type === "pointerup" ? event : drag.start;
        drag = null;
        mouse("mousemove", point, 1);
        const up = () => {
            if (release !== up) return;
            release = null;
            mouse("mouseup", point, 0);
        };
        release = up;
        // Even a quick flick needs one rendered frame with the button down.
        requestAnimationFrame(() => requestAnimationFrame(up));
    }
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(type, finish);
    }
    // Suppress the second input stream from the engine's mobile callbacks.
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
        canvas.addEventListener(type, event => {
            event.preventDefault();
            event.stopImmediatePropagation();
        }, { capture: true, passive: false });
    }
})();
