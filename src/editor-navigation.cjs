// Match the editor's SvelteKit beforeNavigate hook by its messages. The
// variable names change between builds, so preserve the original expressions.
const editorGuard = /async\(\{cancel:[\w$]+,shallow:[\w$]+\}\)=>\{[^{}]*Please save your changes before leaving`,\{theme:[\w$]+\}\)\),[^{}]*Please use the Done button to leave`,\{theme:[\w$]+\}\)\)\)\}/;

module.exports = function configureEditorNavigation(source) {
    if (!source.includes("Please use the Done button to leave")) return source;
    return source.replace(editorGuard, (hook) => {
        const dirty = hook.match(/([\w$]+\.hasUnsavedChanges)&&/);
        if (!dirty) return hook;
        return hook.replace("})=>{", `,type:plusType,delta:plusDelta})=>{
            const preferences = window.siseduPlus;
            const warn = preferences?.enabled("warnings") ?? true;
            const back = plusType === "popstate" && plusDelta < 0 && preferences?.enabled("back");
            if ((back || plusType === "leave") && (!warn || !${dirty[1]})) return;
        `).replace(dirty[0], `warn && ${dirty[0]}`);
    });
};
