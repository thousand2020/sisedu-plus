"use strict";

// Resolve player locations and browser permissions without touching the DOM.
function createPlayerConfig(quenq, embedded, isolated) {
    const frameSandboxes = {
        chat: "allow-scripts allow-same-origin allow-forms allow-downloads",
        jinxed: "allow-scripts allow-forms",
        "open-golf": "allow-scripts allow-same-origin",
        snake: "allow-scripts allow-same-origin",
        "connect-four": "allow-scripts allow-same-origin",
        webracing: "allow-scripts allow-same-origin",
        delcard: "allow-scripts allow-same-origin",
    };
    const htmlGames = new Set(["DailyPipes", "TropicalBlocks", "BridgeMahjong", "Klondike", "ClassicJewels"]);
    const sweetsu = "https://html5.gamemonetize.games/8ze15rudl04u3ugrn13965oquot6qdns/";
    const twoPlayerGames = {
        "basket-random": "other/Basket_Random",
        "soccer-random": "other/Soccer_Random",
        "tic-tac-toe": "other/Tic_Tac_Toe_Paper_Note_2",
        "drift-n-nitro": "g1/drift-n-nitro-v1b",
        "flip-duel": "g1/flip-duel-v1b",
    };
    const nealOrigin = "https://embed.neal.fun";
    const embeds = {
        sweetsu,
        webdashers: "https://web-dashers.github.io/",
        skribbl: "https://skribbl.io/",
        moomoo: "https://moomoo.io/",
        eaglercraft: "https://client.eaglercraft.win/eagler-files/1.8/Main/index.html",
        krunker: "https://krunker.io/",
        neal: nealOrigin + "/not-a-robot/",
    };
    for (const [game, path] of Object.entries(twoPlayerGames)) {
        embeds[game] = `https://files.twoplayergames.org/files/games/${path}/index.html`;
    }
    for (const [id, game] of Object.entries(easyFunGames)) {
        embeds[id] = "https://www.easyfun.gg/cloud-games/" + game.slug + ".html";
    }
    for (const [id, game] of Object.entries(quenq)) embeds[id] = game.url;
    for (const game of htmlGames) embeds[game] = `https://cdn.htmlgames.com/${game}/`;

    function folderFor(game) {
        if (game.startsWith("chogan/")) return "chogan";
        if (game.startsWith("puzzles/")) return "puzzles";
        if (game.startsWith("bot-") || game.startsWith("lichess") || ["chess", "checkers"].includes(game)) return "board";
        if (["sketch", "rare"].includes(game)) return "party";
        if (["human", "flash"].includes(game)) return "reflex";
        if (["cascade", "mosaic"].includes(game)) return "tiles";
        return game;
    }

    function describe(game, title, useCloudMoon) {
        const folder = folderFor(game);
        const external = Object.hasOwn(embeds, game);
        const cloudMoon = game === "fortnite" && useCloudMoon;
        const easyFun = Object.hasOwn(easyFunGames, game) && !cloudMoon;
        const audio = !external && !game.startsWith("lichess") && !game.startsWith("bot-") &&
            !["chat", "puzzles", "party", "tiles", "reflex"].includes(folder);
        const credits = external || game === "jinxed" ? "" : `/games/${folder}/CREDITS.txt`;
        const note = playerNote(game, title, external, easyFun, folder);
        if (external) return { audio, credits, note, ...externalFrame(game, easyFun, cloudMoon) };
        return { audio, credits, note, folder, sandbox: localSandbox(game, folder) };
    }

    function externalFrame(game, easyFun, cloudMoon) {
        const pointer = easyFun || ["krunker", "eaglercraft", "fortnite"].includes(game) || quenq[game]?.pointer;
        const sandbox = ["allow-scripts", "allow-same-origin"];
        const permissions = ["fullscreen", "autoplay 'none'"];
        if (pointer) sandbox.push("allow-pointer-lock");
        if (cloudMoon) sandbox.push("allow-forms");
        if (easyFun || cloudMoon) permissions.push("gamepad");
        if (quenq[game]?.isolated) permissions.push("cross-origin-isolated");
        const src = cloudMoon ? "https://web.cloudmoonapp.com/game/com.epicgames.fortnite/" : embeds[game];
        return { src, sandbox: sandbox.join(" "), allow: permissions.join("; ") };
    }

    function localSandbox(game, folder) {
        if (folder === "party") return "allow-scripts allow-same-origin";
        if (folder === "puzzles") return "allow-scripts allow-same-origin allow-downloads";
        return frameSandboxes[game] || "allow-scripts";
    }

    function playerNote(game, title, external, easyFun, folder) {
        let message = game === "wbwwb" ? "Contains cartoon violence." : "";
        if (folder === "chogan" && !embedded) message = "Chogan saves your progress in this browser.";
        if (game === "jinxed") message = "You’re playing Jinxed.party as a guest. Share the room code to invite friends. You can’t sign in or make purchases here.";
        if (quenq[game]) {
            message = "Quenq · " + title;
            if (quenq[game].isolated && !isolated) {
                message += " · This game may need a browser feature called cross-origin isolation.";
            }
        } else if (easyFun) {
            message = "Select Play to try EasyFun as a guest. You may have to wait. Sessions have a time limit, and some games require an account.";
        } else if (game === "fortnite") {
            message = "Select Play and sign in with your CloudMoon email and password. You can’t create an account here. CloudMoon may limit your play time.";
        } else if (game === "webdashers") {
            message = "Tap or press Space to jump. On a phone, turn it sideways for a wider view.";
        } else if (external && game !== "neal") {
            const provider = {
                sweetsu: "GameMonetize",
                skribbl: "skribbl.io",
                moomoo: "MooMoo.io",
                eaglercraft: "EaglercraftX 1.8 · Keyboard and mouse",
                krunker: "Krunker.io · Mouse and keyboard",
            }[game] || (htmlGames.has(game) ? "HTMLGames" : "TwoPlayerGames");
            message = provider + " · This game may show ads.";
        }
        if (external) message += " Use the game’s own controls to adjust the sound.";
        return message;
    }

    function localSource(game, folder, { inviteCode, chatRoom, request, saves }) {
        if (folder === "puzzles") return `/games/${game}.html`;
        const editor = embedded ? "&editor=1" : "";
        if (folder === "chogan") {
            const id = game.slice(7);
            // Changing only the fragment would keep the old document on restart.
            const query = "?catalog=1&launch=" + request + editor;
            return "/games/chogan/games/" + id + "/" + query + "#" + saves.start(id);
        }
        const invited = chatProtocol.validInvite(game, inviteCode);
        if (invited && game === "delcard") return "/games/delcard/join?code=" + inviteCode + editor;
        const source = folder === game ? `/games/${game}/?catalog=1` : `/games/${folder}/?game=${game}`;
        const room = game === "chat" && chatRoom ? "&room=" + chatRoom : "";
        return source + room + editor + (invited ? "#invite=" + inviteCode : "");
    }

    return { describe, localSource, nealOrigin, embeds };
}
