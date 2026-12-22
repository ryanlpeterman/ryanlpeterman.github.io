// Short links: /go/<code> answers 302 to the code's destination and logs the
// click afterwards. <code> is <slug>-<dest>-<platform>[-<post>]; the table is
// KV key go:<code> → { url, episode, dest, platform, post, created }.
//
// 302 and no-store, never 301: a cached redirect would not be counted and
// could not be corrected. An unknown code goes to the home page, never to an
// error. Codes are permanent.
//
// A link previewer (the crawler a platform sends to build a link's card) gets
// a small page with the episode's title and thumbnail instead of the 302,
// from KV key og:<E###> → { title, image }. Left to follow the redirect, each
// platform builds whatever card it can from the destination, and some build
// none (Bluesky shows a bare "YouTube" for a redirect to a video). No og
// record, or our own check: the 302 as ever.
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
  let record;
  try { record = await env.LINKS.get(`go:${code}`, { type: 'json', cacheTtl: 60 }); } catch (error) {
    // KV did not answer: a record read earlier still sends the click where it
    // should go, which the home page would not.
    if (!hit) throw error;
    console.error('link lookup failed, using the last record:', error && error.message);
    return hit.record;
  }
  const ok = record && typeof record.url === 'string' && /^https:\/\//.test(record.url) ? record : null;
  if (ok) memory.set(code, { at: Date.now(), record: ok });
  return ok;
}

const PREVIEWER = /facebookexternalhit|facebot|linkedinbot|twitterbot|cardyb|slackbot|discordbot|whatsapp|telegrambot|skypeuripreview|pinterest|redditbot|mastodon|embedly|iframely/i;
const ACTION = { yt: 'Watch the full episode on YouTube', sp: 'Listen to the full episode on Spotify', ap: 'Listen to the full episode on Apple Podcasts', tr: 'Read the full transcript' };
const ogMemory = new Map();

export function isPreviewer(request) {
  return request.method === 'GET' && request.headers.get('x-link-check') !== '1' && PREVIEWER.test(request.headers.get('user-agent') || '');
}

async function lookupOg(env, episode) {
  if (!episode) return null;
  const hit = ogMemory.get(episode);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.og;
  const og = await env.LINKS.get(`og:${episode}`, { type: 'json', cacheTtl: 60 });
  const ok = og && typeof og.title === 'string' && og.title.trim() && typeof og.image === 'string' && /^https:\/\//.test(og.image) ? og : null;
  ogMemory.set(episode, { at: Date.now(), og: ok });
  return ok;
}

const esc = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// The card a previewer reads. A person who somehow lands here is sent on by
// the script; previewers do not run it.
export function previewPage({ code, record, og }) {
  const title = esc(og.title), image = esc(og.image), dest = esc(record.url);
  const about = esc(ACTION[record.dest] || 'The Peterman Pod');
  const self = esc(`https://ryanlpeterman.dev/go/${code}`);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<meta name="description" content="${about}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="The Peterman Pod">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${about}">
<meta property="og:image" content="${image}">
<meta property="og:image:width" content="1280">
<meta property="og:image:height" content="720">
<meta property="og:image:alt" content="${title}">
<meta property="og:url" content="${self}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${about}">
<meta name="twitter:image" content="${image}">
<meta name="robots" content="noindex">
<script>location.replace(${JSON.stringify(record.url).replace(/</g, '\\u003c')})</script>
</head><body><p><a href="${dest}">${title}</a></p></body></html>`;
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
  if (record && isPreviewer(request)) {
    let og = null;
    try { og = await lookupOg(env, record.episode); } catch (error) { console.error('og lookup failed:', error && error.message); }
    if (og) return new Response(previewPage({ code, record, og }), { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
  }
  return redirect(record ? record.url : HOME);
}
