// The page against the version Ryan approved, the card, /out, and what is
// logged. fixtures/page-main.html is that version (2026-12-25): after a change
// he approved, `UPDATE_PAGE=1 npm test` writes it again, and the diff shows what
// changed. The old-* fixtures are the last Next.js build (baec7fa): its links,
// icons, head and 404 page still hold.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import worker from '../index.js';
import { checkLatest, checkNext, forgetSiteData, loadLatest } from '../data.js';
import { renderPage, renderNotFound } from '../render.js';
import { handleThumb } from '../thumb.js';
import { OUT } from '../site.js';

const fixture = (name) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');
const OLD_HEAD = fixture('old-head.html');
const OLD_404_BODY = fixture('old-404-body.html');
const OLD = JSON.parse(fixture('old-page.json'));

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const INSTAGRAM = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 361.0.0.35.82 (iPhone16,2; iOS 18_1; en_US; en; scale=3.00; 1290x2796; 674117118)';

const LATEST = {
  episode: 'E079',
  guest: 'Mitchell Hashimoto',
  credential: 'Co-Creator of HashiCorp',
  title: 'How To Be A Great Engineer In The AI Era | Mitchell Hashimoto',
  date: '2026-12-14',
  youtubeId: 'qHrXR1KYVjg',
  codes: { yt: 'hashimoto-yt-site', sp: 'hashimoto-sp-site', ap: 'hashimoto-ap-site' }
};
const SITE_DATA = { generated: '2026-12-20T00:00:00.000Z', latest: LATEST };

const mainOf = (html) => html.slice(html.indexOf('<main'), html.indexOf('</main>') + 7);
const headOf = (html) => html.slice(html.indexOf('<head>') + 6, html.indexOf('</head>'));

// The page with every /out link turned back into its address, without the card
// and the search, an element a line so that a diff can be read.
function plainPage(html) {
  return mainOf(html)
    .replace(/<picture><source type="image\/avif" srcSet="\/f\/photo-[0-9a-f]{8}\.avif"\/><source type="image\/webp" srcSet="\/f\/avatar-[0-9a-f]{8}\.webp"\/>(<img[^>]*>)<\/picture>/, '$1')
    .replace(/<section class="episode-card[\s\S]*?<\/section>/, '')
    .replace(/<section id="finder"[\s\S]*?<\/section>/, '')
    .replace(/href="\/out\/([a-z0-9-]+)\?v=[^"&]+&amp;s=[a-z]+"/g, (_, key) => {
      assert.ok(OUT.has(key), `unknown key ${key}`);
      return `href="${OUT.get(key)}"`;
    })
    .replace(/(<\/(?:h1|h2|p|a|li|div|ul)>)(?=<)/g, '$1\n') + '\n';
}

function fakeEnv({ kv = {}, preview = false, db = true } = {}) {
  const rows = [];
  const reads = [];
  const env = {
    LINKS: {
      async get(key, options = {}) {
        reads.push(key);
        if (!(key in kv)) return null;
        const value = kv[key];
        if (options.type === 'json') return typeof value === 'string' ? JSON.parse(value) : value;
        return typeof value === 'string' ? value : JSON.stringify(value);
      }
    },
    ASSETS: {
      async fetch(request) {
        const path = new URL(request.url).pathname;
        if (path === '/robots.txt') return new Response('User-agent: *', { status: 200, headers: { 'content-type': 'text/plain' } });
        return new Response('not found', { status: 404 });
      }
    }
  };
  if (db) {
    env.DB = {
      prepare(sql) {
        return { bind: (...values) => ({ run: async () => { rows.push({ sql, values }); return { success: true }; } }) };
      }
    };
  }
  if (preview) env.PREVIEW = '1';
  return { env, rows, reads };
}

async function call(env, url, init = {}) {
  const waits = [];
  const ctx = { waitUntil: (p) => waits.push(p) };
  const response = await worker.fetch(new Request(url, init), env, ctx);
  await Promise.all(waits);
  return response;
}

const COLUMNS = ['ts', 'kind', 'path', 'code', 'episode', 'dest', 'platform', 'post', 'view_id', 'country', 'device', 'ref_host', 'bot', 'data'];
const rowObject = (row) => Object.fromEntries(COLUMNS.map((c, i) => [c, row.values[i]]));

