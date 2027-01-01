(() => {
    const themeScript = document.createElement("script");
    themeScript.src = "/games/game-theme.js";
    document.head.append(themeScript);

    const canvas = document.getElementById("puzzlecanvas");
    let pointer;
    let secondary = false;

    // The original engine handles mouse events. Avoid the duplicate tap sent by mobile browsers.
    function forward(type, event) {
        canvas.dispatchEvent(new MouseEvent(type, {
            bubbles: true, cancelable: true, view: window,
            clientX: event.clientX, clientY: event.clientY, button: secondary ? 2 : 0,
        }));
    }

    canvas.addEventListener("pointerdown", (event) => {
        if (event.pointerType === "mouse" || !event.isPrimary) return;
        event.preventDefault();
        pointer = event.pointerId;
        canvas.focus({ preventScroll: true });
        forward("mousedown", event);
    });
    canvas.addEventListener("pointermove", (event) => {
        if (pointer === event.pointerId) forward("mousemove", event);
    });
    function end(event) {
        if (pointer !== event.pointerId) return;
        pointer = null;
        forward("mouseup", event);
    }
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);

    if (!matchMedia("(any-pointer: coarse)").matches && !navigator.maxTouchPoints) return;
    const controls = document.createElement("div");
    controls.className = "touch-controls";
    canvas.parentElement.after(controls);
    const toggle = document.createElement("button");
    toggle.textContent = "Right click";
    toggle.setAttribute("aria-pressed", "false");
    toggle.onclick = () => {
        secondary = !secondary;
        toggle.setAttribute("aria-pressed", String(secondary));
    };
    controls.append(toggle);
    if (["solo", "filling", "keen", "unequal", "towers", "inertia"].includes(document.body.dataset.puzzle)) {
        for (const key of "1234567890") {
            const button = document.createElement("button");
            button.textContent = key;
            button.onclick = () => {
                canvas.focus({ preventScroll: true });
                canvas.dispatchEvent(new KeyboardEvent("keydown", { key, keyCode: key.charCodeAt(0) }));
            };
            controls.append(button);
        }
    }
})();
