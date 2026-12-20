// Where a visitor came from, in order: the page's path (/ig), the `s` query
// parameter, the Referer's host, an in-app browser's user agent, else
// 'direct'. And what they are holding.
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

export function platformOf({ path = '/', s = '', referer = '', userAgent = '' } = {}) {
  const segment = String(path).split('/')[1] || '';
  if (PLATFORMS.includes(segment)) return segment;
  if (PLATFORMS.includes(String(s))) return String(s);
  const host = refHost(referer);
  if (host) for (const [pattern, platform] of REFERRERS) if (pattern.test(host)) return platform;
  for (const [pattern, platform] of AGENTS) if (pattern.test(String(userAgent))) return platform;
  return 'direct';
}

export function deviceOf(userAgent = '') {
  const ua = String(userAgent);
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  if (/Android/i.test(ua)) return 'android';
  if (/Macintosh|Windows NT|X11|Linux x86_64|CrOS/i.test(ua)) return 'desktop';
  return 'other';
}
