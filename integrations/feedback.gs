/** @OnlyCurrentDoc */
// Bind this script to a private Google Sheet. Set FEEDBACK_TOKEN under
// Project Settings > Script Properties, then run installFeedbackSync once.
const inboxUrl = "https://sisedu-plus.thousandguy.fyi/plus/feedback";
const columns = ["Received (UTC)", "Type", "Feedback", "Submission ID"];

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
            [180, 115, 480, 300].forEach((width, index) => sheet.setColumnWidth(index + 1, width));
        } else if (header.getValues()[0].some((label, i) => label !== columns[i])) {
            throw new Error("Check the column headings on the Feedback tab before syncing.");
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
            rows.push([new Date(item.created).toISOString(), item.kind, text, item.id]);
        }
        if (rows.length) {
            const start = Math.max(2, last + 1);
            const extra = start + rows.length - 1 - sheet.getMaxRows();
            if (extra > 0) sheet.insertRowsAfter(sheet.getMaxRows(), extra);
            sheet.getRange(start, 1, rows.length, columns.length)
                .setNumberFormat("@").setWrap(true).setVerticalAlignment("top").setValues(rows);
        }
        SpreadsheetApp.flush();
    } finally {
        lock.releaseLock();
    }
}
