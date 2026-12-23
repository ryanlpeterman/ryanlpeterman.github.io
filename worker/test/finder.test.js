// The episode search: what it finds, what it does not, and its links.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../client/finder.js';
import worker from '../index.js';
import { EPISODES } from '../catalog.js';
import { forgetSiteData, loadSite } from '../data.js';
import { episodeOut } from '../finder.js';
import { renderPage } from '../render.js';

const search = globalThis.createSearch(EPISODES);
const found = (query) => search(query).map((e) => e[1]);

test('the first result is the guest meant, by name, part of a name, typo, sound or topic', () => {
  for (const [query, guest] of [
    ['vint', 'Vint Cerf'], ['v', 'Vint Cerf'], ['cerf', 'Vint Cerf'], ['vint surf', 'Vint Cerf'], ['vince cerf', 'Vint Cerf'], ['Vint Cerf podcast', 'Vint Cerf'],
    ['dimson', 'Thomas Dimson'], ['instagram algorithm', 'Thomas Dimson'], ['liskof', 'Barbara Liskov'], ['barbra liskov', 'Barbara Liskov'], ['solid', 'Barbara Liskov'],
    ['strustrup', 'Bjarne Stroustrup'], ['straustrup', 'Bjarne Stroustrup'], ['bjarn', 'Bjarne Stroustrup'], ['c++', 'Bjarne Stroustrup'], ['the guy who made c++', 'Bjarne Stroustrup'],
    ['lamprt', 'Leslie Lamport'], ['leslie', 'Leslie Lamport'], ['dns', 'Paul Mockapetris'], ['mokapetris', 'Paul Mockapetris'], ['ghostty', 'Mitchell Hashimoto'], ['hashimto', 'Mitchell Hashimoto'],
    ['kernigan', 'Brian Kernighan'], ['kernihgan', 'Brian Kernighan'], ['unix', 'Brian Kernighan'], ['arm', 'Steve Furber'], ['tcp', 'Vint Cerf'], ['claude code', 'Thariq Shihipar'],
    ['boris', 'Boris Cherny'], ['typescript', 'Anders Hejlsberg'], ['hejlsburg', 'Anders Hejlsberg'], ['nobel', 'Venki Ramakrishnan'], ['ramakrishnan', 'Venki Ramakrishnan'],
    ['cs50', 'David J. Malan'], ['neetcode', 'Neetcode'], ['neet code', 'Neetcode'], ['stonebreaker', 'Mike Stonebraker'], ['postgres', 'Mike Stonebraker'], ['lua', 'Roberto Ierusalimschy'],
    ['casey', 'Casey Muratori'], ['oneill', 'Charlie O\'Neill'], ['o\'neill', 'Charlie O\'Neill'], ['kindstrom', 'Simon Kindström'], ['e080', 'Vint Cerf'], ['go', 'Anders Hejlsberg'], ['hashi corp', 'Mitchell Hashimoto'], ['malen', 'David J. Malan']
  ]) assert.equal(found(query)[0], guest, `${query} → ${found(query).join(', ')}`);
});

test('every guest is first for their own full name, and in the results for every start of it from three letters', () => {
  for (const e of EPISODES) {
    assert.equal(found(e[1])[0], e[1], e[1]);
    for (let n = 3; n <= e[1].length; n++) {
      const part = e[1].slice(0, n), results = search(part);
      assert.ok(results.some((r) => r[1] === e[1]) || results.length === 12, `${part} → ${results.map((r) => r[1]).join(', ')}`);
    }
  }
});

test('all of a guest\'s episodes come, newest first; nothing is made up for nonsense or an empty box', () => {
  assert.deepEqual(search('ethan evans').map((e) => e[0]), ['e068', 'e042', 'e014']);
  assert.deepEqual(found('vint'), ['Vint Cerf'], 'an exact match hides the guesses');
  for (const query of ['', '   ', 'the', 'qwxzv', 'taylor swift', 'knuth', 'joe rogan', '🤔']) assert.ok(search(query).length === 0 || query === 'the', query);
});

