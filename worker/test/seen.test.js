// What a visit says about itself: the script in the page, run here against a
// small stand-in for the browser, and /seen, which logs it.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../index.js';
import { DESIGN } from '../design.js';
import { inApp, platformOf, tagsOf } from '../platform.js';
import { renderPage } from '../render.js';
import { readSeen } from '../seen.js';
import { SEEN_CLIENT } from '../seen-client.js';

const VIEW = '11111111-2222-4333-8444-555555555555';
const SAFARI = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const COLUMNS = ['ts', 'kind', 'path', 'code', 'episode', 'dest', 'platform', 'post', 'view_id', 'country', 'device', 'ref_host', 'bot', 'data'];

function browser({ hidden = false } = {}) {
  let clock = 0;
  const on = {}, timers = [], sent = [];
  const add = (type, fn) => { (on[type] ||= []).push(fn); };
  const fire = (type, event = {}) => { for (const fn of on[type] || []) fn(event); };
  const input = { value: '', addEventListener: (_, fn) => add('input', fn) };
  const list = { none: false, querySelector: () => (list.none ? {} : null) };
  const document = {
    currentScript: { getAttribute: () => VIEW }, visibilityState: hidden ? 'hidden' : 'visible', documentElement: { scrollHeight: 2000 },
    getElementById: (id) => ({ 'finder-input': input, 'finder-results': list })[id], addEventListener: add
  };
  const box = {
    document, navigator: { webdriver: false, sendBeacon: (url, body) => { assert.equal(url, '/seen'); sent.push(JSON.parse(body)); return true; } },
    performance: { now: () => clock, getEntriesByName: () => (clock ? [{ startTime: 412.4 }] : []) }, scrollY: 0, innerHeight: 800, addEventListener: add,
    setTimeout: (fn) => timers.push(fn), clearTimeout: () => { timers.length = 0; }
  };
  vm.runInNewContext(SEEN_CLIENT, box);
  return {
    box, sent, input, list,
    wait: (ms) => { clock += ms; },
    settle: () => timers.splice(0).forEach((fn) => fn()),
    type: (text) => { input.value = text; fire('input'); },
    scroll: (y) => { box.scrollY = y; fire('scroll'); },
    click: (link = true) => fire('click', { button: 0, target: { closest: () => (link ? {} : null) } }),
    away: () => { document.visibilityState = 'hidden'; fire('visibilitychange'); fire('pagehide'); },
    back: () => { document.visibilityState = 'visible'; fire('visibilitychange'); fire('pageshow'); }
  };
}

test('a bounce: seen, then put away with the time it was looked at and how far it was read', () => {
  const b = browser();
  assert.equal(b.sent.length, 1);
  assert.equal(b.sent[0].step, 'open');
  b.wait(4000); b.scroll(600); b.scroll(0); b.wait(3000); b.away();
  assert.equal(b.sent.length, 2, 'hidden and pagehide together are one message');
  assert.deepEqual(b.sent[1], { v: VIEW, step: 'away', n: 2, ms: 7000, paint: 412, scroll: 70, searched: 0, nomatch: 0, clicks: 0, left: 0, back: 0, auto: 0 });
});

test('a click that takes them away is `left`; one the page outlives is not; coming back is `back`, and time away is not counted', () => {
  const b = browser();
  b.wait(2000); b.click(); b.wait(300); b.away();
  assert.deepEqual([b.sent[1].clicks, b.sent[1].left, b.sent[1].ms], [1, 1, 2300]);
  b.wait(60000); b.back(); b.wait(1000); b.away();
  assert.deepEqual([b.sent[2].back, b.sent[2].ms, b.sent[2].n], [1, 3300, 3]);
  const stay = browser();
  stay.click(); stay.wait(20000); stay.away();
  assert.deepEqual([stay.sent[1].clicks, stay.sent[1].left], [1, 0]);
  const text = browser();
  text.click(false); text.away();
  assert.deepEqual([text.sent[1].clicks, text.sent[1].left], [0, 0], 'a click beside the links is none');
});

test('a click on a page the browser already calls hidden is still told when it goes', () => {
  const b = browser();
  b.wait(1000); b.away(); b.click(); b.wait(200); b.away(); b.away();
  assert.deepEqual(b.sent.map((m) => [m.step, m.clicks, m.left, m.ms]), [['open', 0, 0, 0], ['away', 0, 0, 1000], ['away', 1, 1, 1000]]);
});

