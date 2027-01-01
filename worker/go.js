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
//
// /go/<name>-<platform> (worker/site.js PROFILE_LINKS) is a profile's link to
// the show or the keyboard, of no episode: fixed here, not in KV, and logged as
// kind 'link' like /newsletter, apart from the launch posts' clicks.
import { botClassOf } from './bot.js';
import { deviceOf, platformOf, PLATFORMS, refHost } from './platform.js';
import { logEvent } from './log.js';
import { PROFILE_LINKS } from './site.js';

export const HOME = 'https://www.ryanlpeterman.dev/';
const CODE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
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

// 'spotify-yt' → { name: 'spotify', platform: 'yt', url, dest }; 'spotify' alone
// has no platform; anything else → null.
export function profileLink(code) {
  const [name, platform = null, ...rest] = String(code || '').split('-');
  const target = PROFILE_LINKS.get(name);
  return target && !rest.length && (platform === null || PLATFORMS.includes(platform)) ? { name, platform, ...target } : null;
}

// A code's record, or null (worker/page.js uses it for the search's links).
export async function lookup(env, code) {
  const hit = memory.get(code);
  if (hit && Date.now() - hit.at < MEMORY_MS) return hit.record;
  let record = null;
  try { record = await env.LINKS.get(`go:${code}`, { type: 'json', cacheTtl: 60 }); } catch (error) {
    // A SyntaxError is KV answering with a value that is not JSON: no record.
    // Anything else is KV not answering: a record read earlier still sends the
    // click where it should go, which the home page would not.
    const last = error && error.name === 'SyntaxError' ? null : memory.get(code);
    console.error(`link lookup failed${last ? ', using the last record' : ''}:`, error && error.message);
    if (last) return last.record;
  }
  const ok = record && typeof record.url === 'string' && /^https:\/\//.test(record.url) ? record : null;
  if (ok) memory.set(code, { at: Date.now(), record: ok });
  else memory.delete(code);
  return ok;
}

// Pinterest's crawler names pinterest.com/bot.html in every form
// (help.pinterest.com/en/business/article/pinterestbot); its app's browser says
// "Pinterest/iOS" (help.pinterest.com/en/node/4225) and is a person.
const PREVIEWER = /facebookexternalhit|facebot|linkedinbot|twitterbot|cardyb|slackbot|discordbot|whatsapp|telegrambot|skypeuripreview|pinterestbot|pinterest\.com\/bot|redditbot|mastodon|embedly|iframely/i;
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

// The card a previewer reads: `self` is the address shared, `url` where it
// leads. A person who somehow lands here is sent on by the script; previewers
// do not run it.
export function cardResponse({ self, url, site, title, about, image, width, height, alt }) {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="description" content="${esc(about)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(site)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(about)}">
<meta property="og:image" content="${esc(image)}">
<meta property="og:image:width" content="${width}">
<meta property="og:image:height" content="${height}">
<meta property="og:image:alt" content="${esc(alt)}">
<meta property="og:url" content="${esc(self)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(about)}">
<meta name="twitter:image" content="${esc(image)}">
<meta name="robots" content="noindex">
<script>location.replace(${JSON.stringify(url).replace(/</g, '\\u003c')})</script>
</head><body><p><a href="${esc(url)}">${esc(title)}</a></p></body></html>`;
  return new Response(html, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

const redirect = (location) => new Response(null, { status: 302, headers: { location, 'cache-control': 'no-store' } });

export async function handleGo(request, env, ctx) {
  const url = new URL(request.url);
  const code = codeFromPath(url.pathname);
  const profile = profileLink(code);
  if (profile) {
    const userAgent = request.headers.get('user-agent') || '', referer = request.headers.get('referer') || '';
    ctx.waitUntil(logEvent(env, {
      kind: 'link', path: url.pathname, code: profile.name, dest: profile.dest,
      platform: profile.platform || platformOf({ path: '/', referer, userAgent }),
      country: (request.cf && request.cf.country) || null, device: deviceOf(userAgent), ref_host: refHost(referer), bot: botClassOf(request)
    }, request));
    return redirect(profile.url);
  }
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
  }, request));
  if (record && isPreviewer(request)) {
    let og = null;
    try { og = await lookupOg(env, record.episode); } catch (error) { console.error('og lookup failed:', error && error.message); }
    if (og) {
      return cardResponse({
        self: `https://ryanlpeterman.dev/go/${code}`, url: record.url, site: 'The Peterman Pod',
        title: og.title, about: ACTION[record.dest] || 'The Peterman Pod', image: og.image, width: 1280, height: 720, alt: og.title
      });
    }
  }
  return redirect(record ? record.url : HOME);
}
