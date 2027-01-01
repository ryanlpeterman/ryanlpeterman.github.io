// The page's data, published by the Studio into KV:
//   site:data          (the live Worker)
//   site:data:preview  (the preview Worker, PREVIEW = "1")
// { "generated": "<iso>", "latest": { "episode", "guest", "credential",
//   "title", "date", "youtubeId", "thumbnail"?, "codes": { "yt", "sp", "ap" } },
//   "next"?: { the same fields, "liveAt": "<iso>" },
//   "episodes"?: [ the same fields ] }
// `next` is the scheduled episode, published ahead of its release: the card
// shows it from `liveAt` (the moment its video turns public) and `latest`
// until then, so the card changes on the second with nobody publishing
// anything at that moment. `episodes` are the older ones released since the
// search's built-in list was written (worker/catalog.js); each card may carry
// `topics`, what the episode is about, for the search alone.
// Beside it `site:trending`, written daily by the Studio (podcast-production
// links/lib/trending.mts), the preview's too: { "generated", "general":
// ["e081", …], "ig": […], "fb": […], … }, the episodes gaining the most views
// on each platform, most first. worker/render.js shows a visitor the ones of
// the platform they came from.
// Read at most once a minute per isolate. Missing or malformed data means a
// page without the card, never an error.
export const MEMORY_MS = 60_000;
import { PLATFORMS } from './platform.js';

export const TRENDING_KEY = 'site:trending';
const CODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const THUMBNAIL = /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/[a-z0-9_]+\.(jpg|webp)$/;
const EPISODE = /^E\d{3}$/;
let memory = null; // { key, at, latest, next, episodes, shown }

export const isPreview = (env) => String((env && env.PREVIEW) || '') === '1';
export const siteDataKey = (env) => (isPreview(env) ? 'site:data:preview' : 'site:data');

const text = (value, max) => (typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null);

// The card's fields, or null when the card cannot be drawn: it needs a guest,
// a title, a YouTube id and at least one valid button code.
export function checkLatest(data) {
  const card = checkCard(data && typeof data === 'object' ? data.latest : null);
  return card && Object.keys(card.codes).length ? card : null;
}

function checkCard(latest) {
  if (!latest || typeof latest !== 'object') return null;
  const guest = text(latest.guest, 120);
  const rawTitle = text(latest.title, 300);
  const youtubeId = typeof latest.youtubeId === 'string' && YOUTUBE_ID.test(latest.youtubeId) ? latest.youtubeId : null;
  if (!guest || !rawTitle || !youtubeId) return null;
  // YouTube titles end "| <Guest>"; the card shows the guest on its own line.
  const suffix = ` | ${guest}`;
  const title = rawTitle.endsWith(suffix) && rawTitle.length > suffix.length ? rawTitle.slice(0, -suffix.length).trim() : rawTitle;
  const codes = {};
  const given = latest.codes && typeof latest.codes === 'object' ? latest.codes : {};
  for (const dest of ['yt', 'sp', 'ap']) {
    if (typeof given[dest] === 'string' && given[dest].length <= 80 && CODE.test(given[dest])) codes[dest] = given[dest];
  }
  return {
    episode: text(latest.episode, 16),
    guest,
    credential: text(latest.credential, 160),
    title,
    date: text(latest.date, 32),
    youtubeId,
    thumbnail: typeof latest.thumbnail === 'string' && THUMBNAIL.test(latest.thumbnail) ? latest.thumbnail : null,
    codes,
    topics: text(latest.topics, 2000)
  };
}

// The older episodes the search adds to its own list: a guest, a title and a
// video are enough, since YouTube's address comes from the video.
export function checkEpisodes(data) {
  const list = data && typeof data === 'object' && Array.isArray(data.episodes) ? data.episodes : [];
  return list.map(checkCard).filter((card) => card && EPISODE.test(card.episode));
}

// The lists by platform, or null: none, not readable, or not confirmed by
// anybody for two weeks (a day's delay costs nothing, so neither does a week's).
const TRENDING_MS = 14 * 86400000, TRENDING_WAIT_MS = 500;
export function checkTrending(data, now) {
  if (!data || typeof data !== 'object' || !(now - Date.parse(data.generated) < TRENDING_MS)) return null;
  const keys = (list) => (Array.isArray(list) ? [...new Set(list.filter((key) => typeof key === 'string' && /^e\d{3}$/.test(key)))] : []);
  const lists = Object.fromEntries(['general', ...PLATFORMS].map((name) => [name, keys(data[name])]).filter(([, list]) => list.length));
  return lists.general ? lists : null;
}

// The scheduled episode's card and when it goes live, or null.
export function checkNext(data) {
  const next = data && typeof data === 'object' ? data.next : null;
  if (!next || typeof next !== 'object') return null;
  const liveAt = typeof next.liveAt === 'string' ? Date.parse(next.liveAt) : NaN;
  const card = checkLatest({ latest: next });
  return card && Number.isFinite(liveAt) ? { card, liveAt } : null;
}

// { latest, episodes }: the card, and every published episode the search adds
// to its own list, newest first, the card's included. The same `episodes`
// array comes back until the data or the card changes.
export async function loadSite(env, now = Date.now()) {
  const key = siteDataKey(env);
  if (!memory || memory.key !== key || now - memory.at >= MEMORY_MS) {
    let latest = null, next = null, episodes = [];
    // Both at once. The lists are an extra: half a second late, or not there,
    // and the page goes out with the ones read last, or none.
    const card = env.LINKS.get(key, { type: 'json', cacheTtl: 60 }).then((data) => ({ data }), (error) => ({ error }));
    const trending = await Promise.race([
      env.LINKS.get(TRENDING_KEY, { type: 'json', cacheTtl: 60 }).then((data) => checkTrending(data, now)),
      new Promise((_, reject) => { setTimeout(reject, TRENDING_WAIT_MS); })
    ]).catch(() => (memory && memory.key === key ? memory.trending : null));
    try {
      const { data, error } = await card;
      if (error) throw error;
      latest = checkLatest(data);
      next = checkNext(data);
      episodes = checkEpisodes(data);
    } catch (error) {
      console.error('site data unreadable:', error && error.message);
      // KV not answering (a SyntaxError is KV answering with a value that is
      // not JSON): the cards read last stay up.
      if (memory && memory.key === key && !(error && error.name === 'SyntaxError')) ({ latest, next, episodes } = memory);
    }
    memory = { key, at: now, latest, next, episodes, trending, shown: null };
  }
  const live = Boolean(memory.next && now >= memory.next.liveAt);
  if (!memory.shown || memory.shown.live !== live) {
    const byEpisode = new Map();
    for (const card of [live ? memory.next.card : null, memory.latest, ...memory.episodes]) {
      if (card && EPISODE.test(card.episode) && !byEpisode.has(card.episode)) byEpisode.set(card.episode, card);
    }
    const episodes = [...byEpisode.values()].sort((a, b) => String(b.date).localeCompare(String(a.date)) || b.episode.localeCompare(a.episode));
    memory.shown = { live, latest: live ? memory.next.card : memory.latest, episodes, trending: memory.trending };
  }
  return memory.shown;
}

export const loadLatest = async (env, now) => (await loadSite(env, now)).latest;

export function forgetSiteData() {
  memory = null;
}