test('without the card, the page is the approved page, element for element', () => {
  const html = renderPage({ view: { viewId: '00000000-0000-4000-8000-000000000000', platform: 'direct' }, latest: null });
  if (process.env.UPDATE_PAGE) writeFileSync(new URL('./fixtures/page-main.html', import.meta.url), plainPage(html));
  assert.equal(plainPage(html), fixture('page-main.html'));
  assert.ok(!html.includes('class="episode-card"'));
  assert.ok(!/<script/i.test(html.replace(/<section id="finder"[\s\S]*?<\/section>/, '').replace(/<script type="application\/json" id="finder-data">[\s\S]*?<\/script><script>[\s\S]*?<\/script>/, '').replace(/<script data-view="[0-9a-f-]+">[\s\S]*?<\/script>/, '')), 'no client-side JavaScript but the search and the visit');
});

test('with the card, everything else is still the approved page', () => {
  const html = renderPage({ view: { viewId: '00000000-0000-4000-8000-000000000000', platform: 'ig' }, latest: checkLatest(SITE_DATA) });
  assert.ok(html.includes('class="episode-card"'));
  assert.equal(plainPage(html), fixture('page-main.html'));
});

test('every link and icon of the old page is still on this one', () => {
  const html = renderPage({ view: { viewId: 'abc12345', platform: 'direct' }, latest: checkLatest(SITE_DATA) });
  const urls = new Set(OUT.values());
  for (const link of OLD.links) {
    assert.ok(urls.has(link.href), `missing ${link.href}`);
    if (link.ariaLabel) assert.ok(html.includes(`aria-label="${link.ariaLabel}"`), link.ariaLabel);
    if (link.title) assert.ok(html.includes(`title="${link.title}"`), link.title);
  }
  for (const d of OLD.svgPaths) assert.ok(html.includes(`d="${d}"`), 'an icon changed');
  // Every outbound link opens a new tab through the Worker.
  const anchors = [...html.matchAll(/<a href="([^"]+)"([^>]*)>/g)];
  for (const [, href, rest] of anchors) {
    assert.match(href, /^\/(out|go)\/[a-z0-9-]+\?v=[^"&]+&amp;s=[a-z]+$/, href);
    assert.ok(rest.startsWith(' target="_blank" rel="noopener"'), href);
  }
});

test('the head: everything the old one said, and nothing that has to arrive before the page is drawn', () => {
  const head = headOf(renderPage({ view: { viewId: 'abc12345', platform: 'direct' }, latest: null }));
  const old = OLD_HEAD
    .replace('<meta name="viewport" content="width=device-width, initial-scale=1"/>', '') // Next.js wrote it twice
    .replace(/<link rel="(?:stylesheet|preload|preconnect)"[^>]*\/>/g, '')
    .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*\/>/, '');
  // The share tags are the one addition (the old page had none).
  const shareTags = head.slice(head.indexOf('<meta property="og:type"'));
  assert.match(shareTags, /og:title" content="Ryan Peterman"/);
  assert.match(shareTags, /og:image" content="https:\/\/www\.ryanlpeterman\.dev\/share\.png"/);
  assert.match(shareTags, /twitter:card" content="summary_large_image"/);
  assert.equal(head.replace(shareTags, '').replace(/<style>[\s\S]*?<\/style>/, '').replace(/<link rel="preload"[^>]*\/>/g, ''), old);
  assert.ok(!/rel="stylesheet"|@import/.test(head));
});

test('what the page loads is its own, and every file it names is there', () => {
  const html = renderPage({ view: { viewId: 'abc12345', platform: 'ig' }, latest: checkLatest(SITE_DATA) });
  const files = new Set([...html.matchAll(/\/f\/[a-z]+-[0-9a-f]{8}\.[a-z0-9]+/g)].map((m) => m[0]));
  assert.equal(files.size, 5);
  for (const f of files) assert.ok(readFileSync(new URL(`../../static${f}`, import.meta.url)).length > 1000);
  for (const [, src] of html.replace(/<script[\s\S]*?<\/script>/g, '').matchAll(/(?:src|srcSet)="([^"]+)"/g)) assert.ok(src.startsWith('/'), src);
  // The name's font holds only these letters (readme.md, "Speed").
  assert.equal(/class="profile-name">([^<]+)/.exec(html)[1], 'Ryan Peterman');
  // All but the search's results is drawn with the first of the text's fonts.
  const seen = html.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '');
  assert.deepEqual([...seen].filter((c) => !/[\x20-\x7e\u00a0·–—‘’“”•…]/.test(c)), []);
});

test('the top of the page is sent before the site\'s data is there', async () => {
  forgetSiteData();
  let answer;
  const { env } = fakeEnv();
  // The trending lists never answer: the page goes out without them.
  env.LINKS.get = (key) => new Promise((resolve) => { if (key === 'site:data') answer = () => resolve(SITE_DATA); });
  const response = await worker.fetch(new Request('https://www.ryanlpeterman.dev/', { headers: { 'user-agent': SAFARI } }), env, { waitUntil() {} });
  const reader = response.body.getReader(), decode = (r) => new TextDecoder().decode(r.value);
  const top = decode(await reader.read());
  assert.ok(top.includes('class="profile-bio"') && !top.includes('id="finder"') && !top.includes('class="links"'));
  answer();
  assert.ok(decode(await reader.read()).includes('class="episode-card"'));
  assert.equal((await reader.read()).done, true);
});

test('/thumb: the small picture, kept an hour; YouTube itself when it cannot be read', async () => {
  const at = (path) => new URL(`https://www.ryanlpeterman.dev${path}`);
  const asked = [];
  const ok = await handleThumb(at('/thumb/qHrXR1KYVjg.jpg'), async (u) => { asked.push(u); return new Response('jpg'); });
  assert.deepEqual([ok.status, ok.headers.get('content-type'), ok.headers.get('cache-control'), asked[0]], [200, 'image/jpeg', 'public, max-age=3600', 'https://i.ytimg.com/vi/qHrXR1KYVjg/mqdefault.jpg']);
  for (const bad of [async () => new Response('', { status: 404 }), async () => { throw new Error('down'); }]) {
    const r = await handleThumb(at('/thumb/qHrXR1KYVjg.jpg'), bad);
    assert.deepEqual([r.status, r.headers.get('location'), r.headers.get('cache-control')], [302, 'https://i.ytimg.com/vi/qHrXR1KYVjg/mqdefault.jpg', 'no-store']);
  }
  assert.equal((await handleThumb(at('/thumb/../x.jpg'))).status, 404);
});

test('the 404 page is the old one', () => {
  const html = renderNotFound();
  assert.equal(html.slice(html.indexOf('<body>') + 6, html.indexOf('</body>')), OLD_404_BODY);
  assert.ok(headOf(html).includes('<meta name="robots" content="noindex"/>'));
  assert.ok(!headOf(html).includes('og:'));
});

test('the card: shown only with valid data', () => {
  assert.equal(checkLatest(null), null);
  assert.equal(checkLatest('nope'), null);
  assert.equal(checkLatest({}), null);
  assert.equal(checkLatest({ latest: null }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, guest: '' } }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, title: 42 } }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, youtubeId: 'short' } }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, youtubeId: 'qHrXR1KYVjg"><script>' } }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, codes: {} } }), null);
  assert.equal(checkLatest({ latest: { ...LATEST, codes: { yt: 'Bad Code', sp: '../x' } } }), null);
  const partial = checkLatest({ latest: { ...LATEST, codes: { yt: 'hashimoto-yt-site', ap: 'x y' } } });
  assert.deepEqual(partial.codes, { yt: 'hashimoto-yt-site' });
  const full = checkLatest(SITE_DATA);
  assert.equal(full.title, 'How To Be A Great Engineer In The AI Era');
  assert.equal(full.thumbnail, null);
});

