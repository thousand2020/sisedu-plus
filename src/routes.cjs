const redirects = [
    ["/plus/settings", 308, "/settings/plus"],
    ["/settings/plus", 302, "/settings?sisedu-plus=1"],
];
const delcard = /^\/games\/delcard\/(?:join|stats|(?:game|games|decks|dice|lab)(?:\/[\w-]+)*)\/?$/;
const assets = ["/skin.js", "/plus-settings.js", "/skin.css", "/early.js", "/sisedu-plus.svg"];

module.exports = { redirects, delcard, assets };
