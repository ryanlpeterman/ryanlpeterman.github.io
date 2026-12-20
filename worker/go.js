// Short links: /go/<code> answers 302 to the code's destination and logs the
// click afterwards. <code> is <slug>-<dest>-<platform>[-<post>]; the table is
// KV key go:<code> → { url, episode, dest, platform, post, created }.
//
// 302 and no-store, never 301: a cached redirect would not be counted and
// could not be corrected. An unknown code goes to the home page, never to an
// error. Codes are permanent.
import { botClassOf } from './bot.js';
import { deviceOf, platformOf, refHost } from './platform.js';
import { logEvent } from './log.js';

export const HOME = 'https://www.ryanlpeterman.dev/';
const CODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DESTS = ['yt', 'sp', 'ap', 'tr'];
const SOURCES = ['li', 'th', 'bs', 'x', 'ig', 'tt', 'fb', 'yd', 'ss', 'site'];
const VIEW_ID = /^[0-9a-f-]{8,40}$/i;
const MEMORY_MS = 60_000;
const memory = new Map();

// /go/hashimoto-yt-li → 'hashimoto-yt-li'; anything malformed → null.
export function codeFromPath(pathname) {
  const m = /^\/go\/([^/]+)\/?$/.exec(String(pathname));
  if (!m) return null;
  let code;
  try { code = decodeURIComponent(m[1]).toLowerCase(); } catch { return null; }
  return code.length <= 80 && CODE.test(code) ? code : null;
}

// What a code says about itself, read from the right: the slug may hold
// hyphens (peyton-jones-yt-li). Used when the table has no record to consult.
export function parseCode(code) {
  const parts = String(code).split('-');
  for (const tail of [2, 3]) {
    const dest = parts[parts.length - tail], platform = parts[parts.length - tail + 1];
    if (parts.length > tail && DESTS.includes(dest) && SOURCES.includes(platform)) {
      return { slug: parts.slice(0, parts.length - tail).join('-'), dest, platform, post: tail === 3 ? parts[parts.length - 1] : 'launch' };
    }
  }
  return null;
}

async function lookup(env, code) {
  const hit = memory.get(code);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.record;
  const record = await env.LINKS.get(`go:${code}`, { type: 'json', cacheTtl: 60 });
  const ok = record && typeof record.url === 'string' && /^https:\/\//.test(record.url) ? record : null;
  if (ok) memory.set(code, { at: Date.now(), record: ok });
  return ok;
}

const redirect = (location) => new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store' } });

export async function handleGo(request, env, ctx) {
  const url = new URL(request.url);
  const code = codeFromPath(url.pathname);
  let record = null;
  try { if (code) record = await lookup(env, code); } catch (error) { console.error('link lookup failed:', error && error.message); }
  const userAgent = request.headers.get('user-agent') || '';
  const referer = request.headers.get('referer') || '';
  const v = url.searchParams.get('v') || '';
  const viewId = VIEW_ID.test(v) ? v : null;
  // A click on the page: a `site` code, or any code followed from the page
  // (only the page adds a view id).
  const fromSite = Boolean((record && record.platform === 'site') || viewId);
  ctx.waitUntil(logEvent(env, {
    kind: fromSite ? 'click' : 'go',
    path: url.pathname,
    code: code || null,
    episode: record ? record.episode : null,
    dest: record ? record.dest : 'missing',
    // A link in a post names its platform; a button on the site says where
    // its visitor came from (the page passes its view's platform as `s`).
    platform: record && !fromSite ? record.platform : platformOf({ path: '/', s: url.searchParams.get('s') || '', referer: fromSite ? '' : referer, userAgent }),
    post: record ? record.post : null,
    view_id: viewId,
    country: (request.cf && request.cf.country) || null,
    device: deviceOf(userAgent),
    ref_host: refHost(referer),
    bot: botClassOf(request)
  }));
  return redirect(record ? record.url : HOME);
}
