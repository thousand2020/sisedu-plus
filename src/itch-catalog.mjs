const CATALOG_URL = "https://itch.io/games/top-rated/platform-web";
const ENTITIES = { amp: "&", apos: "'", quot: '"', lt: "<", gt: ">", nbsp: " " };

export async function itchCatalog() {
    try {
        const upstream = await fetch(CATALOG_URL, {
            redirect: "error",
            signal: AbortSignal.timeout(5000),
        });
        if (!upstream.ok) {
            return Response.json({ error: "itch.io is unavailable." }, { status: 502 });
        }

        const html = await upstream.text();
        const games = [];
        for (const match of html.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/gi)) {
            const attributes = match[1];
            const classes = attributes.match(/\bclass="([^"]*)"/i)?.[1].split(/\s+/);
            const url = attributes.match(/\bhref="(https:\/\/[a-z0-9-]+\.itch\.io\/[a-z0-9-]+)"/i)?.[1];
            if (!classes?.includes("game_link") || !classes.includes("title") || !url) {
                continue;
            }

            const title = match[2].trim().replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (entity, name) => {
                if (!name.startsWith("#")) {
                    return ENTITIES[name] ?? entity;
                }
                const hex = name[1].toLowerCase() === "x";
                const code = Number.parseInt(name.slice(hex ? 2 : 1), hex ? 16 : 10);
                return code <= 0x10FFFF ? String.fromCodePoint(code) : entity;
            });
            games.push({ title, url });
            if (games.length === 12) break;
        }

        if (games.length) {
            return Response.json(games, { headers: { "Cache-Control": "public, max-age=300" } });
        }
    } catch {
        // The direct itch.io link remains available.
    }

    return Response.json({ error: "itch.io is unavailable." }, { status: 502 });
}
