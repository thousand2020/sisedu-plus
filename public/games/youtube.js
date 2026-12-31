// Only pass a video ID to the official player. Never navigate to the pasted URL.
function youtubeVideoId(input) {
    const value = input.trim();
    const valid = /^[a-zA-Z0-9_-]{11}$/;
    if (valid.test(value)) return value;
    try {
        const url = new URL(/^https?:\/\//i.test(value) ? value : "https://" + value);
        const host = url.hostname.replace(/^www\./, "");
        const [, type, id] = url.pathname.split("/");
        if (host === "youtu.be") return valid.test(type) ? type : null;
        if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com"].includes(host)) return null;
        if (type === "watch") {
            const video = url.searchParams.get("v");
            return video && valid.test(video) ? video : null;
        }
        return ["shorts", "embed", "live"].includes(type) && valid.test(id) ? id : null;
    } catch {
        return null;
    }
}

function createYoutubeBrowser(player, controls, panel) {
    const browser = document.querySelector("#youtube-browser");
    const form = document.querySelector("#youtube-form");
    const input = document.querySelector("#youtube-link");
    const status = document.querySelector("#youtube-status");
    const topics = document.querySelector("#youtube-topics");
    const grid = document.querySelector("#youtube-videos");
    const more = document.querySelector("#youtube-more");
    const back = document.querySelector("#youtube-back");
    const submit = document.querySelector("#youtube-submit");
    const playId = document.querySelector("#youtube-play-id");
    let feed;
    let loadingFeed;
    let request;
    let selected;
    let results = [];
    let shown = 0;
    let nextPage;
    let search;
    let scrollTop = 0;

    async function play(id, source) {
        selected = source;
        if (!feed || feed.wideSearch) {
            const previousStatus = status.textContent;
            status.textContent = "Checking video…";
            try {
                const video = await load({ id });
                if (!video.playable) {
                    status.textContent = "YouTube can’t play this video here. It may be private or unavailable.";
                    return;
                }
                status.textContent = previousStatus;
            } catch (error) {
                if (error.name === "AbortError") return;
                if (error.status !== 503) {
                    status.textContent = error.status === 429 ? "YouTube quota reached. Try again later."
                        : "Couldn’t check this video. Try again.";
                    return;
                }
                status.textContent = previousStatus;
            }
        }
        request?.abort();
        scrollTop = panel.scrollTop;
        browser.hidden = panel.hidden = true;
        // Use privacy-enhanced playback for every video, including Made for Kids.
        player.src = "https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&mute=1";
        player.hidden = controls.hidden = back.hidden = false;
        controls.scrollIntoView({ block: "nearest" });
    }

    function card(video) {
        const button = document.createElement("button");
        button.type = "button";
        const image = document.createElement("img");
        image.alt = "";
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";
        image.src = "https://i.ytimg.com/vi/" + video.id + "/hqdefault.jpg";
        const title = document.createElement("span");
        title.textContent = video.title;
        const channel = document.createElement("small");
        channel.textContent = video.channel;
        button.title = video.title;
        button.append(image, title, channel);
        button.addEventListener("click", () => play(video.id, button));
        return button;
    }

    function append() {
        const batch = results.slice(shown, shown + 18);
        grid.append(...batch.map(card));
        shown += batch.length;
        more.hidden = shown >= results.length && !nextPage;
    }

    function display(videos, message) {
        results = videos;
        shown = 0;
        grid.replaceChildren();
        status.textContent = message;
        append();
    }

    function filter(topic, query = "") {
        request?.abort();
        more.disabled = false;
        nextPage = null;
        for (const button of topics.children) {
            button.setAttribute("aria-pressed", String(!query && button.textContent === topic));
        }
        const words = query.toLowerCase().split(/\s+/);
        const videos = feed.videos.filter(video => {
            if (topic !== "Latest" && topic !== video.topic) return false;
            const text = [video.title, video.channel, video.topic].join(" ").toLowerCase();
            return words.every(word => text.includes(word));
        });
        const scope = feed.wideSearch ? "You can search all of YouTube." : "Search covers these channels only.";
        const warning = feed.partial ? " Some channels didn’t load their latest videos." : "";
        if (!feed.videos.length && feed.partial) {
            return display([], "Couldn’t load recent videos. Wait 30 seconds, then select Latest.");
        }
        display(videos, (videos.length ? "Recent uploads. " : "No matching uploads. ") + scope + warning);
    }

    async function load(params = {}) {
        request?.abort();
        request = new AbortController();
        const response = await fetch("/games/youtube/browse?" + new URLSearchParams(params), {
            credentials: "omit", signal: request.signal,
        });
        if (!response.ok) throw Object.assign(new Error("Unavailable"), { status: response.status });
        return response.json();
    }

    function open() {
        panel.hidden = browser.hidden = false;
        if (feed) return;
        loadingFeed ??= loadFeed().finally(() => { loadingFeed = null; });
        return loadingFeed;
    }

    async function loadFeed() {
        status.textContent = "Loading recent uploads…";
        try {
            feed = await load();
            topics.replaceChildren();
            for (const topic of ["Latest", ...new Set(feed.videos.map(video => video.topic).sort())]) {
                const button = document.createElement("button");
                button.textContent = topic;
                button.onclick = () => {
                    input.value = "";
                    updateInput();
                    if (feed.videos.length) filter(topic);
                    else {
                        feed = null;
                        open();
                    }
                };
                topics.append(button);
            }
            filter("Latest");
        } catch (error) {
            if (error.name !== "AbortError") status.textContent = "Couldn’t load videos. Try again or paste a video link.";
        }
    }

    async function searchAll(page) {
        more.disabled = true;
        status.textContent = "Searching YouTube…";
        try {
            const data = await load(page ? { q: search, page } : { q: search });
            nextPage = data.nextPageToken;
            if (page) {
                results.push(...data.videos);
                append();
            } else {
                for (const button of topics.children) button.setAttribute("aria-pressed", "false");
                display(data.videos, "");
            }
            status.textContent = results.length ? "YouTube results for “" + search + "”" : "No matching videos.";
        } catch (error) {
            if (error.name === "AbortError") return;
            if (!page) filter("Latest", search);
            const reason = error.status === 429 ? "We’ve reached YouTube’s search limit." : "Couldn’t search YouTube.";
            status.textContent = reason + (page ? " Try again later." : " These results come from the channels listed here.");
        } finally {
            more.disabled = false;
        }
    }

    // Eleven-character search terms can also look like valid video IDs.
    function updateInput() {
        const value = input.value.trim();
        playId.hidden = !/^[\w-]{11}$/.test(value);
        submit.textContent = playId.hidden && youtubeVideoId(value) ? "Play video" : "Search";
    }
    input.addEventListener("input", updateInput);
    playId.onclick = () => {
        const id = youtubeVideoId(input.value);
        if (id) play(id, input);
    };
    form.addEventListener("submit", async event => {
        event.preventDefault();
        const value = input.value.trim();
        const id = youtubeVideoId(value);
        if (id && value !== id) {
            play(id, input);
            return;
        }
        if (/^(?:https?:\/\/|www\.|[\w.-]*youtube\.com\/|youtu\.be\/)/i.test(value)) {
            status.textContent = "Paste a YouTube video link or an 11-character video ID.";
            return;
        }
        if (value.length > 100) {
            status.textContent = "Use up to 100 characters for a search.";
            return;
        }
        if (!feed) await open();
        if (browser.hidden || !feed || value !== input.value.trim()) return;
        if (value && feed.wideSearch) {
            search = value;
            searchAll("");
        } else filter("Latest", value);
    });
    input.addEventListener("search", () => {
        if (!input.value && feed) filter("Latest");
    });
    more.onclick = () => shown < results.length ? append() : searchAll(nextPage);
    back.onclick = () => {
        player.hidden = controls.hidden = back.hidden = true;
        player.removeAttribute("src");
        open();
        panel.scrollTop = scrollTop;
        selected?.focus({ preventScroll: true });
        selected?.scrollIntoView({ block: "nearest" });
    };
    return {
        open,
        close() {
            request?.abort();
            browser.hidden = back.hidden = true;
        },
    };
}
