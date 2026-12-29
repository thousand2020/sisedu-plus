const gameCategories = {
    all: "All games", arcade: "Arcade", board: "Board", cards: "Cards", puzzles: "Puzzles",
    sports: "Sports & racing", party: "Party", stories: "Stories", extras: "Extras",
};

// Quenq's player CSP permits localhost but excludes our deployed domains.
function quenqGames(hostname) {
    if (hostname !== "localhost") return {};
    const player = slug => "https://static.quenq.com/apps/" + slug + "/app.html";
    return {
        "quenq-minecraft": { name: "Minecraft", url: player("minecraft"), category: "arcade", mode: "both", pointer: true },
        "quenq-vice": { name: "GTA Vice City", url: "https://vc.quenq.com/", category: "arcade", pointer: true },
        "quenq-san": { name: "GTA San Andreas", url: "https://san.quenq.com/", category: "arcade", pointer: true, isolated: true },
        "quenq-iii": { name: "GTA III", url: "https://iii.quenq.com/", category: "arcade", pointer: true },
        "quenq-zuma": { name: "Zuma Deluxe", url: player("zuma-deluxe"), category: "puzzles" },
        "quenq-igi": { name: "Project I.G.I.", url: player("project-igi"), category: "arcade", pointer: true, isolated: true },
        "quenq-driving": { name: "Dr. Driving", url: player("dr-driving"), category: "sports", mode: "both" },
        "quenq-hill": { name: "Hill Climb Racing", url: player("hill-climb-racing"), category: "sports" },
        "quenq-diamond": { name: "Diamond Rush", url: player("diamond-rush"), category: "puzzles" },
        "quenq-birds": { name: "Angry Birds Chrome", url: player("angry-birds-chrome"), category: "puzzles" },
        "quenq-pinball": { name: "3D Pinball · Space Cadet", url: player("3d-pinball-space-cadet"), category: "arcade" },
    };
}

function gameDetails(id, chogan, quenq) {
    if (quenq) return { category: quenq.category, mode: quenq.mode || "solo" };
    if (chogan) {
        const [type, slug, , people] = chogan;
        const sports = ["eightball", "airhockey", "archery", "bowling", "football", "cricket", "darts",
            "hillrider", "hoops", "minigolf", "motorush", "pingpong", "snooker"];
        const category = sports.includes(slug) ? "sports" : { skill: "arcade", puzzle: "puzzles" }[type] || type;
        return { category, mode: people > 1 ? "both" : "solo" };
    }
    if (id.startsWith("puzzles/")) return { category: "puzzles", mode: "solo" };
    const categories = {
        arcade: ["snake", "hextris", "eaglercraft", "webdashers", "flash", "flip-duel", "moomoo", "fortnite", "krunker"],
        board: ["chess", "checkers", "bot-easy", "bot-hard", "connect-four", "tic-tac-toe", "lichess"],
        cards: ["delcard", "Klondike"],
        puzzles: ["2048", "human", "neal", "cascade", "mosaic", "DailyPipes", "TropicalBlocks", "BridgeMahjong", "ClassicJewels", "sweetsu"],
        sports: ["open-golf", "webracing", "basket-random", "soccer-random", "drift-n-nitro"],
        party: ["skribbl", "rare", "sketch", "jinxed"],
        stories: ["wbwwb", "trust", "crowds"],
        extras: ["chat", "youtube", "lichess-tv", "lichess-blitz", "lichess-replay"],
    };
    const category = Object.keys(categories).find(key => categories[key].includes(id));
    let mode = "solo";
    if (category === "extras") mode = "none";
    if (category === "party" || ["moomoo", "fortnite", "krunker", "chess", "checkers", "delcard"].includes(id)) mode = "multi";
    if (["eaglercraft", "basket-random", "soccer-random", "tic-tac-toe", "flip-duel", "drift-n-nitro", "connect-four", "webracing"].includes(id)) mode = "both";
    return { category, mode };
}

function gameIconPath(id) {
    if (id.startsWith("chogan/")) return "/games/chogan/games/" + id.slice(7) + "/icon.svg";
    const local = {
        snake: "snake/img/favicon.svg",
        hextris: "hextris/images/icons/apple-touch.svg",
        "connect-four": "connect-four/favicon.svg",
        delcard: "delcard/favicon.svg",
    };
    return "/games/" + (local[id] || "menu-icons.svg#game-" + id.replace("/", "-"));
}

