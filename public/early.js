//runs before the portal's own scripts (not deferred, so it loads first)
//stops the editor's back-button guard from bouncing you back in
const EDITOR = "/student/editor"; //TODO: confirm/replace with the real editor path
const inEditor = () => location.pathname.startsWith(EDITOR);
let wasEditor = inEditor();

//keep track when the portal navigates by itself
for (const fn of ["pushState", "replaceState"]) {
    const orig = history[fn];
    history[fn] = function (...args) {
        const r = orig.apply(this, args);
        wasEditor = inEditor();
        return r;
    };
}

//back/forward: if we're leaving the editor, bypass the router
window.addEventListener(
    "popstate",
    (e) => {
        if (wasEditor && !inEditor()) {
            e.stopImmediatePropagation();
            location.reload(); //loads the page you went back to, for real
        }
        wasEditor = inEditor();
    },
    true
);
