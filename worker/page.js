// The page and its own outbound links.
//   /             the page, rendered per request with a fresh view id; one
//                 'view' row is logged after the response is sent
//   /out/<key>    302 to the page link named <key> (worker/site.js OUT),
//                 or to an episode the search found (ep-<episode>-<yt|sp|ap>,
//                 worker/finder.js), logged as a 'click' joined to its view;
//                 unknown key → /
//   /newsletter   302 to the newsletter (worker/site.js SUBSTACK): the address
//                 used in profiles, video descriptions and show notes. Logged
//                 as its own kind, 'link', so the page's clicks and the launch
//                 posts' short links are counted as before
//   /zuck         302 to a LinkedIn post (worker/site.js ZUCK_POST), logged the
//                 same way; a link previewer gets its card instead, like /go
//   /seen         what happened on a view (worker/seen.js)
// Nothing is stored on the visitor's device: the view id travels only in the
// page's own links.
import { botClassOf } from './bot.js';
import { loadSite } from './data.js';
import { episodeOut } from './finder.js';
import { cardResponse, isPreviewer, lookup } from './go.js';
import { logEvent } from './log.js';
import { DESIGN } from './design.js';
import { deviceOf, inApp, platformOf, refHost, tagsOf } from './platform.js';
import { pageRest, pageTop, renderNotFound } from './render.js';
import { OUT, PROFILE, SUBSTACK, ZUCK_POST } from './site.js';

const VIEW_ID = /^[0-9a-f-]{8,40}$/i;
const OUT_KEY = /^\/out\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/;
const HTML_HEADERS = {
  'content-type': 'text/html; charset=utf-8',
  // Each render carries its own view id, so no copy may be reused.
  'cache-control': 'private, no-cache, max-age=0'
};

const htmlResponse = (request, html, status = 200) =>
  new Response(request.method === 'HEAD' ? null : html, { status, headers: HTML_HEADERS });

const common = (request) => {
  const userAgent = request.headers.get('user-agent') || '';
  return {
    country: (request.cf && request.cf.country) || null,
    device: deviceOf(userAgent),
    bot: botClassOf(request),
    userAgent
  };
};

export async function handlePage(request, env, ctx) {
  const url = new URL(request.url);
  const referer = request.headers.get('referer') || '';
  const { userAgent, ...where } = common(request);
  const tags = tagsOf(url.searchParams);
  const view = {
    viewId: crypto.randomUUID(),
    platform: platformOf({ path: url.pathname, s: url.searchParams.get('s') || '', referer, userAgent, source: tags.source })
  };
  // The top of the page leaves before the site's data is read.
  const site = loadSite(env);
  const top = new TextEncoder().encode(pageTop({ view }));
  const body = new ReadableStream({
    start(controller) { controller.enqueue(top); },
    async pull(controller) {
      controller.enqueue(new TextEncoder().encode(pageRest({ view, ...await site })));
      controller.close();
    }
  }, { highWaterMark: 0 });
  const response = htmlResponse(request, body);
  ctx.waitUntil(site.then(({ latest }) => logEvent(env, {
    kind: 'view',
    path: url.pathname,
    episode: latest ? latest.episode : null,
    platform: view.platform,
    view_id: view.viewId,
    ref_host: refHost(referer),
    data: JSON.stringify({ design: DESIGN, inapp: inApp(userAgent) ? 1 : 0, ...tags }),
    ...where
  }, request)));
  return response;
}

export function outKeyFromPath(pathname) {
  const m = OUT_KEY.exec(String(pathname));
  return m && m[1].length <= 60 ? m[1] : null;
}

async function episodeTarget(env, key) {
  // reel-<episode>: the row for Instagram's visitors, a name of its own in the log.
  const reel = /^reel-(e\d{3})$/.exec(key);
  if (!reel && !key.startsWith('ep-')) return undefined;
  const { episodes } = await loadSite(env);
  return episodeOut(reel ? `ep-${reel[1]}-yt` : key, episodes, async (code) => {
    try { return ((await lookup(env, code)) || {}).url || null; } catch { return null; }
  });
}

export async function handleOut(request, env, ctx) {
  const url = new URL(request.url);
  const key = outKeyFromPath(url.pathname);
  const target = key ? OUT.get(key) || await episodeTarget(env, key) : undefined;
  const v = url.searchParams.get('v') || '';
  const { userAgent, ...where } = common(request);
  ctx.waitUntil(logEvent(env, {
    kind: 'click',
    path: url.pathname,
    code: key ? `site:${key}` : null,
    dest: target ? 'other' : 'missing',
    // The page passes its view's platform; the referrer is the page itself.
    platform: platformOf({ path: '/', s: url.searchParams.get('s') || '', referer: '', userAgent }),
    view_id: VIEW_ID.test(v) ? v : null,
    ref_host: refHost(request.headers.get('referer') || ''),
    ...where
  }, request));
  return new Response(null, { status: 302, headers: { location: target || '/', 'cache-control': 'no-store' } });
}

// The addresses with a name of their own. One with an `image` has a card.
const NAMED = new Map([['newsletter', { url: SUBSTACK }], ['zuck', ZUCK_POST]]);
const nameOf = (pathname) => ((/^\/([a-z]+)\/?$/i.exec(String(pathname)) || [])[1] || '').toLowerCase();

export const isNamed = (pathname) => NAMED.has(nameOf(pathname));

// 302 and no-store, like /go: a cached redirect would outlive a move.
export function handleNamed(request, env, ctx) {
  const url = new URL(request.url);
  const name = nameOf(url.pathname);
  const target = NAMED.get(name);
  const referer = request.headers.get('referer') || '';
  const { userAgent, ...where } = common(request);
  ctx.waitUntil(logEvent(env, {
    kind: 'link',
    path: `/${name}`,
    code: name,
    dest: 'other',
    platform: platformOf({ path: '/', s: url.searchParams.get('s') || '', referer, userAgent }),
    ref_host: refHost(referer),
    ...where
  }, request));
  if (target.image && isPreviewer(request)) return cardResponse({ self: `https://www.ryanlpeterman.dev/${name}`, site: PROFILE.name, ...target });
  return new Response(null, { status: 302, headers: { location: target.url, 'cache-control': 'no-store' } });
}

export function notFound(request) {
  return htmlResponse(request, renderNotFound(), 404);
}
