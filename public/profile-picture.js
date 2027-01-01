(() => {
    const key = "sisedu-plus:profile-picture";
    const jpeg = /^data:image\/jpeg;base64,[a-zA-Z0-9+/]+=*$/;
    const clamp = value => Math.max(0, Math.min(100, value));

    function read() {
        try {
            const item = JSON.parse(localStorage.getItem(key));
            if (item && jpeg.test(item.photo) && jpeg.test(item.crop) &&
                [item.zoom, item.x, item.y].every(Number.isFinite)) return item;
        } catch {
            // Keep the portal's initials if storage is unavailable.
        }
        return null;
    }

    function show(item) {
        const root = document.documentElement;
        root.classList.toggle("plus-has-picture", Boolean(item));
        if (item) root.style.setProperty("--plus-picture", 'url("' + item.crop + '")');
        else root.style.removeProperty("--plus-picture");
    }

    // Decode raster files only. Re-encode pixels to discard metadata and bound storage.
    async function resize(file) {
        if (file.size > 8 * 1024 * 1024) throw new Error("Choose a picture under 8 MB.");
        const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
        const starts = (...values) => values.every((value, i) => bytes[i] === value);
        if (!starts(255, 216, 255) && !starts(137, 80, 78, 71, 13, 10, 26, 10) &&
            !(starts(82, 73, 70, 70) && String.fromCharCode(...bytes.slice(8)) === "WEBP")) {
            throw new Error("Choose a JPEG, PNG or WebP picture.");
        }
        const bitmap = await createImageBitmap(file);
        try {
            const factor = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.max(1, Math.round(bitmap.width * factor));
            canvas.height = Math.max(1, Math.round(bitmap.height * factor));
            const ctx = canvas.getContext("2d");
            ctx.fillStyle = "#fff";
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            return canvas.toDataURL("image/jpeg", 0.88);
        } finally {
            bitmap.close();
        }
    }

    async function request(body) {
        const response = await fetch("/plus/profile-pictures", {
            method: "POST", credentials: "same-origin", referrerPolicy: "origin",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body), signal: AbortSignal.timeout(18000),
        });
        if (!response.ok) throw new Error(response.status === 401 ?
            "Couldn’t verify your school account. Sign in again and retry." : "Couldn’t reach picture sharing. Try again later.");
        return response.json();
    }

    // Send only the crop as pixels. No metadata, filenames or original image leave the browser.
    function pixels(canvas) {
        const copy = document.createElement("canvas");
        copy.width = copy.height = 72;
        const context = copy.getContext("2d");
        context.drawImage(canvas, 0, 0, 72, 72);
        const data = context.getImageData(0, 0, 72, 72).data;
        let raw = "";
        for (let i = 0; i < data.length; i += 4) raw += String.fromCharCode(data[i], data[i + 1], data[i + 2]);
        return btoa(raw);
    }

    function thumbnails(result) {
        const urls = result.pictures.map(encoded => {
            const raw = atob(encoded);
            if (raw.length !== 72 * 72 * 3) throw new Error();
            const canvas = document.createElement("canvas");
            canvas.width = canvas.height = 72;
            const ctx = canvas.getContext("2d");
            const image = ctx.createImageData(72, 72);
            for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
                image.data[j] = raw.charCodeAt(i);
                image.data[j + 1] = raw.charCodeAt(i + 1);
                image.data[j + 2] = raw.charCodeAt(i + 2);
                image.data[j + 3] = 255;
            }
            ctx.putImageData(image, 0, 0);
            return canvas.toDataURL();
        });
        return new Map(result.authors.map(([id, slot]) => [id, urls[slot]]));
    }

    function decorate(node, url, kind) {
        node.classList.toggle(kind, Boolean(url));
        if (url) node.style.setProperty("--plus-portrait", 'url("' + url + '")');
        else node.style.removeProperty("--plus-portrait");
    }

    const pending = new WeakMap();
    function discussion(section, endpoint, staff, offset, pages, classId, threads) {
        if (!section) return;
        pending.delete(section);
        for (const avatar of section.querySelectorAll(".plus-comment-picture, .plus-own-picture")) {
            avatar.classList.remove("plus-own-picture");
            decorate(avatar, null, "plus-comment-picture");
        }
        if (!Array.isArray(threads) || !threads.length) return;
        const token = {};
        pending.set(section, token);
        queueMicrotask(async () => {
            if (!section.isConnected || pending.get(section) !== token) return;
            try {
                // The portal marks the viewer’s comments. Never match names or initials.
                const own = new Set();
                for (const thread of threads) {
                    if (thread.own === true) own.add(String(thread.id));
                    for (const reply of thread.replies || []) {
                        if (reply.own === true) own.add(String(reply.id));
                    }
                }
                const avatars = new Map();
                for (const row of section.querySelectorAll('[id^="comment-"]')) {
                    const avatar = row.querySelector(':scope > span.rounded-full[aria-hidden="true"]');
                    if (!avatar) continue;
                    const id = row.id.slice(8);
                    avatar.classList.toggle("plus-own-picture", own.has(id));
                    avatars.set(id, avatar);
                }
                const replies = Object.entries(pages).map(([id, page]) => id + ":" + page).join(",");
                const result = await request({ action: "discussion", endpoint, view: staff ? "staff" : "student",
                    offset, classId, replies });
                if (!section.isConnected || pending.get(section) !== token) return;
                const images = thumbnails(result);
                for (const [id, avatar] of avatars) {
                    if (avatar.parentElement?.id === "comment-" + id) {
                        decorate(avatar, images.get(id), "plus-comment-picture");
                    }
                }
            } catch {
                // Keep the local preview and everyone else’s initials when sharing is unavailable.
            }
        });
    }

    const queued = new Map();
    let scheduled = false;
    function chat(node, author) {
        if (!node) return;
        if (pending.get(node) !== author) decorate(node, null, "plus-chat-picture");
        pending.set(node, author);
        queued.set(node, author);
        if (scheduled) return;
        scheduled = true;
        queueMicrotask(async () => {
            scheduled = false;
            const rows = Array.from(queued).filter(([row]) => row.isConnected);
            queued.clear();
            const authors = [...new Set(rows.map(([, id]) => id).filter(Boolean))];
            try {
                while (authors.length) {
                    const ids = authors.splice(0, 40);
                    const images = thumbnails(await request({ action: "chat", ids }));
                    for (const [row, id] of rows) {
                        if (row.isConnected && pending.get(row) === id && ids.includes(id)) {
                            decorate(row, images.get(id), "plus-chat-picture");
                        }
                    }
                }
            } catch {
                // Never interrupt the portal's chat rendering.
            }
        });
    }

    window.siseduPlus.pictures = { discussion, chat };

    window.siseduPlus.mountPicture = panel => {
        panel.hidden = false;
        const button = name => panel.querySelector('[data-picture="' + name + '"]');
        const file = panel.querySelector('[type="file"]');
        const crop = panel.querySelector(".plus-picture-crop");
        const canvas = panel.querySelector("canvas");
        const ctx = canvas.getContext("2d");
        const status = panel.querySelector("output");
        const [zoom, x, y] = panel.querySelectorAll('[type="range"]');
        let photo;
        let drag;
        let version = 0;

        function draw() {
            const side = Math.min(photo.width, photo.height) * 100 / zoom.valueAsNumber;
            const width = Math.max(0, photo.width - side);
            const height = Math.max(0, photo.height - side);
            x.disabled = !width;
            y.disabled = !height;
            ctx.drawImage(photo, width * x.valueAsNumber / 100, height * y.valueAsNumber / 100,
                side, side, 0, 0, canvas.width, canvas.height);
            return { width: width / side, height: height / side };
        }

        async function load(item, source) {
            const request = ++version;
            crop.hidden = true;
            button("share").disabled = true;
            button("remove").hidden = !read();
            status.textContent = "";
            if (!item && !source) {
                photo = null;
                return;
            }
            try {
                const image = new Image();
                image.src = source ? await resize(source) : item.photo;
                await image.decode();
                if (request !== version) return;
                photo = image;
                zoom.value = item?.zoom ?? 100;
                x.value = item?.x ?? 50;
                y.value = item?.y ?? 50;
                crop.hidden = false;
                button("share").disabled = false;
                draw();
            } catch (error) {
                if (request !== version) return;
                crop.hidden = !photo;
                button("share").disabled = !photo;
                status.textContent = error.name === "Error" ? error.message : "Couldn’t open this picture. Try another file.";
            }
        }

        function confirm(item) {
            window.siseduPlus.confirmDisplay(
                () => show(item),
                () => {
                    try {
                        if (item?.crop !== read()?.crop) {
                            for (const room of "ABCDEF") localStorage.removeItem("sisedu-plus:chat-picture:" + room);
                        }
                        if (item) localStorage.setItem(key, JSON.stringify(item));
                        else localStorage.removeItem(key);
                        if (!item) load(null);
                        button("remove").hidden = !item;
                        status.textContent = item ? "Picture saved in this browser." : "Your initials are back here. Choose Stop sharing to remove a shared copy.";
                    } catch {
                        show(read());
                        status.textContent = "Couldn’t save. Check your browser’s storage settings.";
                    }
                },
                () => show(read())
            );
        }

        const sharing = panel.querySelector(".plus-picture-sharing");
        async function publish(sharingEnabled) {
            if (sharingEnabled && (!photo || !window.confirm("Share this crop with signed-in Sisedu Plus users on your current school account?"))) return;
            button("share").disabled = button("unshare").disabled = true;
            sharing.textContent = "Updating…";
            try {
                const result = await request(sharingEnabled ? { action: "share", pixels: pixels(canvas) } : { action: "remove" });
                sharing.textContent = result.shared ?
                    "Shared. Open your discussions to link your comments." :
                    "Sharing stopped. Open pages may show the old picture until refreshed.";
            } catch (error) {
                sharing.textContent = error.message;
            } finally {
                button("unshare").disabled = false;
                button("share").disabled = !photo;
            }
        }
        button("share").onclick = () => publish(true);
        button("unshare").onclick = () => publish(false);
        button("choose").onclick = () => file.click();
        file.onchange = () => {
            const source = file.files[0];
            file.value = "";
            if (source) return load(null, source);
        };
        button("reset").onclick = () => {
            zoom.value = 100;
            x.value = y.value = 50;
            draw();
        };
        button("save").onclick = () => confirm({
            photo: photo.src, crop: canvas.toDataURL("image/jpeg", 0.92),
            zoom: zoom.valueAsNumber, x: x.valueAsNumber, y: y.valueAsNumber,
        });
        button("remove").onclick = () => confirm(null);
        for (const slider of [zoom, x, y]) slider.oninput = draw;
        canvas.onpointerdown = event => {
            if (!event.isPrimary || event.button !== 0) return;
            canvas.setPointerCapture(event.pointerId);
            drag = { id: event.pointerId, left: event.clientX, top: event.clientY,
                x: x.valueAsNumber, y: y.valueAsNumber, ...draw() };
        };
        canvas.onpointermove = event => {
            if (drag?.id !== event.pointerId) return;
            const size = canvas.getBoundingClientRect().width;
            if (drag.width) x.value = clamp(drag.x - (event.clientX - drag.left) * 100 / (size * drag.width));
            if (drag.height) y.value = clamp(drag.y - (event.clientY - drag.top) * 100 / (size * drag.height));
            draw();
        };
        canvas.onlostpointercapture = () => { drag = null; };
        panel.ontoggle = () => {
            if (panel.open && !photo) load(read());
        };
    };

    window.addEventListener("storage", event => {
        if (event.key === key || event.key === null) show(read());
    });
    window.addEventListener("pageshow", () => show(read()));
    show(read());
})();