test('the card: guest, credential and thumbnail as one link through /go, under the podcast\'s row', () => {
  const html = renderPage({ view: { viewId: '11111111-2222-4333-8444-555555555555', platform: 'ig' }, latest: checkLatest(SITE_DATA) });
  const card = /<section class="episode-card[\s\S]*?<\/section>/.exec(html)[0];
  assert.ok(card.includes('>Latest episode: <span>Mitchell Hashimoto</span><'));
  assert.ok(card.includes('>Co-Creator of HashiCorp<'));
  assert.ok(!card.includes('How To Be A Great Engineer'), 'the YouTube title mostly repeats the credential');
  assert.ok(card.includes('src="/thumb/qHrXR1KYVjg.jpg"'));
  assert.deepEqual([...card.matchAll(/href="([^"]+)"/g)].map((m) => m[1]), ['/go/hashimoto-yt-site?v=11111111-2222-4333-8444-555555555555&amp;s=ig']);
  assert.ok(html.indexOf('>The Peterman Pod<') < html.indexOf('class="episode-card') && html.indexOf('class="episode-card') < html.indexOf('>Compose<'));
  // Text is escaped.
  const hostile = renderPage({ view: { viewId: 'abc12345', platform: 'direct' }, latest: checkLatest({ latest: { ...LATEST, guest: '<b>x</b>', credential: 'a "b" & c' } }) });
  assert.ok(hostile.includes('&lt;b&gt;x&lt;/b&gt;') && hostile.includes('a &quot;b&quot; &amp; c'));
});

test('GET /: one view logged with the id the page links carry, card from site:data', async () => {
  forgetSiteData();
  const { env, rows, reads } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  const res = await call(env, 'https://www.ryanlpeterman.dev/', { headers: { 'user-agent': INSTAGRAM, referer: 'https://l.instagram.com/?u=x' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.match(res.headers.get('cache-control'), /no-cache/);
  assert.equal(res.headers.get('set-cookie'), null);
  const html = await res.text();
  assert.ok(html.includes('class="episode-card"'));
  assert.ok(reads.includes('site:data') && !reads.includes('site:data:preview'));
  assert.equal(rows.length, 1);
  const row = rowObject(rows[0]);
  assert.equal(row.kind, 'view');
  assert.equal(row.path, '/');
  assert.equal(row.episode, 'E079');
  assert.equal(row.platform, 'ig');
  assert.equal(row.device, 'ios');
  assert.equal(row.ref_host, 'l.instagram.com');
  assert.equal(row.bot, 0);
  assert.match(row.view_id, UUID);
  const hrefs = [...html.matchAll(/href="\/(?:out|go)\/[^"?]+\?v=([^"&]+)&amp;s=([a-z]+)"/g)];
  assert.ok(hrefs.length >= 37);
  for (const [, v, s] of hrefs) { assert.equal(v, row.view_id); assert.equal(s, 'ig'); }
  // No IP or user agent is stored.
  assert.ok(!rows[0].values.some((v) => typeof v === 'string' && (v.includes('Mozilla') || v.includes('Instagram 361'))));
});

test('each render gets its own view id; HEAD and bots are logged as bots', async () => {
  forgetSiteData();
  const { env, rows } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  await call(env, 'https://www.ryanlpeterman.dev/', { headers: { 'user-agent': SAFARI } });
  await call(env, 'https://www.ryanlpeterman.dev/', { headers: { 'user-agent': SAFARI } });
  const head = await call(env, 'https://www.ryanlpeterman.dev/', { method: 'HEAD', headers: { 'user-agent': SAFARI } });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  await call(env, 'https://www.ryanlpeterman.dev/', { headers: { 'user-agent': 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)' } });
  const r = rows.map(rowObject);
  assert.equal(r.length, 4);
  assert.notEqual(r[0].view_id, r[1].view_id);
  assert.deepEqual(r.map((x) => x.bot), [0, 0, 1, 1]);
  assert.deepEqual(r.map((x) => x.platform), ['direct', 'direct', 'direct', 'direct']);
});

test('missing or malformed site:data: the page without the card, never an error', async () => {
  for (const kv of [{}, { 'site:data': '{not json' }, { 'site:data': { latest: { guest: 'x' } } }]) {
    forgetSiteData();
    const { env } = fakeEnv({ kv });
    const res = await call(env, 'https://www.ryanlpeterman.dev/', { headers: { 'user-agent': SAFARI } });
    assert.equal(res.status, 200);
    const html = await res.text();
    assert.ok(!html.includes('class="episode-card"'));
    assert.ok(html.includes('The Peterman Pod'));
  }
});

test('/out/<key>: 302 to the page link, no-store, logged as a click joined to its view', async () => {
  const { env, rows } = fakeEnv();
  const v = '11111111-2222-4333-8444-555555555555';
  const res = await call(env, `https://www.ryanlpeterman.dev/out/newsletter-substack?v=${v}&s=ig`, { headers: { 'user-agent': SAFARI, referer: 'https://www.ryanlpeterman.dev/' } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://www.developing.dev/');
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const row = rowObject(rows[0]);
  assert.deepEqual(
    { kind: row.kind, path: row.path, code: row.code, dest: row.dest, platform: row.platform, view_id: row.view_id, bot: row.bot, ref_host: row.ref_host },
    { kind: 'click', path: '/out/newsletter-substack', code: 'site:newsletter-substack', dest: 'other', platform: 'ig', view_id: v, bot: 0, ref_host: 'www.ryanlpeterman.dev' }
  );
  // Every key on the page resolves.
  for (const [key, url] of OUT) {
    const r = await call(env, `https://www.ryanlpeterman.dev/out/${key}?v=${v}&s=direct`, { headers: { 'user-agent': SAFARI } });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), url);
  }
});

test('a request sent before the connection was ready is marked in its row, any other is not', async () => {
  const { env, rows } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  const paths = ['/', '/out/pod-row?v=abc12345&s=ig', '/newsletter', '/go/peterman-tiktok', '/go/nothing-here'];
  for (const headers of [{ 'early-data': '1' }, {}]) {
    for (const path of paths) await call(env, `https://www.ryanlpeterman.dev${path}`, { headers: { 'user-agent': SAFARI, ...headers } });
  }
  const data = rows.map((r) => JSON.parse(rowObject(r).data || '{}'));
  assert.deepEqual(data.map((d) => d.early), [1, 1, 1, 1, 1, ...Array(5).fill(undefined)]);
  assert.ok(data[0].design, 'what a view already said stays');
  assert.equal(rowObject(rows[6]).data, null);
});

const SOON = new Date(Date.now() - 3600000).toISOString();
const TRENDING = { generated: SOON, general: ['e075', 'e071', 'e044', 'e072', 'e076'], ig: ['e080', 'e079', 'e071', 'e075', 'e076'], x: ['e071', 'e075', 'e044', 'e072', 'e079'], yt: ['e044', 'e071', 'e075'] };
const pageFor = async (query, trending = TRENDING) => {
  forgetSiteData();
  const { env } = fakeEnv({ kv: { 'site:data': SITE_DATA, 'site:trending': trending } });
  const html = await (await call(env, `https://www.ryanlpeterman.dev/${query}`, { headers: { 'user-agent': SAFARI } })).text();
  forgetSiteData();
  return html;
};
const reelsOf = (html) => [...html.matchAll(/\/out\/reel-(e\d{3})\?/g)].map((m) => m[1]);
const order = (html, ...marks) => marks.map((m) => { const i = html.indexOf(m); assert.ok(i > 0, m); return i; }).every((at, i, all) => !i || at > all[i - 1]);

test('the trending row: the platform\'s own four, the newest always among them, in place of the latest card', async () => {
  const ig = await pageFor('?s=ig');
  assert.deepEqual(reelsOf(ig), ['e080', 'e079', 'e071', 'e075']);
  assert.ok(ig.includes('>Full episodes from my reels<') && !ig.includes('class="episode-card"'));
  assert.ok(order(ig, 'class="reels"', 'id="finder"', 'class="links"', '>About me<'));
  // Each name has the guest's credential under it.
  assert.ok(ig.includes('<span>Steve Furber</span><span class="reel-credential">Co-Creator of ARM</span></a>'));
  assert.equal(ig.split('class="reel-credential"').length - 1, 4);
  // The newest (E079) is fifth on X, so it takes the last place; a new release nobody has ranked yet comes first.
  assert.deepEqual(reelsOf(await pageFor('?s=x')), ['e071', 'e075', 'e044', 'e079']);
  // LinkedIn, no platform at all, and a platform without a list: what is watched everywhere.
  for (const query of ['?s=li', '', '?s=bs', '?s=tt']) {
    const html = await pageFor(query);
    assert.deepEqual(reelsOf(html), ['e079', 'e075', 'e071', 'e044'], query);
    assert.ok(html.includes('>Popular episodes right now<'), query);
  }
});

test('from YouTube: About me, the three things with the latest episode, the search in the podcast\'s tile, the posts; no row', async () => {
  const html = await pageFor('?s=yt');
  assert.ok(order(html, 'class="profile-bio"', '>About me<', 'class="links"', 'class="episode-card"', 'id="finder"', '>Compose<', '>Posts<') && !html.includes('class="reels"'));
  const plain = await pageFor('?s=li');
  const links = (h) => [...h.matchAll(/\/out\/([a-z0-9-]+)\?/g)].map((m) => m[1]).filter((k) => !k.startsWith('reel-')).sort();
  assert.deepEqual(links(html).filter((k) => !k.startsWith('ep-')), links(plain).filter((k) => !k.startsWith('ep-')), 'nothing lost');
});

test('no lists, old ones, too few or nonsense: the page with the latest episode\'s card', async () => {
  const same = (html) => html.replace(/[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}/g, 'ID');
  const before = same(await pageFor('?s=ig', null));
  assert.ok(before.includes('class="episode-card"') && !before.includes('class="reels"'));
  for (const lists of ['{not json', 'e080', { ...TRENDING, generated: '2026-01-01T00:00:00Z' }, { ...TRENDING, generated: null }, { generated: SOON, ig: TRENDING.ig }, { generated: SOON, general: ['e080'] }, { generated: SOON, general: [1, null, '<b>', 'e999'] }]) assert.equal(same(await pageFor('?s=ig', lists)), before, JSON.stringify(lists));
});

test('/out/reel-<episode>: YouTube, logged under its own name', async () => {
  const { env, rows } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  const response = await call(env, 'https://www.ryanlpeterman.dev/out/reel-e080?v=abc12345&s=ig', { headers: { 'user-agent': SAFARI } });
  assert.equal(response.headers.get('location'), 'https://www.youtube.com/watch?v=F3NZJxrE3Fo');
  assert.deepEqual([rowObject(rows[0]).code, rowObject(rows[0]).platform], ['site:reel-e080', 'ig']);
});

test('/newsletter: 302 to the newsletter on either host, logged as a link, never as a page click', async () => {
  const { env, rows } = fakeEnv();
  for (const url of ['https://ryanlpeterman.dev/newsletter', 'https://www.ryanlpeterman.dev/newsletter', 'https://ryanlpeterman.dev/Newsletter/', 'https://ryanlpeterman.dev/newsletter?utm_source=x']) {
    const res = await call(env, url, { headers: { 'user-agent': SAFARI, referer: 'https://www.youtube.com/redirect?q=x' } });
    assert.equal(res.status, 302, url);
    assert.equal(res.headers.get('location'), 'https://www.developing.dev/', url);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  const row = rowObject(rows[0]);
  assert.deepEqual(
    { kind: row.kind, path: row.path, code: row.code, platform: row.platform, view_id: row.view_id, bot: row.bot, ref_host: row.ref_host },
    { kind: 'link', path: '/newsletter', code: 'newsletter', platform: 'yt', view_id: null, bot: 0, ref_host: 'www.youtube.com' }
  );
  for (const path of ['/newsletters', '/newsletter/x']) {
    assert.equal((await call(env, `https://www.ryanlpeterman.dev${path}`, { headers: { 'user-agent': SAFARI } })).status, 404, path);
  }
});

test('/go/<name>-<platform>: a profile link goes to the show or the keyboard, logged as a link under its platform', async () => {
  const { env, rows } = fakeEnv();
  const want = [
    ['spotify-yt', 'https://open.spotify.com/show/0MX9PyeCzDhdlyRv6slwIX', 'spotify', 'sp', 'yt'],
    ['apple-yt', 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835', 'apple', 'ap', 'yt'],
    ['Keyboard-YT/', 'https://read.compose.llc/p/our-keyboard-design-reveal', 'keyboard', 'other', 'yt'],
    ['spotify-li', 'https://open.spotify.com/show/0MX9PyeCzDhdlyRv6slwIX', 'spotify', 'sp', 'li'],
    ['spotify', 'https://open.spotify.com/show/0MX9PyeCzDhdlyRv6slwIX', 'spotify', 'sp', 'direct']
  ];
  for (const [i, [code, location, name, dest, platform]] of want.entries()) {
    const res = await call(env, `https://ryanlpeterman.dev/go/${code}`, { headers: { 'user-agent': SAFARI } });
    assert.deepEqual([res.status, res.headers.get('location'), res.headers.get('cache-control')], [302, location, 'no-store'], code);
    const row = rowObject(rows[i]);
    assert.deepEqual([row.kind, row.code, row.dest, row.platform, row.episode, row.bot], ['link', name, dest, platform, null, 0], code);
  }
  // Not a profile, or more than a profile: an unknown short link, as ever.
  for (const code of ['spotify-zz', 'spotify-yt-q1']) {
    assert.equal((await call(env, `https://ryanlpeterman.dev/go/${code}`, { headers: { 'user-agent': SAFARI } })).headers.get('location'), 'https://www.ryanlpeterman.dev/', code);
    assert.deepEqual([rowObject(rows.at(-1)).kind, rowObject(rows.at(-1)).dest], ['go', 'missing']);
  }
});

test('/zuck: a person is sent to the LinkedIn post, a platform building a card gets the title and picture', async () => {
  const { env, rows } = fakeEnv();
  const post = 'https://www.linkedin.com/posts/ryanlpeterman_mark-zuckerberg-on-instagram-our-instagram-activity-6994387208375873536-16ln';
  for (const url of ['https://www.ryanlpeterman.dev/zuck', 'https://ryanlpeterman.dev/zuck', 'https://www.ryanlpeterman.dev/Zuck/']) {
    const res = await call(env, url, { headers: { 'user-agent': SAFARI, referer: 'https://www.linkedin.com/' } });
    assert.equal(res.status, 302, url);
    assert.equal(res.headers.get('location'), post, url);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  const row = rowObject(rows[0]);
  assert.deepEqual({ kind: row.kind, path: row.path, code: row.code, platform: row.platform, bot: row.bot }, { kind: 'link', path: '/zuck', code: 'zuck', platform: 'li', bot: 0 });

  const card = await call(env, 'https://www.ryanlpeterman.dev/zuck', { headers: { 'user-agent': 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)' } });
  assert.equal(card.status, 200);
  const html = await card.text();
  assert.match(html, /<meta property="og:title" content="Zuck on our work">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/www\.ryanlpeterman\.dev\/zuck">/);
  assert.match(html, /<meta property="og:site_name" content="Ryan Peterman">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/www\.ryanlpeterman\.dev\/zuck\.png">/);
  const png = readFileSync(new URL('../../static/zuck.png', import.meta.url));
  assert.match(html, new RegExp(`og:image:width" content="${png.readUInt32BE(16)}"[^]*og:image:height" content="${png.readUInt32BE(20)}"`), 'the picture is the size the card says');
  assert.equal(rowObject(rows[3]).bot, 1);

  // The newsletter has no card: a previewer follows it to the Substack's own.
  assert.equal((await call(env, 'https://www.ryanlpeterman.dev/newsletter', { headers: { 'user-agent': 'LinkedInBot/1.0' } })).status, 302);
});

test('/out with an unknown or malformed key goes home', async () => {
  const { env, rows } = fakeEnv();
  for (const path of ['/out/no-such-key', '/out', '/out/', '/out/A_B', '/out/a/b']) {
    const res = await call(env, `https://www.ryanlpeterman.dev${path}?v=abc12345&s=ig`, { headers: { 'user-agent': SAFARI } });
    assert.equal(res.status, 302, path);
    assert.equal(res.headers.get('location'), '/', path);
    assert.equal(res.headers.get('cache-control'), 'no-store');
  }
  assert.equal(rowObject(rows[0]).dest, 'missing');
  assert.equal(rowObject(rows[0]).code, 'site:no-such-key');
  assert.equal(rowObject(rows[1]).code, null);
});

test('/go from the card: a click with the view id and the page platform', async () => {
  const { env, rows } = fakeEnv({ kv: { 'go:hashimoto-yt-site': { url: 'https://www.youtube.com/watch?v=qHrXR1KYVjg', episode: 'E079', dest: 'yt', platform: 'site', post: 'launch', created: '2026-12-20' } } });
  const v = '11111111-2222-4333-8444-555555555555';
  const res = await call(env, `https://www.ryanlpeterman.dev/go/hashimoto-yt-site?v=${v}&s=tt`, { headers: { 'user-agent': SAFARI, referer: 'https://www.ryanlpeterman.dev/' } });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), 'https://www.youtube.com/watch?v=qHrXR1KYVjg');
  const row = rowObject(rows[0]);
  assert.equal(row.kind, 'click');
  assert.equal(row.platform, 'tt');
  assert.equal(row.view_id, v);
  assert.equal(row.episode, 'E079');
  assert.equal(row.dest, 'yt');
});

test('/go from a post (no view id) is still a go with the post platform', async () => {
  const { env, rows } = fakeEnv({ kv: { 'go:hashimoto-sp-li': { url: 'https://open.spotify.com/episode/x', episode: 'E079', dest: 'sp', platform: 'li', post: 'launch', created: '2026-12-20' } } });
  await call(env, 'https://ryanlpeterman.dev/go/hashimoto-sp-li', { headers: { 'user-agent': SAFARI, referer: 'https://www.linkedin.com/' } });
  const row = rowObject(rows[0]);
  assert.equal(row.kind, 'go');
  assert.equal(row.platform, 'li');
  assert.equal(row.view_id, null);
});

test('static files pass through; unknown paths get the 404 page; /index.html goes to /', async () => {
  const { env, rows } = fakeEnv();
  const robots = await call(env, 'https://www.ryanlpeterman.dev/robots.txt');
  assert.equal(robots.status, 200);
  assert.equal(await robots.text(), 'User-agent: *');
  const missing = await call(env, 'https://www.ryanlpeterman.dev/no-such-page');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.ok((await missing.text()).includes('404: This page could not be found.'));
  const index = await call(env, 'https://www.ryanlpeterman.dev/index.html?x=1');
  assert.equal(index.status, 301);
  assert.equal(index.headers.get('location'), '/?x=1');
  const apex = await call(env, 'https://ryanlpeterman.dev/out/pod-row?v=abc12345&s=ig');
  assert.equal(apex.status, 301);
  assert.equal(apex.headers.get('location'), 'https://www.ryanlpeterman.dev/out/pod-row?v=abc12345&s=ig');
  assert.equal(rows.length, 0, 'files, 404s and redirects are not logged');
});

test('preview: reads site:data:preview, writes nothing, asks not to be indexed', async () => {
  forgetSiteData();
  for (const db of [true, false]) {
    const { env, rows, reads } = fakeEnv({ kv: { 'site:data': { latest: { ...LATEST, guest: 'Live Guest' } }, 'site:data:preview': SITE_DATA, 'go:hashimoto-yt-site': { url: 'https://www.youtube.com/watch?v=qHrXR1KYVjg', episode: 'E079', dest: 'yt', platform: 'site' } }, preview: true, db });
    forgetSiteData();
    const page = await call(env, 'https://ryanlpeterman-dev-preview.example.workers.dev/', { headers: { 'user-agent': SAFARI } });
    const html = await page.text();
    assert.ok(html.includes('>Mitchell Hashimoto<') && !html.includes('Live Guest'));
    assert.ok(reads.includes('site:data:preview') && !reads.includes('site:data'));
    assert.equal(page.headers.get('x-robots-tag'), 'noindex');
    await call(env, 'https://ryanlpeterman-dev-preview.example.workers.dev/out/pod-row?v=abc12345&s=ig', { headers: { 'user-agent': SAFARI } });
    const go = await call(env, 'https://ryanlpeterman-dev-preview.example.workers.dev/go/hashimoto-yt-site?v=abc12345&s=ig', { headers: { 'user-agent': SAFARI } });
    assert.equal(go.status, 302);
    await call(env, 'https://ryanlpeterman-dev-preview.example.workers.dev/go/unknown-yt-li', { headers: { 'user-agent': SAFARI } });
    assert.equal(rows.length, 0);
  }
});

test('the next episode is published ahead and takes the card at its go-live time, with nothing read again', async () => {
  const NEXT = { ...LATEST, episode: 'E900', guest: 'Next Guest', title: 'Next title | Next Guest', liveAt: '2026-12-21T14:00:00.000Z' };
  const live = Date.parse(NEXT.liveAt);
  forgetSiteData();
  const { env, reads } = fakeEnv({ kv: { 'site:data': { generated: 'x', latest: LATEST, next: NEXT } } });
  assert.equal((await loadLatest(env, live - 1000)).guest, LATEST.guest);
  assert.equal((await loadLatest(env, live - 1)).guest, LATEST.guest);
  assert.equal((await loadLatest(env, live)).guest, 'Next Guest');
  assert.equal(reads.filter((k) => k === 'site:data').length, 1);
  // A next with no usable time, or not a card, is ignored.
  assert.equal(checkNext({ next: { ...NEXT, liveAt: 'soon' } }), null);
  assert.equal(checkNext({ next: { ...NEXT, guest: '' } }), null);
  assert.equal(checkNext({ latest: LATEST }), null);
  forgetSiteData();
});

test('KV not answering: the card read last stays; a missing key, bad JSON or a bad card still removes it', async (t) => {
  t.mock.method(console, 'error', () => {});
  forgetSiteData();
  const { env } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  const read = env.LINKS.get;
  assert.equal((await loadLatest(env, 0)).guest, LATEST.guest);
  env.LINKS.get = async () => { throw new Error('KV unavailable'); };
  assert.equal((await loadLatest(env, 60_000)).guest, LATEST.guest);
  // KV answers, with nothing a card can be drawn from.
  for (const kv of [{}, { 'site:data': '{not json' }, { 'site:data': { latest: null } }]) {
    forgetSiteData();
    env.LINKS.get = read;
    assert.equal((await loadLatest(env, 0)).guest, LATEST.guest);
    env.LINKS.get = fakeEnv({ kv }).env.LINKS.get;
    assert.equal(await loadLatest(env, 60_000), null, JSON.stringify(kv));
  }
  forgetSiteData();
});

test('a slow read that fails does not put older cards back over a newer read', async (t) => {
  t.mock.method(console, 'error', () => {});
  forgetSiteData();
  const { env } = fakeEnv({ kv: { 'site:data': SITE_DATA } });
  assert.equal((await loadLatest(env, 0)).guest, LATEST.guest);
  let fail;
  env.LINKS.get = (key) => new Promise((_, reject) => { if (key === 'site:data') fail = reject; });
  const slow = loadLatest(env, 60_000);
  env.LINKS.get = async () => ({ latest: { ...LATEST, guest: 'Newer Guest' } });
  assert.equal((await loadLatest(env, 60_001)).guest, 'Newer Guest');
  fail(new Error('KV timeout'));
  assert.equal((await slow).guest, 'Newer Guest');
  assert.equal((await loadLatest(env, 60_002)).guest, 'Newer Guest');
  forgetSiteData();
});

// podcast-production's links job (links/lib/site.mts, pageShowsEpisode) reads the live page
// after every publish and alerts when it cannot find the latest episode there: the card's
// /go/<code> (YouTube, else the first app with one), or /out/reel-<episode> in the trending row.
// Twice a redesign here moved the episode and the job alerted on a correct page (2026-12-23,
// 2027-01-02). A page that shows the latest episode another way must change that check too.
test('every visitor\'s page links the latest episode where the links job looks for it', async () => {
  const shows = (html) => /\/go\/hashimoto-yt-site(?![a-z0-9-])/.test(html) || /\/out\/reel-e079(?![a-z0-9-])/.test(html);
  for (const query of ['', '?s=ig', '?s=fb', '?s=th', '?s=tt', '?s=x', '?s=li', '?s=yt']) {
    assert.ok(shows(await pageFor(query)), `trending set, ${query || 'direct'}`);
    assert.ok(shows(await pageFor(query, null)), `no trending, ${query || 'direct'}`);
  }
});