test('the hints in the box find something', () => {
  assert.deepEqual(found('Vint Cerf'), ['Vint Cerf']);
  assert.ok(search('Turing Award').length === 8 && search('Turing Award').every((e) => e[2] === 'Turing Award Winner'));
  assert.ok(found('OpenAI').includes('Michael Bolin') && found('open ai').includes('Michael Bolin'));
});

test('a keystroke is answered in well under a frame', () => {
  const queries = ['v', 'vi', 'vint surf', 'straustrup', 'the guy who made c++', 'ramakrishnn'];
  search('warm');
  const from = performance.now();
  for (let i = 0; i < 600; i++) search(queries[i % queries.length]);
  const each = (performance.now() - from) / 600;
  assert.ok(each < 8, `${each.toFixed(2)} ms`);
});

test('each result opens the episode on YouTube, Spotify or Apple Podcasts through /out', async () => {
  assert.equal(await episodeOut('ep-e080-yt'), 'https://www.youtube.com/watch?v=F3NZJxrE3Fo');
  assert.equal(await episodeOut('ep-e080-sp'), 'https://open.spotify.com/episode/2ZiLHdAa7dlfDqrBB9u6Ml');
  assert.equal(await episodeOut('ep-e080-ap'), 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835?i=1000808662335');
  // Apple lists E006 under its audio title, which hid its page until 2026-12-23. Every episode has one.
  assert.equal(await episodeOut('ep-e006-ap'), 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835?i=1000681829772');
  assert.deepEqual(EPISODES.filter((e) => !/^\d{13}$/.test(e[7])), []);
  for (const key of ['ep-e999-yt', 'ep-e080-xx', 'ep-e080', 'pod-row']) assert.equal(await episodeOut(key), undefined);
  const get = (path) => worker.fetch(new Request(`https://www.ryanlpeterman.dev${path}`), { LINKS: { get: async () => null }, ASSETS: {} }, { waitUntil() {} });
  assert.equal((await get('/out/ep-e080-yt?v=abc12345&s=ig')).headers.get('location'), 'https://www.youtube.com/watch?v=F3NZJxrE3Fo');
  assert.equal((await get('/out/ep-e999-yt')).headers.get('location'), '/');
});

test('the box is above everything but the profile, and the catalog cannot break out of its tag', () => {
  const html = renderPage({ view: { viewId: 'abc12345', platform: 'ig' } });
  assert.ok(html.indexOf('social-row') < html.indexOf('id="finder"') && html.indexOf('id="finder"') < html.indexOf('class="links"'));
  assert.ok(html.includes('Which guest/episode are you looking for?'));
  assert.ok(html.includes('data-tail="?v=abc12345&amp;s=ig"'));
  const data = /id="finder-data">([\s\S]*?)<\/script>/.exec(html)[1];
  assert.ok(!data.includes('<'));
  assert.equal(JSON.parse(data).length, EPISODES.length);
  assert.ok(!html.replace(/<script>[\s\S]*?<\/script>/, '').includes('undefined'));
});

// ---- episodes released after the built-in list

const WOLFRAM = { episode: 'E081', guest: 'Stephen Wolfram', credential: 'Creator of Mathematica', title: 'Computation And The Universe | Stephen Wolfram', date: '2026-12-28', youtubeId: 'wwwwwwwwwww', codes: { yt: 'wolfram-yt-site', sp: 'wolfram-sp-site', ap: 'wolfram-ap-site' }, topics: 'Cellular automata\nWhat Feynman was like </script>' };
const HELD = { episode: 'E082', guest: 'Grace Example', title: 'Compilers', date: '2027-01-04', youtubeId: 'ggggggggggg', codes: { yt: 'grace-yt-site' } };
const CERF = { episode: 'E080', guest: 'Vint Cerf', credential: 'Co-Creator of the Internet', title: 'T', date: '2026-12-21', youtubeId: 'F3NZJxrE3Fo', codes: { yt: 'cerf-yt-site' } };
const envWith = (kv) => ({ LINKS: { get: async (key) => (key in kv ? kv[key] : null) } });
const pageSearch = (episodes) => {
  const html = renderPage({ view: { viewId: 'v', platform: 'ig' }, latest: null, episodes });
  return globalThis.createSearch(JSON.parse(html.match(/id="finder-data">(.*?)<\/script>/s)[1]));
};

test('the scheduled episode is in the search from the moment it is out, and no earlier', async () => {
  forgetSiteData();
  const env = envWith({ 'site:data': { latest: CERF, next: { ...WOLFRAM, liveAt: '2026-12-28T14:00:00.000Z' } } });
  const live = Date.parse('2026-12-28T14:00:00.000Z');
  const before = await loadSite(env, live - 1);
  assert.deepEqual(before.episodes.map((e) => e.episode), ['E080']);
  assert.ok(!renderPage({ view: { viewId: 'v', platform: 'ig' }, ...before }).includes('Wolfram'));
  assert.equal(await episodeOut('ep-e081-yt', before.episodes), undefined);
  const after = await loadSite(env, live);
  assert.deepEqual(after.episodes.map((e) => e.episode), ['E081', 'E080']);
  assert.equal(after.episodes, (await loadSite(env, live + 1)).episodes, 'one array until something changes');
  const now = pageSearch(after.episodes);
  assert.equal(now('wolfram')[0][1], 'Stephen Wolfram');
  assert.equal(now('vint cerf').length, 1, 'an episode in both lists is shown once');
  forgetSiteData();
});

test('an episode stays in the search after the next one takes the card; its topics find it as typed', async () => {
  forgetSiteData();
  const { latest, episodes } = await loadSite(envWith({ 'site:data': { latest: HELD, episodes: [WOLFRAM, { episode: 'E083', guest: 'No Video', title: 'x' }, null, { ...WOLFRAM, episode: 'bonus' }] } }), 1);
  assert.equal(latest.episode, 'E082');
  assert.deepEqual(episodes.map((e) => e.episode), ['E082', 'E081']);
  const s = pageSearch(episodes);
  for (const query of ['wolfram', 'wolfrm', 'mathematica', 'feynman', 'cellular automata', 'e081']) assert.equal((s(query)[0] || [])[1], 'Stephen Wolfram', query);
  assert.deepEqual(s('feynmam'), [], 'no guessing on topics');
  assert.equal(s('grace')[0][3], 'Compilers');
  forgetSiteData();
});

test('a new episode\'s links: YouTube by its video, Spotify and Apple where its short links go, else the show', async () => {
  const urls = { 'wolfram-sp-site': 'https://open.spotify.com/episode/x', 'wolfram-ap-site': 'https://podcasts.apple.com/us/podcast/x/id1?i=2' };
  const url = async (code) => urls[code] || null;
  const list = [WOLFRAM, HELD];
  assert.equal(await episodeOut('ep-e081-yt', list, url), 'https://www.youtube.com/watch?v=wwwwwwwwwww');
  assert.equal(await episodeOut('ep-e081-sp', list, url), urls['wolfram-sp-site']);
  assert.equal(await episodeOut('ep-e081-ap', list, url), urls['wolfram-ap-site']);
  assert.match(await episodeOut('ep-e082-sp', list, url), /^https:\/\/open\.spotify\.com\/show\//);
  assert.match(await episodeOut('ep-e082-ap', list, url), /id1777363835$/);
  // Through the Worker.
  forgetSiteData();
  const env = envWith({ 'site:data': { latest: WOLFRAM }, 'go:wolfram-sp-site': { url: urls['wolfram-sp-site'] } });
  const res = await worker.fetch(new Request('https://www.ryanlpeterman.dev/out/ep-e081-sp?v=11111111-2222-4333-8444-555555555555&s=ig'), env, { waitUntil() {} });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('location'), urls['wolfram-sp-site']);
  forgetSiteData();
});
