import test from 'node:test';
import assert from 'node:assert/strict';
import { botClass } from '../bot.js';
import { platformOf, deviceOf, refHost } from '../platform.js';
import { codeFromPath, isPreviewer } from '../go.js';

const UA = {
  safari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  chrome: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  instagram: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Instagram 361.0.0.35.82 (iPhone16,2; iOS 18_1; en_US; en; scale=3.00; 1290x2796; 674117118)',
  threads: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 Barcelona 361.0.0.35.82 (iPhone16,2; iOS 18_1; en_US; en; scale=3.00; 1290x2796; 674117118)',
  facebook: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22B83 [FBAN/FBIOS;FBAV/489.0.0.60.109;FBBV/661324553;FBDV/iPhone16,2;FBMD/iPhone;FBSN/iOS;FBSV/18.1;FBSS/3;FBID/phone;FBLC/en_US;FBOP/5]',
  linkedinApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [LinkedInApp]/9.30.3462',
  tiktok: 'Mozilla/5.0 (Linux; Android 14; Pixel 8a Build/AP2A.240805.005; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.39 Mobile Safari/537.36 musical_ly_2023700040 JsSdk/1.0 NetType/WIFI Channel/googleplay AppName/musical_ly app_version/37.0.4 ByteLocale/en BytedanceWebview/d8a21c6',
  twitterApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Twitter for iPhone/10.70',
  pinterestApp: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Pinterest/iOS',
  telegramApp: 'Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 Telegram-Android/11.3.3 (Google sdk_gphone64_arm64; Android 14; SDK 34; LOW)',
  pinterestBot: 'Pinterest/0.2 (+https://www.pinterest.com/bot.html)',
  pinterestBot1: 'Mozilla/5.0 (compatible; Pinterestbot/1.0; +https://www.pinterest.com/bot.html)',
  telegramBot: 'TelegramBot (like TwitterBot)',
  linkedinBot: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  twitterBot: 'Twitterbot/1.0',
  facebookBot: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  bluesky: 'Mozilla/5.0 (compatible; Bluesky Cardyb/1.1; +mailto:support@bsky.app)',
  google: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  whatsapp: 'WhatsApp/2.23.20.0 A',
  embedly: 'Mozilla/5.0 (compatible; Embedly/0.2; +http://support.embed.ly/)',
  iframely: 'Iframely/1.3.1 (+https://iframely.com/docs/about)',
  mastodon: 'http.rb/5.1.1 (Mastodon/4.1.2; +https://mastodon.social/)',
  curl: 'curl/8.7.1',
  python: 'python-requests/2.32.3',
  headless: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/131.0.0.0 Safari/537.36'
};

test('people, in browsers and in-app browsers, are not bots', () => {
  for (const k of ['safari', 'chrome', 'instagram', 'threads', 'facebook', 'linkedinApp', 'tiktok', 'twitterApp', 'pinterestApp', 'telegramApp']) {
    assert.equal(botClass({ userAgent: UA[k] }), 0, k);
    assert.equal(isPreviewer(new Request('https://ryanlpeterman.dev/go/x', { headers: { 'user-agent': UA[k] } })), false, `${k} gets the redirect`);
  }
});

test('crawlers, previewers and scripts are bots', () => {
  for (const k of ['linkedinBot', 'twitterBot', 'facebookBot', 'slack', 'bluesky', 'google', 'whatsapp', 'pinterestBot', 'pinterestBot1', 'telegramBot', 'embedly', 'iframely', 'mastodon', 'curl', 'python', 'headless']) {
    assert.equal(botClass({ userAgent: UA[k] }), 1, k);
  }
  for (const k of ['linkedinBot', 'twitterBot', 'facebookBot', 'slack', 'bluesky', 'whatsapp', 'pinterestBot', 'pinterestBot1', 'telegramBot', 'embedly', 'iframely', 'mastodon']) {
    assert.equal(isPreviewer(new Request('https://ryanlpeterman.dev/go/x', { headers: { 'user-agent': UA[k] } })), true, `${k} gets the card`);
  }
  assert.equal(botClass({ userAgent: '' }), 1);
  assert.equal(botClass({ method: 'HEAD', userAgent: UA.safari }), 1);
});

