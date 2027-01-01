// Only request public video metadata. No portal headers or credentials are forwarded.
const channels = {
    Gaming: ["UCIPPMRA040LQr5QPyJEbmXA", "UC7_YxT-KID8kRbqZo7MyscQ"],
    Music: ["UCqECaJ8Gagnn7YCbPEzWH6g", "UCiGm_E4ZwYSHV3bcW1pnSeQ"],
    Science: ["UCsXVk37bltHxD1rDPwtNM8Q", "UC6nSFpj9HTCZ5t-N3Rm3-HA"],
    Tech: ["UCBJycsmduvYEL83R_U4JriQ", "UC9-y-6csu5WGm29I7JiwpnA"],
    Learning: ["UCsooa4yRKGN_zEE8iknghZA", "UC8butISFwT-Wl7EV0hUK0BQ"],
};
const cache = new Map();
const pending = new Map();
const feedLifetime = 15 * 60_000;
const retryDelay = 30_000;
const requestTimeout = 8_000;

function decode(value) {
    const entities = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">" };
    return value.replace(/&(amp|quot|apos|lt|gt|#\d+|#x[\da-f]+);/gi, (match, key) => {
        if (entities[key]) return entities[key];
        const code = Number(key.slice(1).replace(/^x/i, "0x"));
        return code <= 0x10ffff ? String.fromCodePoint(code) : match;
    });
}

function parseFeed(xml, topic) {
    const videos = [];
    for (const [, entry] of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
        const id = entry.match(/<yt:videoId>([\w-]{11})<\/yt:videoId>/)?.[1];
        const title = entry.match(/<title>([^<]+)<\/title>/)?.[1];
        const channel = entry.match(/<name>([^<]+)<\/name>/)?.[1];
        const published = entry.match(/<published>([^<]+)<\/published>/)?.[1];
        if (id && title && channel && Number.isFinite(Date.parse(published))) {
            videos.push({ id, title: decode(title), channel: decode(channel), published, topic });
        }
    }
    return videos;
}

async function load(url, headers) {
    const response = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(requestTimeout) });
    if (!response.ok) {
        const error = new Error("Video metadata unavailable");
        if (response.status === 403 || response.status === 429) {
            const data = await response.json().catch(() => null);
            const reason = data?.error?.errors?.[0]?.reason;
            error.quota = response.status === 429 || ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded"].includes(reason);
        }
        throw error;
    }
    return response;
}

function channelFeed(id, topic) {
    const cached = cache.get(id);
    if (cached?.expires > Date.now()) return cached;
    if (!pending.has(id)) {
        const task = refreshFeed(id, topic, cached).finally(() => pending.delete(id));
        pending.set(id, task);
    }
    return pending.get(id);
}

async function refreshFeed(id, topic, cached) {
    let entry;
    try {
        const response = await load("https://www.youtube.com/feeds/videos.xml?channel_id=" + id);
        const videos = parseFeed(await response.text(), topic);
        if (!videos.length) throw new Error("Empty channel");
        entry = { videos, expires: Date.now() + feedLifetime, failed: false };
    } catch {
        entry = { videos: cached?.videos || [], expires: Date.now() + retryDelay, failed: true };
    }
    cache.set(id, entry);
    return entry;
}

const videoId = /^[\w-]{11}$/;

async function channelVideos(wideSearch) {
    const feeds = await Promise.all(Object.entries(channels).flatMap(([topic, ids]) =>
        ids.map(id => channelFeed(id, topic))));
    const videos = feeds.flatMap(feed => feed.videos).sort((a, b) => Date.parse(b.published) - Date.parse(a.published));
    return { videos, wideSearch, partial: feeds.some(feed => feed.failed) };
}

function playbackStatus({ items }) {
    const status = items[0]?.status;
    return {
        playable: status?.embeddable === true && status.privacyStatus !== "private",
        madeForKids: status?.madeForKids === true,
    };
}

function searchResults({ items, nextPageToken }) {
    const videos = items.filter(item => videoId.test(item.id?.videoId)).map(({ id, snippet }) => ({
        id: id.videoId, title: decode(snippet.title), channel: snippet.channelTitle, published: snippet.publishedAt,
    }));
    return { videos, nextPageToken };
}

async function requestVideos(endpoint, params, key, parse) {
    if (!key) return { error: 503 };
    const url = new URL("https://www.googleapis.com/youtube/v3/" + endpoint);
    url.search = new URLSearchParams(params);
    try {
        const response = await load(url, { "X-Goog-Api-Key": key });
        return parse(await response.json());
    } catch (error) {
        return { error: error.quota ? 429 : 502 };
    }
}

async function browse(params, key) {
    const query = params.get("q")?.trim();
    const page = params.get("page") || "";
    const id = params.get("id");
    if (id !== null) {
        if (!videoId.test(id) || query || page) return { error: 400 };
        return requestVideos("videos", {
            part: "status", id, fields: "items(status(embeddable,madeForKids,privacyStatus))",
        }, key, playbackStatus);
    }

    if (!query && !page) return channelVideos(Boolean(key));
    if (!query || query.length > 100 || !/^[\w=-]{0,300}$/.test(page)) return { error: 400 };
    const search = {
        part: "snippet", type: "video", videoEmbeddable: "true", videoSyndicated: "true",
        safeSearch: "strict", q: query, maxResults: "18",
        fields: "nextPageToken,items(id/videoId,snippet(title,channelTitle,publishedAt))",
    };
    if (page) search.pageToken = page;
    return requestVideos("search", search, key, searchResults);
}

module.exports = { browse, parseFeed };
