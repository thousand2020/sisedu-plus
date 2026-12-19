const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { parse } = require("../src/feedback.cjs");

function spreadsheet() {
    const rows = [];
    const triggers = [];
    const token = crypto.randomUUID();
    const inbox = { items: [], status: 200 };
    const sheet = {
        getLastRow: () => rows.length,
        getMaxRows: () => 1000,
        setFrozenRows() {},
        setColumnWidth() {},
        getRange(first, col, count, width) {
            return {
                getValues: () => rows.slice(first - 1, first - 1 + count)
                    .map((row) => row.slice(col - 1, col - 1 + width)),
                setValues(values) {
                    assert.equal(count, values.length);
                    assert.equal(first, rows.length + 1);
                    rows.push(...values);
                    return this;
                },
                setBackground() { return this; },
                setFontColor() { return this; },
                setFontWeight() { return this; },
                setNumberFormat() { return this; },
                setWrap() { return this; },
                setVerticalAlignment() { return this; },
            };
        },
    };
    const context = {
        SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }), flush() {} },
        PropertiesService: { getScriptProperties: () => ({ getProperty: () => token }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
        UrlFetchApp: {
            fetch(url, options) {
                assert.equal(url, "https://sisedu-plus.thousandguy.fyi/plus/feedback");
                assert.equal(options.headers.Authorization, "Bearer " + token);
                assert.equal(options.followRedirects, false);
                return { getResponseCode: () => inbox.status, getContentText: () => JSON.stringify(inbox.items) };
            },
        },
        ScriptApp: {
            getProjectTriggers: () => triggers,
            newTrigger(name) {
                return {
                    timeBased() { return this; },
                    everyMinutes(n) { assert.equal(n, 5); return this; },
                    create() { triggers.push({ getHandlerFunction: () => name }); },
                };
            },
        },
    };
    runInNewContext(readFileSync(require.resolve("../integrations/feedback.gs"), "utf8"), context);
    return { ...context, rows, triggers, inbox };
}

test("sheet backfills oldest first, writes literal text and skips existing IDs", () => {
    const { installFeedbackSync, syncFeedback, inbox, rows, triggers } = spreadsheet();
    const first = parse({ kind: "Issue", text: "=1+2" });
    inbox.items = [parse({ kind: "Suggestion", text: "Two\nlines" }), first];
    installFeedbackSync();
    installFeedbackSync();
    assert.equal(triggers.length, 1);
    assert.equal(rows.length, 3);
    assert.equal(rows[1][2], "'=1+2");
    assert.equal(rows[1][3], first.id);
    assert.equal(rows[2][2], "Two\nlines");
    inbox.items = [parse({ kind: "Issue", text: "New" }), first];
    syncFeedback();
    assert.equal(rows.length, 4);
    assert.equal(rows[3][2], "New");
});

test("failed requests and mismatched columns do not overwrite sheet data", () => {
    const { installFeedbackSync, syncFeedback, inbox, rows, triggers } = spreadsheet();
    inbox.status = 403;
    assert.throws(installFeedbackSync, /403/);
    assert.equal(triggers.length, 0);
    assert.equal(rows.length, 0);
    inbox.status = 200;
    rows.push(["Existing data"]);
    assert.throws(syncFeedback, /column headings/);
    assert.equal(rows.length, 1);
});