test('a search is said once, a search with no match too, and never what was typed', () => {
  const b = browser();
  b.type('zzqq secret'); b.list.none = true; b.settle(); b.type('zzqq secret name'); b.wait(900); b.away();
  assert.deepEqual(b.sent.map((m) => m.step), ['open', 'search', 'away']);
  assert.deepEqual([b.sent[2].searched, b.sent[2].nomatch], [1, 1]);
  assert.ok(!JSON.stringify(b.sent).includes('secret'));
});

test('a page opened behind others says nothing until it is looked at', () => {
  const b = browser({ hidden: true });
  b.wait(5000); assert.equal(b.sent.length, 0);
  b.back(); b.wait(1000); b.away();
  assert.deepEqual(b.sent.map((m) => [m.step, m.ms]), [['open', 0], ['away', 1000]]);
});

test('a page left open and visited all day sends at most twelve messages', () => {
  const b = browser();
  for (let i = 0; i < 40; i++) { b.away(); b.back(); }
  assert.equal(b.sent.length, 12);
});

async function post(body, { headers = {}, method = 'POST', preview = false } = {}) {
  const rows = [], waits = [];
  const env = { DB: { prepare: () => ({ bind: (...values) => ({ run: async () => rows.push(Object.fromEntries(COLUMNS.map((c, i) => [c, values[i]]))) }) }) }, ...(preview ? { PREVIEW: '1' } : {}) };
  const request = new Request('https://www.ryanlpeterman.dev/seen', { method, headers: { 'user-agent': SAFARI, ...headers }, ...(method === 'POST' ? { body } : {}) });
  const response = await worker.fetch(request, env, { waitUntil: (p) => waits.push(p) });
  await Promise.all(waits);
  return { status: response.status, rows };
}
const message = (extra = {}) => JSON.stringify({ v: VIEW, step: 'away', n: 2, ms: 7000.4, paint: 412, scroll: 70, searched: 1, nomatch: 0, clicks: 1, left: 1, back: 0, auto: 0, ...extra });

test('/seen: one `page` row joined to its view, with only the fields it knows', async () => {
  const { status, rows } = await post(message({ typed: 'secret', ms: 7000.4 }));
  assert.equal(status, 204);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].kind, rows[0].view_id, rows[0].device, rows[0].bot], ['page', VIEW, 'ios', 0]);
  assert.deepEqual(JSON.parse(rows[0].data), { step: 'away', n: 2, ms: 7000, paint: 412, scroll: 70, searched: 1, nomatch: 0, clicks: 1, left: 1, back: 0 });
  assert.deepEqual(readSeen(message({ ms: 1e12, scroll: -5, left: 'yes' })).data.ms, 86400000);
});

test('/seen: rubbish, other sites, other methods and the preview log nothing; our checks and driven browsers are marked', async () => {
  for (const [body, options, want] of [
    ['{no', {}, 400], [message({ v: 'x' }), {}, 400], [message({ step: 'x' }), {}, 400], ['x'.repeat(1001), {}, 413],
    [message(), { headers: { 'sec-fetch-site': 'cross-site' } }, 403], ['', { method: 'GET' }, 405], [message(), { preview: true }, 204]
  ]) {
    const { status, rows } = await post(body, options);
    assert.ok(status === want || (want === 413 && status === 400), `${status} for ${want}`);
    assert.equal(rows.length, 0);
  }
  assert.equal((await post(message(), { headers: { 'x-link-check': '1' } })).rows[0].bot, 2);
  assert.equal((await post(message({ auto: 1 }))).rows[0].bot, 1);
});

test('the view: its design, whether an app\'s browser opened it, and Instagram\'s own tags', () => {
  assert.match(DESIGN, /^[0-9a-f]{8}$/);
  assert.equal(inApp('Mozilla/5.0 Mobile/22B83 Instagram 361.0.0.35.82'), true);
  assert.equal(inApp(SAFARI), false);
  assert.deepEqual(tagsOf(new URLSearchParams('utm_source=ig&utm_medium=social&utm_content=link_in_bio&fbclid=abc')), { source: 'ig', medium: 'social', content: 'link_in_bio' });
  assert.equal(platformOf({ source: 'ig' }), 'ig');
  assert.equal(platformOf({ source: 'constructor' }), 'direct');
  assert.equal(platformOf({ source: 'ig', referer: 'https://www.youtube.com/' }), 'yt', 'where they really came from goes first');
  assert.deepEqual(tagsOf(new URLSearchParams('utm_source=a%40b.com&utm_content=<b>')), {});
  assert.ok(renderPage({ view: { viewId: VIEW, platform: 'ig' }, latest: null }).includes(`<script data-view="${VIEW}">`));
});
