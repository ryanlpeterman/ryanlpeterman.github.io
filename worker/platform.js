// Where a visitor came from, in order: the page's path (/ig), the `s` query
// parameter, the Referer's host, an in-app browser's user agent, the
// utm_source an app put on the link, else 'direct'. And what they are holding.
export const PLATFORMS = ['ig', 'tt', 'yt', 'li', 'x', 'th', 'fb', 'bs'];

const REFERRERS = [
  [/(^|\.)instagram\.com$/, 'ig'],
  [/(^|\.)tiktok\.com$/, 'tt'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'yt'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'li'],
  [/(^|\.)(twitter\.com|x\.com)$|^t\.co$/, 'x'],
  [/(^|\.)threads\.(com|net)$/, 'th'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me)$/, 'fb'],
  [/(^|\.)bsky\.(app|social)$/, 'bs']
];
// Threads' app ("Barcelona") also says Instagram, so it is tested first.
const AGENTS = [
  [/Barcelona/i, 'th'],
  [/Instagram/i, 'ig'],
  [/musical_ly|BytedanceWebview|TikTok/i, 'tt'],
  [/LinkedInApp/i, 'li'],
  [/FBAN|FBAV|FB_IAB/i, 'fb'],
  [/Twitter for|TwitterAndroid/i, 'x']
];

export function refHost(referer) {
  if (!referer) return '';
  try { return new URL(referer).hostname.toLowerCase(); } catch { return ''; }
}

// What an app calls itself in the utm_source it adds to a link.
const SOURCES = { ig: 'ig', instagram: 'ig', tiktok: 'tt', youtube: 'yt', linkedin: 'li', twitter: 'x', x: 'x', threads: 'th', facebook: 'fb', fb: 'fb', bluesky: 'bs' };

export function platformOf({ path = '/', s = '', referer = '', userAgent = '', source = '' } = {}) {
  const segment = String(path).split('/')[1] || '';
  if (PLATFORMS.includes(segment)) return segment;
  if (PLATFORMS.includes(String(s))) return String(s);
  const host = refHost(referer);
  if (host) for (const [pattern, platform] of REFERRERS) if (pattern.test(host)) return platform;
  for (const [pattern, platform] of AGENTS) if (pattern.test(String(userAgent))) return platform;
  return Object.hasOwn(SOURCES, source) ? SOURCES[source] : 'direct';
}

// An app's own browser (Instagram's, TikTok's, …), or the phone's or computer's.
export const inApp = (userAgent = '') => AGENTS.some(([pattern]) => pattern.test(String(userAgent)));

// The tags an address came with. Instagram adds utm_content=link_in_bio to the
// link in a profile, so it can be told from a story or a message. Short plain
// words only: a tag is typed by whoever made the link.
export function tagsOf(searchParams) {
  const out = {};
  for (const name of ['source', 'medium', 'content']) {
    const value = String(searchParams.get(`utm_${name}`) || '').toLowerCase();
    if (/^[a-z0-9_-]{1,40}$/.test(value)) out[name] = value;
  }
  return out;
}

export function deviceOf(userAgent = '') {
  const ua = String(userAgent);
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Macintosh|Windows NT|X11|Linux x86_64|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}
