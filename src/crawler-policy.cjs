// Compile the site's grouped User-agent directives and literal path prefixes once.
function crawlerPolicy(source) {
    const groups = new Map();
    let agents = [];
    let sawRule = false;
    for (const line of source.split(/\r?\n/)) {
        const field = line.split("#", 1)[0].match(/^\s*(user-agent|allow|disallow)\s*:\s*(.*?)\s*$/i);
        if (!field) continue;
        const directive = field[1].toLowerCase();
        const value = field[2];
        if (directive === "user-agent") {
            if (sawRule) agents = [];
            sawRule = false;
            agents.push(value.toLowerCase());
        } else {
            sawRule = true;
            if (!value.startsWith("/")) continue;
            for (const agent of agents) {
                if (!groups.has(agent)) groups.set(agent, []);
                groups.get(agent).push({ path: value, directive });
            }
        }
    }

    function match(agent, path) {
        let best;
        for (const rule of groups.get(agent) || []) {
            if (!path.startsWith(rule.path)) continue;
            if (!best || rule.path.length > best.path.length ||
                (rule.path.length === best.path.length && rule.directive === "allow")) best = rule;
        }
        return best?.directive;
    }

    return (userAgent, path, verified) => {
        // Keep hyphenated names intact so Applebot-Extended cannot inherit Applebot's access.
        const tokens = userAgent.toLowerCase().match(/[a-z0-9_-]+/g) || [];
        let allowed = false;
        for (const token of tokens) {
            if (!groups.has(token)) continue;
            const rule = match(token, path);
            if (rule === "disallow") return rule;
            if (rule === "allow") allowed = true;
        }
        if (allowed) return "allow";
        // The wildcard covers crawlers, not every browser visiting the site.
        if (verified || tokens.some(token => /(?:bot|spider|crawler|scraper)(?:$|[-_0-9])/.test(token))) {
            return match("*", path);
        }
    };
}

module.exports = crawlerPolicy;
