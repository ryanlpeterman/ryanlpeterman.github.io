// The page's data, published by the Studio into KV:
//   site:data          (the live Worker)
//   site:data:preview  (the preview Worker, PREVIEW = "1")
// { "generated": "<iso>", "latest": { "episode", "guest", "credential",
//   "title", "date", "youtubeId", "thumbnail"?, "codes": { "yt", "sp", "ap" } },
//   "next"?: { the same fields, "liveAt": "<iso>" } }
// `next` is the scheduled episode, published ahead of its release: the card
// shows it from `liveAt` (the moment its video turns public) and `latest`
// until then, so the card changes on the second with nobody publishing
// anything at that moment.
// Read at most once a minute per isolate. Missing or malformed data means a
// page without the card, never an error.
export const MEMORY_MS = 60_000;
const CODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const THUMBNAIL = /^https:\/\/i\.ytimg\.com\/vi\/[A-Za-z0-9_-]{11}\/[a-z0-9_]+\.(jpg|webp)$/;
let memory = null; // { key, at, latest, next }

export const isPreview = (env) => String((env && env.PREVIEW) || '') === '1';
export const siteDataKey = (env) => (isPreview(env) ? 'site:data:preview' : 'site:data');

const text = (value, max) => (typeof value === 'string' && value.trim() && value.length <= max ? value.trim() : null);

// The card's fields, or null when the card cannot be drawn: it needs a guest,
// a title, a YouTube id and at least one valid button code.
export function checkLatest(data) {
  const latest = data && typeof data === 'object' ? data.latest : null;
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
  if (!Object.keys(codes).length) return null;
  return {
    episode: text(latest.episode, 16),
    guest,
    credential: text(latest.credential, 160),
    title,
    date: text(latest.date, 32),
    youtubeId,
    thumbnail: typeof latest.thumbnail === 'string' && THUMBNAIL.test(latest.thumbnail) ? latest.thumbnail : null,
    codes
  };
}

// The scheduled episode's card and when it goes live, or null.
export function checkNext(data) {
  const next = data && typeof data === 'object' ? data.next : null;
  if (!next || typeof next !== 'object') return null;
  const liveAt = typeof next.liveAt === 'string' ? Date.parse(next.liveAt) : NaN;
  const card = checkLatest({ latest: next });
  return card && Number.isFinite(liveAt) ? { card, liveAt } : null;
}

export async function loadLatest(env, now = Date.now()) {
  const key = siteDataKey(env);
  if (!memory || memory.key !== key || now - memory.at >= MEMORY_MS) {
    let latest = null, next = null;
    try {
      const data = await env.LINKS.get(key, { type: 'json', cacheTtl: 60 });
      latest = checkLatest(data);
      next = checkNext(data);
    } catch (error) {
      console.error('site data unreadable:', error && error.message);
      // KV not answering (a SyntaxError is KV answering with a value that is
      // not JSON): the cards read last stay up.
      if (memory && memory.key === key && !(error && error.name === 'SyntaxError')) ({ latest, next } = memory);
    }
    memory = { key, at: now, latest, next };
  }
  return memory.next && now >= memory.next.liveAt ? memory.next.card : memory.latest;
}

export function forgetSiteData() {
  memory = null;
}
