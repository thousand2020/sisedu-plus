"use strict";

// Only decoded text and bounded pixels cross the chat socket.
const chatAttachments = (() => {
    async function prepareFile(file) {
        if (!file?.size) return;
        if (/\.txt$/i.test(file.name) && file.size <= chatProtocol.textLimit) {
            const data = new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer());
            return chatProtocol.attachment({ kind: "text", data });
        }
        if (file.size > 5 * 1024 * 1024) return;
        const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
        const png = /\.png$/i.test(file.name) && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => header[i] === n);
        const jpeg = /\.jpe?g$/i.test(file.name) && header[0] === 255 && header[1] === 216 && header[2] === 255;
        if (!png && !jpeg) return;
        const image = await createImageBitmap(file.slice(0, file.size, png ? "image/png" : "image/jpeg"));
        try {
            const scale = Math.min(1, chatProtocol.edge / Math.max(image.width, image.height),
                Math.sqrt(chatProtocol.pixels / (image.width * image.height)));
            const canvas = document.createElement("canvas");
            const width = canvas.width = Math.max(1, Math.floor(image.width * scale));
            const height = canvas.height = Math.max(1, Math.floor(image.height * scale));
            const context = canvas.getContext("2d");
            context.drawImage(image, 0, 0, width, height);
            let bytes = "";
            for (const byte of context.getImageData(0, 0, width, height).data) bytes += String.fromCharCode(byte);
            return { kind: "pixels", width, height, data: btoa(bytes) };
        } finally {
            image.close();
        }
    }

    function addDownload(bubble, blob, name, label) {
        if (!blob) return;
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download = name;
        link.textContent = label;
        bubble.append(link);
    }

    async function copyText(preview, statusLine) {
        try {
            await navigator.clipboard.writeText(preview.textContent);
            statusLine.textContent = "Text copied.";
        } catch {
            const selection = window.getSelection();
            selection.selectAllChildren(preview);
            statusLine.textContent = "Text selected. Use your device’s Copy command.";
        }
    }

    function showFile(bubble, event, statusLine) {
        const file = chatProtocol.attachment(event);
        if (!file) return;
        if (file.kind === "text") {
            const preview = document.createElement("pre");
            preview.textContent = file.data;
            bubble.append(preview);
            const blob = new Blob([file.data], { type: "text/plain;charset=utf-8" });
            addDownload(bubble, blob, "chat.txt", "Save TXT");
            const copy = document.createElement("button");
            copy.textContent = "Copy text";
            copy.onclick = () => copyText(preview, statusLine);
            bubble.append(copy);
        } else {
            const canvas = document.createElement("canvas");
            canvas.width = file.width;
            canvas.height = file.height;
            const bytes = Uint8ClampedArray.from(atob(file.data), c => c.charCodeAt(0));
            canvas.getContext("2d").putImageData(new ImageData(bytes, file.width, file.height), 0, 0);
            bubble.append(canvas);
            canvas.toBlob(blob => {
                if (bubble.isConnected) addDownload(bubble, blob, "chat.png", "Save PNG");
            }, "image/png");
        }
    }

    function release(bubble) {
        const link = bubble.querySelector("a[download]");
        if (link) URL.revokeObjectURL(link.href);
    }

    return { prepareFile, showFile, release };
})();
