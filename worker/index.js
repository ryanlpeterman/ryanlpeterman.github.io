// ryanlpeterman.dev, in this order:
//   /go/<code>          a short link, on either host (worker/go.js)
//   /newsletter, /zuck  the newsletter and a LinkedIn post, on either host
//                       (worker/page.js)
//   the bare domain     301 to the same path on www, as GitHub Pages did
//   /                   the page, rendered here (worker/page.js, render.js)
//   /out/<key>          one of the page's own links (worker/page.js)
//   /thumb/<id>.jpg    an episode's thumbnail, small (worker/thumb.js)
//   /seen              what happened on a page view (worker/seen.js)
//   anything else       a static file from ./static, else the 404 page
import { isPreview } from './data.js';
import { handleGo } from './go.js';
import { handleSeen } from './seen.js';
import { handleThumb } from './thumb.js';
import { handleNamed, handleOut, handlePage, isNamed, notFound } from './page.js';

const WWW = 'www.ryanlpeterman.dev';
const APEX = 'ryanlpeterman.dev';

async function route(request, env, ctx) {
  const url = new URL(request.url);
  if (url.pathname === '/go' || url.pathname.startsWith('/go/')) return handleGo(request, env, ctx);
  if (isNamed(url.pathname)) return handleNamed(request, env, ctx);
  if (url.hostname === APEX) {
    url.hostname = WWW;
    url.protocol = 'https:';
    url.port = '';
    return new Response(null, { status: 301, headers: { location: url.toString() } });
  }
  if (url.pathname === '/') return handlePage(request, env, ctx);
  if (url.pathname.startsWith('/thumb/')) return handleThumb(url);
  if (url.pathname === '/seen') return handleSeen(request, env, ctx);
  if (url.pathname === '/index.html') {
    return new Response(null, { status: 301, headers: { location: `/${url.search}` } });
  }
  if (url.pathname === '/out' || url.pathname.startsWith('/out/')) return handleOut(request, env, ctx);
  const asset = await env.ASSETS.fetch(request);
  return asset.status === 404 ? notFound(request) : asset;
}

export default {
  async fetch(request, env, ctx) {
    const response = await route(request, env, ctx);
    if (!isPreview(env)) return response;
    // The preview's workers.dev address is public; keep it out of search.
    const marked = new Response(response.body, response);
    marked.headers.set('x-robots-tag', 'noindex');
    return marked;
  }
};
