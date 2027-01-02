const redirects = [
    ["/plus/settings", 308, "/settings/plus"],
    ["/settings/plus", 302, "/settings?sisedu-plus=1"],
];
const catalog = new Set(["/games", "/games/", "/games/index.html"]);
const delcard = /^\/games\/delcard\/(?:join|stats|(?:game|games|decks|dice|lab)(?:\/[\w-]+)*)\/?$/;
const assets = ["/skin.js", "/themes.js", "/theme-catalog.js", "/profile-picture.js", "/privacy.js", "/plus-settings.js", "/skin.css", "/early.js", "/sisedu-plus.svg"];

module.exports = { catalog, redirects, delcard, assets };
