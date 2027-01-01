const voices = require("./theme-voices.json");

// Each pair of points draws one stroke on a 10 × 18 grid.
const digits = [
    [5,0, 9,2, 10,9, 9,16, 5,18, 1,16, 0,9, 1,2, 5,0],
    [1,4, 5,0, 5,18, 1,18, 9,18],
    [0,4, 2,1, 6,0, 10,3, 10,6, 0,18, 10,18],
    [0,1, 9,0, 5,8, 9,9, 10,14, 7,18, 2,18, 0,16],
    [8,18, 8,0, 0,12, 10,12],
    [10,0, 1,0, 0,8, 6,7, 10,10, 9,16, 6,18, 2,18, 0,16],
    [9,0, 5,1, 1,7, 0,13, 3,18, 7,18, 10,14, 9,10, 5,8, 1,10],
    [0,0, 10,0, 3,18],
    [5,8, 1,5, 2,1, 6,0, 9,2, 9,5, 1,11, 0,15, 3,18, 7,18, 10,15, 9,11, 5,8],
    [1,18, 6,16, 9,11, 10,5, 8,1, 4,0, 0,3, 0,7, 4,10, 9,8],
];

function encode(bytes) {
    let text = "";
    for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode(...bytes.subarray(i, i + 4096));
    return btoa(text);
}

// An indexed bitmap keeps the answer out of text, SVG and image metadata.
function image(answer) {
    const width = 160;
    const height = 52;
    const offset = 54 + 256 * 4;
    const bytes = new Uint8Array(offset + width * height);
    const data = new DataView(bytes.buffer);
    bytes.set([66, 77]);
    for (const [at, value] of [[2, bytes.length], [10, offset], [14, 40], [18, width], [22, height]]) {
        data.setUint32(at, value, true);
    }
    data.setUint16(26, 1, true);
    data.setUint16(28, 8, true);
    for (let i = 0; i < 256; i++) bytes.set([i, i, i, 0], 54 + 4 * i);
    const pixels = bytes.subarray(offset);
    pixels.fill(246);
    for (let i = 0; i < 600; i++) pixels[Math.floor(Math.random() * pixels.length)] = Math.random() * 160 + 80;
    function point(x, y, shade) {
        pixels[(height - 1 - Math.round(y)) * width + Math.round(x)] = shade;
    }
    for (let i = 0; i < 3; i++) {
        const base = 10 + Math.random() * 30;
        for (let x = 0; x < width; x++) point(x, base + 6 * Math.sin(x / 14 + i), 125);
    }
    [...answer].forEach((digit, index) => {
        const path = digits[digit];
        const left = 10 + index * 30 + Math.random() * 3;
        const top = 6 + Math.random() * 8;
        const tilt = Math.random() * 0.55 - 0.275;
        for (let i = 2; i < path.length; i += 2) {
            for (let j = 0; j <= 32; j++) {
                const x = path[i - 2] + (path[i] - path[i - 2]) * j / 32;
                const y = path[i - 1] + (path[i + 1] - path[i - 1]) * j / 32;
                for (let dx = -2; dx <= 2; dx++) {
                    for (let dy = -2; dy <= 2; dy++) {
                        if (dx * dx + dy * dy <= 4) point(left + x * 1.7 + (y - 9) * tilt + dx, top + y * 1.8 + dy, 34);
                    }
                }
            }
        }
    });
    return encode(bytes);
}

function audio(answer) {
    const samples = [...answer].map(digit => atob(voices[digit]));
    const wav = new Uint8Array(44 + samples.reduce((size, part) => size + part.length, 0));
    const data = new DataView(wav.buffer);
    const text = new TextEncoder();
    wav.set(text.encode("RIFF"));
    wav.set(text.encode("WAVEfmt "), 8);
    wav.set(text.encode("data"), 36);
    for (const [at, value] of [[4, wav.length - 8], [16, 16], [24, 8000], [28, 8000], [40, wav.length - 44]]) {
        data.setUint32(at, value, true);
    }
    data.setUint16(20, 1, true);
    data.setUint16(22, 1, true);
    data.setUint16(32, 1, true);
    data.setUint16(34, 8, true);
    let at = 44;
    for (const part of samples) {
        for (let i = 0; i < part.length; i++) wav[at++] = part.charCodeAt(i) + Math.floor(Math.random() * 5) - 2;
    }
    return encode(wav);
}

function generate() {
    const values = crypto.getRandomValues(new Uint16Array(5));
    const answer = Array.from(values, value => value % 10).join("");
    return { answer, image: image(answer), audio: audio(answer) };
}

module.exports = { generate };
