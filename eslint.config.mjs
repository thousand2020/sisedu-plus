export default [{
    files: ["index.js", "src/*.{js,cjs,mjs}", "public/*.js", "public/games/*.js", "public/games/chat/*.js",
        "scripts/*.{cjs,mjs}", "test/*.{cjs,mjs}"],
    rules: {
        "no-dupe-keys": "error",
        "no-duplicate-case": "error",
        "no-func-assign": "error",
        "no-unreachable": "error",
        "no-unsafe-finally": "error",
        "no-trailing-spaces": "error",
        "semi": ["error", "always"],
        "eol-last": ["error", "always"],
    },
}];
