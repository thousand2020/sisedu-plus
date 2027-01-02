/** @OnlyCurrentDoc */
// Bind this script to a private Google Sheet. Set FEEDBACK_TOKEN under
// Project Settings > Script Properties, then run installFeedbackSync once.
const inboxUrl = "https://sisedu-plus.thousandguy.fyi/plus/feedback";
const columns = ["Received (MYT)", "Type", "Feedback", "Submission ID"];

const receivedFormat = "d mmm yyyy, h:mm AM/PM";

// Sheets stores local date/time as days since 1899-12-30. Malaysia is UTC+8.
// Use serials so the rest of the workbook can keep its own time zone.
function malaysiaTime(milliseconds) {
    return (milliseconds - Date.UTC(1899, 11, 30) + 8 * 3600000) / 86400000;
}

function upgradeReceivedColumn(sheet, last) {
    if (last > 1) {
        const range = sheet.getRange(2, 1, last - 1, 1);
        const values = range.getValues().map(([value]) => {
            if (value === "" || typeof value === "number" || value instanceof Date) return [value];
            if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) || !Number.isFinite(Date.parse(value))) {
                throw new Error("Unexpected timestamp in column A. Check the Feedback tab.");
            }
            return [malaysiaTime(Date.parse(value))];
        });
        range.setNumberFormat(receivedFormat).setValues(values);
    }
    sheet.setColumnWidth(1, 210);
    sheet.getRange(1, 1, 1, 1).setValues([[columns[0]]]);
}

function installFeedbackSync() {
    syncFeedback();
    const installed = ScriptApp.getProjectTriggers().some((trigger) =>
        trigger.getHandlerFunction() === "syncFeedback");
    if (!installed) ScriptApp.newTrigger("syncFeedback").timeBased().everyMinutes(5).create();
}

function syncFeedback() {
    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) return;
    try {
        const token = PropertiesService.getScriptProperties().getProperty("FEEDBACK_TOKEN");
        if (!token || token.length < 24) throw new Error("Set FEEDBACK_TOKEN in Script Properties.");
        const response = UrlFetchApp.fetch(inboxUrl, {
            headers: { Authorization: "Bearer " + token },
            followRedirects: false,
            muteHttpExceptions: true,
        });
        const status = response.getResponseCode();
        if (status !== 200) throw new Error("Feedback inbox returned HTTP " + status + ". Check the deployment and token.");
        let items;
        try {
            items = JSON.parse(response.getContentText());
        } catch {
            throw new Error("Expected a JSON response from the feedback inbox.");
        }
        if (!Array.isArray(items)) throw new Error("Unexpected feedback response.");

        const book = SpreadsheetApp.getActiveSpreadsheet();
        const sheet = book.getSheetByName("Feedback") || book.insertSheet("Feedback");
        const last = sheet.getLastRow();
        const header = sheet.getRange(1, 1, 1, columns.length);
        if (!last) {
            header.setValues([columns]).setBackground("#142D29").setFontColor("#ffffff").setFontWeight("bold");
            sheet.setFrozenRows(1);
            [210, 115, 480, 300].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
        } else {
            const labels = header.getValues()[0];
            const legacy = labels[0] === "Received (UTC)";
            if (columns.some((label, i) => !(legacy && i === 0) && labels[i] !== label)) {
                throw new Error("Check the column headings on the Feedback tab before syncing.");
            }
            if (legacy) upgradeReceivedColumn(sheet, last);
        }

        const seen = new Set(last > 1 ? sheet.getRange(2, 4, last - 1, 1).getValues().flat() : []);
        const rows = [];
        for (const item of items.reverse()) {
            if (!item || !/^[a-f0-9-]{36}$/i.test(item.id) || !Number.isFinite(item.created) ||
                !["Issue", "Suggestion"].includes(item.kind) || typeof item.text !== "string") {
                throw new Error("Unexpected feedback entry. Check the inbox format.");
            }
            if (seen.has(item.id)) continue;
            seen.add(item.id);
            // Treat visitor input as literal text, including formula-like messages.
            const text = /^[\s\u0000-\u001f]*[=+@'-]/.test(item.text) ? "'" + item.text : item.text;
            rows.push([malaysiaTime(item.created), item.kind, text, item.id]);
        }
        if (rows.length) {
            const start = Math.max(2, last + 1);
            const extra = start + rows.length - 1 - sheet.getMaxRows();
            if (extra > 0) sheet.insertRowsAfter(sheet.getMaxRows(), extra);
            sheet.getRange(start, 1, rows.length, 1).setNumberFormat(receivedFormat);
            sheet.getRange(start, 2, rows.length, 3).setNumberFormat("@");
            sheet.getRange(start, 1, rows.length, columns.length)
                .setWrap(true).setVerticalAlignment("top").setValues(rows);
        }
        SpreadsheetApp.flush();
        syncIssues(sheet);
        SpreadsheetApp.flush();
    } finally {
        lock.releaseLock();
    }
}

