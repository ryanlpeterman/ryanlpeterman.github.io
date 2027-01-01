// The episode search at the top of the page. The catalog and the script are
// inside the page, so results appear as the visitor types with no request but
// the thumbnails.
// The catalog is catalog.js plus the episodes released since, which come with
// the page's data (worker/data.js loadSite `episodes`).
//   finder(view, { tile })          the section as HTML; `tile`: the last part of the
//                                   podcast's tile, its label inside the field
//   finderScripts(episodes)         its catalog and script
//   episodeOut(key, episodes, url)  the address behind
//     /out/ep-<episode>-<yt|sp|ap>, or undefined; those clicks are logged like
//     the page's own. `url(code)` is a short link's address: a new episode's
//     Spotify and Apple pages are the ones its short links go to.
import { EPISODES } from './catalog.js';
import { FINDER_CLIENT } from './finder-client.js';
import { ICONS } from './icons.js';
import { OUT } from './site.js';

const APPLE_SHOW = 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835';
const KEY = /^ep-(e\d{3})-(yt|sp|ap)$/;
const BY_EPISODE = new Map(EPISODES.map((e) => [e[0], e]));

export async function episodeOut(key, episodes = [], url = async () => null) {
  const m = KEY.exec(String(key));
  const e = m && BY_EPISODE.get(m[1]);
  if (!e) {
    const card = m && episodes.find((c) => c.episode.toLowerCase() === m[1]);
    if (!card) return undefined;
    if (m[2] === 'yt') return `https://www.youtube.com/watch?v=${card.youtubeId}`;
    return (card.codes[m[2]] && await url(card.codes[m[2]])) || (m[2] === 'sp' ? OUT.get('pod-spotify') : APPLE_SHOW);
  }
  if (m[2] === 'yt') return `https://www.youtube.com/watch?v=${e[5]}`;
  if (m[2] === 'sp') return `https://open.spotify.com/episode/${e[6]}`;
  return e[7] ? `${APPLE_SHOW}?i=${e[7]}` : APPLE_SHOW;
}

// The guest, credential and video behind an episode's key, or null.
export function episodeCard(key, episodes = []) {
  const e = BY_EPISODE.get(key);
  if (e) return { key, guest: e[1], credential: e[2], youtubeId: e[5] };
  const card = episodes.find((c) => c.episode.toLowerCase() === key);
  return card ? { key, guest: card.guest, credential: card.credential || '', youtubeId: card.youtubeId } : null;
}

// Only what the browser needs: the links are looked up here.
const LISTED = EPISODES.map(([ep, guest, credential, title, date, yt, , , words]) => [ep, guest, credential, title, date, yt, 0, 0, words]);
let data = null; // { episodes, json }: rewritten only when the episodes change
function dataFor(episodes) {
  if (!data || data.episodes !== episodes) {
    const added = episodes.filter((c) => !BY_EPISODE.has(c.episode.toLowerCase()))
      .map((c) => [c.episode.toLowerCase(), c.guest, c.credential || '', c.title, c.date, c.youtubeId, 0, 0, '', c.topics || '']);
    data = { episodes, json: JSON.stringify([...added, ...LISTED]).replace(/</g, '\\u003c') };
  }
  return data.json;
}
const icon = (dest, color, path) => `<template id="finder-${dest}"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color:${color}">${path}</svg></template>`;
const BODY = '<form role="search" action="/">'
  + '<label class="finder-label" for="finder-input">Search every episode</label>'
  + '<span class="finder-field"><svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.8-3.8"></path></svg>'
  + '<input id="finder-input" name="q" type="search" maxlength="80" placeholder="Guest Name, Turing Award, OpenAI…" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"/></span>'
  + '</form><ul id="finder-results" class="finder-results" aria-live="polite"></ul></section>';
const TILE_BODY = BODY.replace(/placeholder="[^"]*"/, 'placeholder="Search every episode"');
const HEAD = icon('yt', '#ff0000', ICONS.youtube) + icon('sp', '#1db954', ICONS.spotify) + icon('ap', '#a970ff', ICONS.apple)
  + '<script type="application/json" id="finder-data">';
const TAIL = `</script><script>${FINDER_CLIENT}</script>`;
const NO_EPISODES = [];

export function finder(view, { tile = false } = {}) {
  const tail = `?v=${encodeURIComponent(view.viewId)}&amp;s=${encodeURIComponent(view.platform)}`;
  return `<section id="finder" class="finder${tile ? ' finder-tile' : ''}" aria-label="Find an episode" data-tail="${tail}">${tile ? TILE_BODY : BODY}`;
}

// The catalog and the script, for the end of the page: nothing to see waits for them.
export const finderScripts = (episodes = NO_EPISODES) => HEAD + dataFor(episodes) + TAIL;
