// The desktop build samples mouse position and button state during the render loop.
(() => {
    const canvas = document.getElementById("canvas");
    canvas.style.touchAction = "none";
    let pointer;
    let release;

    function mouse(type, event, buttons) {
        canvas.dispatchEvent(new MouseEvent(type, {
            bubbles: true, cancelable: true, view: window, buttons,
            clientX: event.clientX, clientY: event.clientY,
        }));
    }

    canvas.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" || !event.isPrimary) return;
        event.preventDefault();
        if (release) release();
        pointer = event.pointerId;
        canvas.setPointerCapture(pointer);
        mouse("mouseenter", event, 0);
        mouse("mousemove", event, 0);
        mouse("mousedown", event, 1);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (pointer === event.pointerId) mouse("mousemove", event, 1);
    });
    canvas.addEventListener("lostpointercapture", (event) => {
        if (event.pointerId !== pointer) return;
        pointer = null;
        const finish = () => {
            if (release !== finish) return;
            release = null;
            mouse("mouseup", event, 0);
        };
        release = finish;
        requestAnimationFrame(() => requestAnimationFrame(finish));
    });
    // Avoid a second input stream from the engine's mobile callbacks.
    for (const type of ["touchstart", "touchmove", "touchend", "touchcancel"]) {
        canvas.addEventListener(type, (event) => {
            event.preventDefault();
            event.stopImmediatePropagation();
        }, { capture: true, passive: false });
    }
})();