const repository = "thousand2020/sisedu-plus";
const issuesUrl = "https://github.com/" + repository + "/issues/";
const draftPrefix = issuesUrl + "new?body=" + encodeURIComponent("\n\n<!-- sisedu-feedback:");
const draftSuffix = encodeURIComponent(" -->");

function githubIssues() {
    const numbers = new Map();
    const references = new Map();
    const headers = { Accept: "application/vnd.github+json" };
    const token = PropertiesService.getScriptProperties().getProperty("GITHUB_READ_TOKEN");
    if (token) headers.Authorization = "Bearer " + token;
    for (let page = 1; ; page++) {
        const url = "https://api.github.com/repos/" + repository + "/issues?state=all&per_page=100&page=" + page;
        const response = UrlFetchApp.fetch(url, { headers, followRedirects: false, muteHttpExceptions: true });
        if (response.getResponseCode() !== 200) {
            throw new Error("GitHub issue lookup failed (HTTP " + response.getResponseCode() + "). Feedback imports are saved.");
        }
        const issues = JSON.parse(response.getContentText());
        for (const issue of issues) {
            if (issue.pull_request) continue;
            numbers.set(issue.number, issue);
            const match = /<!-- sisedu-feedback:([a-f0-9-]{36}) -->/.exec(issue.body || "");
            if (match) references.set(match[1], issue);
        }
        if (issues.length < 100) return { numbers, references };
    }
}

function issueCell(value, link, issues) {
    const input = String(value ?? "").trim();
    const number = input.startsWith(issuesUrl) ? input.slice(issuesUrl.length) : input.replace(/^#/, "");
    if (/^[1-9]\d*$/.test(number)) {
        const issue = issues.numbers.get(Number(number));
        if (!issue) return { status: "Not found" };
        return { status: issue.state === "closed" ? "Closed" : "Open", text: "#" + number, url: issuesUrl + number };
    }
    if (input && input !== "Create issue") return { status: "Check link" };

    // The random reference lives in the draft URL. Never put the private
    // submission ID, message or review notes into GitHub query parameters.
    const ref = link && link.startsWith(draftPrefix) ? link.slice(draftPrefix.length, -draftSuffix.length) : "";
    if (issues.references.has(ref)) return issueCell(issues.references.get(ref).number, "", issues);
    const id = /^[a-f0-9-]{36}$/.test(ref) ? ref : Utilities.getUuid();
    return { status: "New", text: "Create issue", url: draftPrefix + id + draftSuffix };
}

function syncIssues(sheet) {
    const headings = sheet.getRange(1, 5, 1, 3);
    const [notes, status, issue] = headings.getValues()[0];
    if ((status && status !== "Status") || (issue && issue !== "GitHub issue")) {
        throw new Error("Move existing data out of columns F and G before connecting GitHub.");
    }
    if (!status || !issue) {
        if (!notes) sheet.getRange(1, 5, 1, 1).setValues([["Notes"]]);
        sheet.getRange(1, 6, 1, 2).setValues([["Status", "GitHub issue"]]);
        headings.setBackground("#142D29").setFontColor("#ffffff").setFontWeight("bold");
        sheet.setColumnWidth(6, 115);
        sheet.setColumnWidth(7, 150);
    }
    const count = sheet.getLastRow() - 1;
    if (!count) return;
    const issues = githubIssues();
    const rows = sheet.getRange(2, 4, count, 4).getValues();
    const links = sheet.getRange(2, 7, count, 1).getRichTextValues();
    rows.forEach(([id, , current, value], index) => {
        if (!id) return;
        const link = links[index][0]?.getLinkUrl();
        const next = issueCell(value, link, issues);
        if (next.url && (next.url !== link || next.text !== value)) {
            const rich = SpreadsheetApp.newRichTextValue().setText(next.text).setLinkUrl(next.url).build();
            sheet.getRange(index + 2, 7, 1, 1).setRichTextValue(rich);
        }
        if (current !== next.status) sheet.getRange(index + 2, 6, 1, 1).setValue(next.status);
    });
}