test('our own link check is class 2, whatever sends it', () => {
  assert.equal(botClass({ userAgent: UA.curl, linkCheck: '1' }), 2);
  assert.equal(botClass({ userAgent: UA.safari, linkCheck: '1' }), 2);
  assert.equal(botClass({ userAgent: UA.safari, linkCheck: '0' }), 0);
});

test('platform: path, then s, then referrer, then app, then direct', () => {
  assert.equal(platformOf({ path: '/ig', s: 'li', referer: 'https://t.co/x', userAgent: UA.tiktok }), 'ig');
  assert.equal(platformOf({ path: '/', s: 'li', referer: 'https://t.co/x' }), 'li');
  assert.equal(platformOf({ path: '/', referer: 'https://l.instagram.com/?u=x' }), 'ig');
  assert.equal(platformOf({ path: '/', referer: 'https://lnkd.in/abc' }), 'li');
  assert.equal(platformOf({ path: '/', referer: 'https://www.linkedin.com/feed/' }), 'li');
  assert.equal(platformOf({ path: '/', referer: 'https://t.co/abc' }), 'x');
  assert.equal(platformOf({ path: '/', referer: 'https://l.threads.com/?u=x' }), 'th');
  assert.equal(platformOf({ path: '/', referer: 'https://bsky.app/profile/x' }), 'bs');
  assert.equal(platformOf({ path: '/', referer: 'https://www.youtube.com/redirect?q=x' }), 'yt');
  assert.equal(platformOf({ path: '/', referer: 'https://www.tiktok.com/@x' }), 'tt');
  assert.equal(platformOf({ path: '/', referer: 'https://l.facebook.com/l.php' }), 'fb');
  assert.equal(platformOf({ path: '/', userAgent: UA.instagram }), 'ig');
  assert.equal(platformOf({ path: '/', userAgent: UA.threads }), 'th');
  assert.equal(platformOf({ path: '/', userAgent: UA.linkedinApp }), 'li');
  assert.equal(platformOf({ path: '/', userAgent: UA.tiktok }), 'tt');
  assert.equal(platformOf({ path: '/', userAgent: UA.facebook }), 'fb');
  assert.equal(platformOf({ path: '/', userAgent: UA.twitterApp }), 'x');
  assert.equal(platformOf({ path: '/', referer: 'https://www.google.com/', userAgent: UA.chrome }), 'direct');
  assert.equal(platformOf({ path: '/igloo', s: 'nope' }), 'direct');
  assert.equal(platformOf({ path: '/', referer: 'https://notinstagram.com.evil.example/' }), 'direct');
  assert.equal(platformOf({}), 'direct');
});

test('device and referrer host', () => {
  assert.equal(deviceOf(UA.safari), 'ios');
  assert.equal(deviceOf(UA.tiktok), 'android');
  assert.equal(deviceOf(UA.chrome), 'desktop');
  assert.equal(deviceOf(UA.curl), 'other');
  assert.equal(refHost('https://L.Instagram.com/?u=1'), 'l.instagram.com');
  assert.equal(refHost('not a url'), '');
  assert.equal(refHost(''), '');
});

test('code from path', () => {
  assert.equal(codeFromPath('/go/hashimoto-yt-li'), 'hashimoto-yt-li');
  assert.equal(codeFromPath('/go/Hashimoto-YT-li/'), 'hashimoto-yt-li');
  assert.equal(codeFromPath('/go/evans52-sp-th-q3'), 'evans52-sp-th-q3');
  for (const bad of ['/go', '/go/', '/go/a/b', '/go/a_b', '/go/-a', '/go/a--b', '/go/%zz', '/go/' + 'a'.repeat(81), '/gone/x', '/go/a.b']) {
    assert.equal(codeFromPath(bad), null, bad);
  }
});

// ---- link previewers get a card, everyone else the redirect

import { handleGo } from '../go.js';

