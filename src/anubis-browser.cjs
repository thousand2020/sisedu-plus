// Techaro Anubis v1.29.1 "fast" client, with a stateless verifier for Workers Free.
const encoder = new TextEncoder();
const difficulty = 3;
const ttl = 300;
const assets = "/.within.website/x/cmd/anubis/static/";

function hex(bytes) {
    return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

async function challengeData(key, origin, agent, id, test) {
    const message = encoder.encode(JSON.stringify(["anubis-v1", origin, agent, id, test, difficulty]));
    return hex(await crypto.subtle.sign("HMAC", key, message));
}

async function challenge(key, origin, agent, now, test) {
    const id = now + "." + crypto.randomUUID();
    const randomData = await challengeData(key, origin, agent, id, test);
    const config = { rules: { algorithm: "fast", difficulty }, challenge: { id, randomData } };
    return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Checking your browser · sisedu-plus</title>
<link rel="stylesheet" href="${assets}check.css">
<script type="application/json" id="anubis_version">"v1.29.1"</script>
<script type="application/json" id="anubis_base_prefix">""</script>
<script type="application/json" id="anubis_public_url">""</script>
<script type="application/json" id="anubis_challenge">${JSON.stringify(config)}</script>
<script type="module" src="${assets}js/main.mjs"></script>
</head><body><main>
<img id="image" src="${assets}img/pensive.webp" width="160" height="160" alt="">
<h1 id="title">Checking your browser</h1>
<p>Anubis checks your browser to slow down bots. The page opens automatically when the check finishes.</p>
<noscript>Enable JavaScript and cookies, then reload this page.</noscript>
<div id="progress" role="progressbar" aria-label="Verification"><div></div></div>
<p id="status" role="status">Starting Anubis…</p>
<footer>Powered by Techaro Anubis · Art by CELPHASE</footer>
</main></body></html>`;
}

async function verified(key, origin, agent, now, test, params) {
    const id = params.get("id") || "";
    const nonce = params.get("nonce") || "";
    if (!test || !/^\d{10}\.[a-f0-9-]{36}$/.test(id) || !/^\d{1,15}$/.test(nonce)) return false;
    const issued = Number(id.slice(0, 10));
    if (issued > now + 10 || now - issued >= ttl) return false;
    const data = await challengeData(key, origin, agent, id, test);
    const digest = hex(await crypto.subtle.digest("SHA-256", encoder.encode(data + nonce)));
    return digest.startsWith("0".repeat(difficulty)) && digest === params.get("response");
}

module.exports = { assets, challenge, verified };
