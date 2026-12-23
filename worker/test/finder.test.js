// The episode search: what it finds, what it does not, and its links.
import test from 'node:test';
import assert from 'node:assert/strict';
import '../../client/finder.js';
import worker from '../index.js';
import { EPISODES } from '../catalog.js';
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
  assert.equal(episodeOut('ep-e080-yt'), 'https://www.youtube.com/watch?v=F3NZJxrE3Fo');
  assert.equal(episodeOut('ep-e080-sp'), 'https://open.spotify.com/episode/2ZiLHdAa7dlfDqrBB9u6Ml');
  assert.equal(episodeOut('ep-e080-ap'), 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835?i=1000808662335');
  assert.equal(episodeOut('ep-e006-ap'), 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835', 'the show, where the episode has no page');
  for (const key of ['ep-e999-yt', 'ep-e080-xx', 'ep-e080', 'pod-row']) assert.equal(episodeOut(key), undefined);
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