function gameIcon(id) {
    const path = gameIconPath(id);
    if (path.includes("#")) {
        const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        const use = document.createElementNS(svg.namespaceURI, "use");
        use.setAttribute("href", path);
        svg.setAttribute("aria-hidden", "true");
        svg.append(use);
        return svg;
    }
    const image = new Image();
    image.alt = "";
    image.loading = "lazy";
    image.src = path;
    return image;
}

function createGameMenu(select, choganGames, quenq) {
    if (Object.keys(quenq).length) {
        const group = document.createElement("optgroup");
        group.label = "Quenq · Games";
        for (const [id, game] of Object.entries(quenq)) group.append(new Option(game.name, id));
        select.append(group);
    }
    const groups = { board: "Board games", cards: "Cards", puzzle: "Puzzles", skill: "Arcade & skill" };
    const imported = new Map();
    for (const [category, label] of Object.entries(groups)) {
        const group = document.createElement("optgroup");
        group.label = "Chogan · " + label;
        for (const row of choganGames) {
            const [type, id, name] = row;
            if (type !== category) continue;
            const value = "chogan/" + id;
            group.append(new Option(name, value));
            imported.set(value, row);
        }
        if (group.children.length) select.append(group);
    }

    const search = document.querySelector("#game-search");
    const modes = document.querySelector("#game-modes");
    const categories = document.querySelector("#game-categories");
    const results = document.querySelector("#game-results");
    const count = document.querySelector("#game-count");
    const labels = { solo: "Singleplayer", multi: "Multiplayer", both: "Solo & multiplayer", none: "" };
    const games = [...select.options].filter(option => option.value).map(option => {
        const id = option.value;
        const { category, mode } = gameDetails(id, imported.get(id), quenq[id]);
        const source = option.parentElement.label || "";
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.game = id;
        const title = document.createElement("span");
        title.textContent = option.text;
        button.append(gameIcon(id), title);
        const detail = document.createElement("small");
        detail.textContent = [gameCategories[category], labels[mode]].filter(Boolean).join(" · ");
        button.append(detail);
        const keywords = [option.text, gameCategories[category], source].join(" ").toLowerCase();
        return { button, category, mode, keywords, title: option.text };
    });
    games.sort((a, b) => a.title.localeCompare(b.title, "en", { numeric: true }));

    for (const [id, name] of Object.entries(gameCategories)) {
        const button = document.createElement("button");
        button.type = "button";
        button.value = id;
        button.textContent = name;
        button.setAttribute("aria-pressed", String(id === "all"));
        categories.append(button);
    }

    function render() {
        const query = search.value.trim().toLowerCase();
        const mode = modes.querySelector('[aria-pressed="true"]').value;
        const category = categories.querySelector('[aria-pressed="true"]').value;
        const matches = games.filter(game =>
            (category === "all" || game.category === category) &&
            (mode === "all" || game.mode === "both" || game.mode === mode) &&
            game.keywords.includes(query));
        count.textContent = matches.length + (matches.length === 1 ? " result" : " results");
        // Start the first rows immediately, including after a search or filter change.
        for (const { button } of matches.slice(0, 16)) {
            const image = button.querySelector("img");
            if (image) image.loading = "eager";
        }
        results.replaceChildren(...matches.map(game => game.button));
        results.scrollTop = 0;
        if (!matches.length) {
            const reset = document.createElement("button");
            reset.type = "button";
            reset.textContent = "No matches. Clear filters";
            reset.onclick = () => {
                search.value = "";
                modes.firstElementChild.click();
                categories.firstElementChild.click();
                search.focus();
            };
            results.append(reset);
        }
    }

    for (const bar of [modes, categories]) {
        bar.addEventListener("click", event => {
            const target = event.target.closest("button");
            if (!target) return;
            for (const button of bar.children) button.setAttribute("aria-pressed", String(button === target));
            target.scrollIntoView({ block: "nearest", inline: "nearest" });
            render();
        });
    }
    search.addEventListener("input", render);
    render();
}
