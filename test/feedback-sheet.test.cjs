const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { parse } = require("../src/feedback.cjs");

function spreadsheet() {
    const rows = [];
    const triggers = [];
    const links = new Map();
    const github = { items: [], status: 200 };
    const formats = new Map();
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
                getRichTextValues: () => rows.slice(first - 1, first - 1 + count)
                    .map((_, i) => [{ getLinkUrl: () => links.get(first + i) }]),
                setRichTextValue(rich) {
                    this.setValue(rich.text);
                    links.set(first, rich.url);
                },
                setValue(value) { rows[first - 1][col - 1] = value; },
                setValues(values) {
                    assert.equal(count, values.length);
                    values.forEach((valuesRow, i) => {
                        assert.equal(valuesRow.length, width);
                        const row = rows[first - 1 + i] ??= [];
                        valuesRow.forEach((v, j) => { row[col - 1 + j] = v; });
                    });
                    return this;
                },
                setBackground() { return this; },
                setFontColor() { return this; },
                setFontWeight() { return this; },
                setNumberFormat(format) {
                    formats.set(first + "," + col, format);
                    return this;
                },
                setWrap() { return this; },
                setVerticalAlignment() { return this; },
            };
        },
    };
    const context = {
        Utilities: { getUuid: () => crypto.randomUUID() },
        SpreadsheetApp: {
            newRichTextValue: () => ({
                setText(text) { this.text = text; return this; },
                setLinkUrl(url) { this.url = url; return this; },
                build() { return this; },
            }),
            getActiveSpreadsheet: () => ({ getSheetByName: () => sheet }), flush() {} },
        PropertiesService: { getScriptProperties: () => ({ getProperty: (name) => name === "FEEDBACK_TOKEN" ? token : null }) },
        LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
        UrlFetchApp: {
            fetch(url, options) {
                if (url.startsWith("https://api.github.com/repos/thousand2020/sisedu-plus/issues?")) {
                    assert.equal(options.headers.Authorization, undefined);
                    assert.equal(options.followRedirects, false);
                    const offset = (Number(new URL(url).searchParams.get("page")) - 1) * 100;
                    return { getResponseCode: () => github.status,
                        getContentText: () => JSON.stringify(github.items.slice(offset, offset + 100)) };
                }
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
    return { ...context, rows, triggers, inbox, formats, github, links };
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

test("received dates migrate once to sortable Malaysia time without changing other cells", () => {
    const { rows, formats, inbox, syncFeedback } = spreadsheet();
    rows.push(["Received (UTC)", "Type", "Feedback", "Submission ID", "Notes"]);
    rows.push(["2026-12-31T16:00:00.000Z", "Issue", "Old", "abc", "Keep"]);
    const item = parse({ kind: "Suggestion", text: "New" });
    item.created = Date.parse("2027-01-01T04:30:00Z");
    inbox.items = [item];
    syncFeedback();
    syncFeedback();
    assert.equal(rows[0][0], "Received (MYT)");
    assert.equal(rows[1][0], 46388);
    assert.deepEqual(rows[1].slice(1, 5), ["Issue", "Old", "abc", "Keep"]);
    assert.equal(rows[2][0], 46388 + 12.5 / 24);
    assert.equal(rows.length, 3);
    assert.equal(formats.get("2,1"), "d mmm yyyy, h:mm AM/PM");
    assert.equal(formats.get("3,1"), formats.get("2,1"));
});

test("private feedback stays out of drafts and issues track closure and reopening", () => {
    const { syncFeedback, rows, links, inbox, github } = spreadsheet();
    const item = parse({ kind: "Suggestion", text: "Private example" });
    inbox.items = [item];
    syncFeedback();
    assert.equal(rows[1][5], "New");
    assert.equal(rows[1][6], "Create issue");
    const draft = new URL(links.get(2));
    const body = draft.searchParams.get("body");
    assert.match(body.trim(), /^<!-- sisedu-feedback:[a-f0-9-]{36} -->$/);
    assert.ok(!body.includes(item.id) && !body.includes(item.text));
    github.items = Array(100).fill({ number: 1, body, pull_request: {} });
    syncFeedback();
    assert.equal(links.get(2), draft.href);
    github.items.push({ number: 42, state: "open", body });
    syncFeedback();
    assert.equal(rows[1][5], "Open");
    assert.equal(links.get(2), "https://github.com/thousand2020/sisedu-plus/issues/42");
    github.items[100] = { number: 42, state: "closed", body: "Edited" };
    syncFeedback();
    assert.equal(rows[1][5], "Closed");
    github.items[100].state = "open";
    syncFeedback();
    assert.equal(rows[1][5], "Open");
});

test("existing issue links work and API failures preserve status and inbox imports", () => {
    const { syncFeedback, rows, inbox, github } = spreadsheet();
    inbox.items = [parse({ kind: "Issue", text: "One" })];
    syncFeedback();
    rows[1][6] = "https://github.com/thousand2020/sisedu-plus/issues/3";
    github.items = [{ number: 3, state: "closed" }];
    syncFeedback();
    assert.equal(rows[1][5], "Closed");
    assert.equal(rows[1][6], "#3");
    github.status = 403;
    inbox.items.push(parse({ kind: "Issue", text: "Two" }));
    assert.throws(syncFeedback, /GitHub issue lookup failed/);
    assert.equal(rows.length, 3);
    assert.equal(rows[1][5], "Closed");
});
