// GET /thumb/<video>.jpg: YouTube's 320 by 180 picture of a video, kept an hour
// at Cloudflare's edge, so the page needs no connection to YouTube to be
// complete. YouTube not answering: the visitor is sent to the picture itself.
const PATH = /^\/thumb\/([A-Za-z0-9_-]{11})\.jpg$/;

export async function handleThumb(url, get = fetch) {
  const m = PATH.exec(url.pathname);
  if (!m) return new Response(null, { status: 404 });
  const source = `https://i.ytimg.com/vi/${m[1]}/mqdefault.jpg`;
  try {
    const answer = await get(source, { cf: { cacheEverything: true, cacheTtlByStatus: { '200-299': 3600, '300-599': 0 } } });
    if (answer.ok) return new Response(answer.body, { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=3600', ...(answer.headers.get('content-length') ? { 'content-length': answer.headers.get('content-length') } : {}) } });
  } catch (error) { console.error('thumbnail not read:', error && error.message); }
  return new Response(null, { status: 302, headers: { location: source, 'cache-control': 'no-store' } });
}
