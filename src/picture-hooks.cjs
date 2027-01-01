// The official discussion component knows the current endpoint, class and
// pagination. Reuse its scope without reading names or message text from HTML.
function patchDiscussion(source) {
    const props = source.match(/([\w$]+)\.endpoint\?\?`\/api\/class-announcements\/\$\{\1\.announcementId\}\/discussion`/);
    const page = source.match(/offset:String\(([\w$]+)\(([\w$]+)\)\),replies:Object\.entries\(\1\(([\w$]+)\)\)/);
    const group = source.match(/\.set\(`class`,String\(([\w$]+)\(([\w$]+)\)\)\)/);
    const threads = source.match(/\(\)=>([\w$]+)\(([\w$]+)\)\.threads\b/);
    if (!props || !page || !group || !threads || group[1] !== page[1] || threads[1] !== page[1]) return source;
    const section = /([\w$]+)\(([\w$]+),`aria-labelledby`,([\w$]+)\(\)\),\1\([\w$]+,`id`,\3\(\)\)/;
    if (source.match(new RegExp(section, "g"))?.length !== 1) return source;
    return source.replace(section, (original, setter, node) =>
        original + `,window.siseduPlus?.pictures?.discussion?.(${node},${props[0]},${props[1]}.initial.staff,` +
        `${page[1]}(${page[2]}),${page[1]}(${page[3]}),${page[1]}(${group[2]}),${page[1]}(${threads[2]}).threads)`);
}

function patchChat(source) {
    const row = source.match(/([\w$]+)\(([\w$]+)\)\?\.created_by===[\w$]+\.data\.session\?\.user\.id\);\s*var ([\w$]+)=[\w$]+\(\),[\w$]+=[\w$]+\(\3\)/);
    if (!row) return source;
    const content = /\(\)=>[\w$]+\.clean\(([\w$]+)\(([\w$]+)\)\?\.content\|\|``\)\]/;
    return source.replace(content, (original, read, item) => {
        if (read !== row[1] || item !== row[2]) return original;
        return original.slice(0, -1) + `,()=>window.siseduPlus?.pictures?.chat?.(${row[3]},${read}(${item})?.created_by)]`;
    });
}

module.exports = function pictureHooks(source) {
    if (source.includes("window.siseduPlus?.pictures")) return source;
    if (source.includes("/api/class-announcements/")) return patchDiscussion(source);
    if (source.includes("`Teacher_Classes_Chat`")) return patchChat(source);
    return source;
};
