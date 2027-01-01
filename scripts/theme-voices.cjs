// Optional regeneration only. The server uses the bundled 8 kHz mono samples.
const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const samples = Array.from({ length: 10 }, (_, digit) => {
    const input = execFileSync("espeak-ng", ["--stdout", "-v", "en-us", "-s", "145", String(digit)]);
    return execFileSync("ffmpeg", ["-loglevel", "error", "-i", "-", "-ar", "8000", "-ac", "1",
        "-f", "u8", "-"], { input }).toString("base64");
});
writeFileSync("src/theme-voices.json", JSON.stringify(samples, null, 4) + "\n");
