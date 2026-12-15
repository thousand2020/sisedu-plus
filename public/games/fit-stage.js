// Keep the original game coordinates while fitting the entire stage inside the player.
(() => {
    const height = Number(document.currentScript.dataset.height);
    const body = document.body;
    document.documentElement.style.overflow = "hidden";
    Object.assign(body.style, {
        position: "fixed",
        width: "960px",
        height: height + "px",
        left: "50%",
        top: "50%",
        touchAction: "manipulation",
    });
    function fit() {
        const viewport = document.documentElement.getBoundingClientRect();
        const scale = Math.min(viewport.width / 960, viewport.height / height);
        body.style.transform = `translate(-50%, -50%) scale(${scale})`;
    }
    window.addEventListener("resize", fit);
    fit();
})();
