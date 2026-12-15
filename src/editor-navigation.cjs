// Match the editor's SvelteKit beforeNavigate hook by its messages. The
// variable names change between builds, so preserve the original expressions.
const editorGuard = /async\(\{cancel:[\w$]+,shallow:[\w$]+\}\)=>\{[^{}]*Please save your changes before leaving`,\{theme:[\w$]+\}\)\),[^{}]*Please use the Done button to leave`,\{theme:[\w$]+\}\)\)\)\}/;

module.exports = function configureEditorNavigation(source) {
    if (!source.includes("Please use the Done button to leave")) return source;
    return source.replace(editorGuard, (hook) => {
        // Skip changed bundles that already use a name introduced by the patch.
        if (/\b(?:plusType|plusDelta|plusPreferences|plusWarn|plusBack)\b/.test(hook)) return hook;
        const dirty = hook.match(/(?<![.\w$])([a-zA-Z_$][\w$]*\.hasUnsavedChanges)&&/);
        if (!dirty) return hook;
        return hook.replace("})=>{", () => `,type:plusType,delta:plusDelta})=>{
            const plusPreferences = window.siseduPlus;
            const plusWarn = plusPreferences?.enabled("warnings") ?? true;
            const plusBack = plusType === "popstate" && plusDelta < 0 && plusPreferences?.enabled("back");
            if ((plusBack || plusType === "leave") && (!plusWarn || !${dirty[1]})) return;
        `).replace(dirty[0], () => `plusWarn && ${dirty[0]}`);
    });
};
