// Run with the path to a clean Chogan checkout. Only import playable pages and their dependencies.
const { cpSync, mkdirSync, readFileSync, writeFileSync } = require("node:fs");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const source = process.argv[2];
const revision = execFileSync("git", ["-C", source, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
const dest = join(__dirname, "../public/games/chogan");
const read = path => readFileSync(join(source, path), "utf8");
const copy = path => cpSync(join(source, "www", path), join(dest, path), { recursive: true });
const write = (path, text) => writeFileSync(join(dest, path), text.trimEnd() + "\n");
const existing = new Set([
    "chess", "checkers", "tictactoe", "fourrow", "klondike", "sudoku", "minesweeper", "bridges",
    "peg", "nonogram", "sliding", "flood", "tents", "takuzu", "slitherlink",
]);
const catalog = [];
mkdirSync(dest, { recursive: true });
for (const path of ["fonts", "lib", "version.js"]) copy(path);
const notices = ["OFL", "OFL-Nunito", "OFL-NotoSans", "OFL-NotoSansDevanagari"].map(name => read("www/fonts/" + name + ".txt"));
write("CREDITS.txt", ["Chogan · https://github.com/choganhq/chogan/tree/" + revision, read("LICENSE"),
    read("www/games/petgame/audio/SOURCES.md"), ...notices].join("\n\n"));

function replaceOnce(text, marker, replacement) {
    if (text.split(marker).length !== 2) throw new Error("Check Chogan integration at " + marker);
    return text.replace(marker, () => replacement);
}

const share = "    var url = 'https://choganhq.github.io/chogan/' + (gameId && /^[a-z0-9-]+$/.test(gameId) ? 'games/' + gameId + '/' : '');";
const isolated = path => read("www/lib/" + path).replaceAll("global.localStorage", "global.choganStorage");
write("lib/early.js", isolated("early.js"));
const saving = replaceOnce(isolated("chogan.js"), "    Chogan.onPause(function () { ctx.save(); });",
    "    global.choganSave = ctx.save;\n    Chogan.onPause(function () { ctx.save(); });");
const runtime = replaceOnce(saving, share,
    "    var url = global.location.origin + '/games/' + (gameId && /^[a-z0-9-]+$/.test(gameId) ? '#chogan/' + gameId : '');");
const back = `    var fromMenu = ss(NAV_KEY) === 'menu';
    if (fromMenu && global.history.length > 1) global.history.back();
    else global.location.href = '../../index.html';`;
write("lib/chogan.js", replaceOnce(runtime, back, `    if (global.parent !== global) {
      global.parent.postMessage({ type: 'sisedu-close-game' }, global.location.origin);
    } else global.location.href = '/games';`));
for (const { id, cat, name, path, people } of JSON.parse(read("www/games.json")).games) {
    if (existing.has(id)) continue;
    if (!/^[a-z0-9-]+$/.test(id) || path !== "games/" + id + "/index.html") throw new Error(id);
    copy("games/" + id);
    const page = read("www/" + path).replace(/^<link rel="canonical".*\n/m, "");
    const early = '<script src="../../lib/early.js"></script>';
    const shell = replaceOnce(page, early, '<script src="/games/editor-clock.js"></script>\n<script src="/games/audio-controls.js"></script>');
    const version = '<script src="../../version.js"></script>';
    const deferred = replaceOnce(shell, version, '<template id="chogan-scripts">\n' + early + "\n" + version);
    write(path, replaceOnce(deferred, "</body>", '</template>\n<script src="../../boot.js"></script>\n</body>'));
    catalog.push([cat, id, name.en, people]);
}
catalog.sort((a, b) => a[2].localeCompare(b[2], "en"));
write("catalog.js", "window.choganGames = [\n" + catalog.map(row => "    " + JSON.stringify(row) + ",").join("\n") + "\n];");
console.log("Imported", catalog.length, "Chogan games at", revision);