function goEnv(values) {
  return { LINKS: { get: async (key) => (key in values ? JSON.parse(values[key]) : null) }, DB: { prepare: () => ({ bind: () => ({ run: async () => ({}) }) }) } };
}
const goCtx = { waitUntil: (p) => { Promise.resolve(p).catch(() => {}); } };
const ask = (code, headers) => new Request(`https://ryanlpeterman.dev/go/${code}`, { headers });
const RECORD = JSON.stringify({ url: 'https://www.youtube.com/watch?v=abc', episode: 'E900', dest: 'yt', platform: 'bs', post: 'launch', created: '2026-12-20' });
const OG = JSON.stringify({ title: 'A "Great" <Title> | Guest', image: 'https://i.ytimg.com/vi/abc/maxresdefault.jpg' });

test('a previewer gets the episode card; a person, a check and an episode with no card get the 302', async () => {
  const env = goEnv({ 'go:prev-yt-bs': RECORD, 'og:E900': OG });
  const card = await handleGo(ask('prev-yt-bs', { 'user-agent': 'Mozilla/5.0 (compatible; Bluesky Cardyb/1.1)' }), env, goCtx);
  assert.equal(card.status, 200);
  const html = await card.text();
  assert.match(html, /<meta property="og:title" content="A &quot;Great&quot; &lt;Title&gt; \| Guest">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/i\.ytimg\.com\/vi\/abc\/maxresdefault\.jpg">/);
  assert.match(html, /<meta property="og:url" content="https:\/\/ryanlpeterman\.dev\/go\/prev-yt-bs">/);
  assert.match(html, /Watch the full episode on YouTube/);

  const person = await handleGo(ask('prev-yt-bs', { 'user-agent': 'Mozilla/5.0 (iPhone) Safari/605' }), env, goCtx);
  assert.equal(person.status, 302);
  assert.equal(person.headers.get('location'), 'https://www.youtube.com/watch?v=abc');

  const check = await handleGo(ask('prev-yt-bs', { 'user-agent': 'Twitterbot/1.0', 'x-link-check': '1' }), env, goCtx);
  assert.equal(check.status, 302);

  const bare = goEnv({ 'go:bare-yt-bs': RECORD.replace('E900', 'E901') });
  const none = await handleGo(ask('bare-yt-bs', { 'user-agent': 'LinkedInBot/1.0' }), bare, goCtx);
  assert.equal(none.status, 302);
});

test('KV not answering: a code read before still goes to its destination, an unread one goes home', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  t.mock.method(console, 'error', () => {});
  const env = goEnv({ 'go:outage-yt-li': RECORD });
  const person = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari/605' };
  assert.equal((await handleGo(ask('outage-yt-li', person), env, goCtx)).headers.get('location'), 'https://www.youtube.com/watch?v=abc');
  t.mock.timers.tick(61_000);
  env.LINKS.get = async () => { throw new Error('KV unavailable'); };
  assert.equal((await handleGo(ask('outage-yt-li', person), env, goCtx)).headers.get('location'), 'https://www.youtube.com/watch?v=abc');
  assert.equal((await handleGo(ask('never-read-yt-li', person), env, goCtx)).headers.get('location'), 'https://www.ryanlpeterman.dev/');
});

test('a code KV says is gone, or holds as bad JSON or a bad record, is forgotten: a later outage does not bring it back', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  t.mock.method(console, 'error', () => {});
  const person = { 'user-agent': 'Mozilla/5.0 (iPhone) Safari/605' };
  const down = async () => { throw new Error('KV unavailable'); };
  const HOME = 'https://www.ryanlpeterman.dev/';
  for (const [code, value] of [['gone-yt-li', undefined], ['broken-yt-li', '{not json'], ['nourl-yt-li', '{"url":"http://x.example/"}']]) {
    const values = { [`go:${code}`]: RECORD };
    const env = goEnv(values);
    const healthy = env.LINKS.get;
    const target = async () => (await handleGo(ask(code, person), env, goCtx)).headers.get('location');
    assert.equal(await target(), 'https://www.youtube.com/watch?v=abc', code);
    if (value === undefined) delete values[`go:${code}`]; else values[`go:${code}`] = value;
    t.mock.timers.tick(61_000);
    assert.equal(await target(), HOME, `${code}, KV healthy`);
    env.LINKS.get = down;
    assert.equal(await target(), HOME, `${code}, then an outage`);
  }
});
