// The episode search at the top of the page: "Which guest/episode are you
// looking for?" The catalog and the script are inside the page, so results
// appear as the visitor types with no request but the thumbnails.
//   finder(view)     the section as HTML
//   episodeOut(key)  the address behind /out/ep-<episode>-<yt|sp|ap>, or
//                    undefined; those clicks are logged like the page's own
import { EPISODES } from './catalog.js';
import { FINDER_CLIENT } from './finder-client.js';
import { ICONS } from './icons.js';

const APPLE_SHOW = 'https://podcasts.apple.com/us/podcast/the-peterman-pod/id1777363835';
const KEY = /^ep-(e\d{3})-(yt|sp|ap)$/;
const BY_EPISODE = new Map(EPISODES.map((e) => [e[0], e]));

export function episodeOut(key) {
  const m = KEY.exec(String(key));
  const e = m && BY_EPISODE.get(m[1]);
  if (!e) return undefined;
  if (m[2] === 'yt') return `https://www.youtube.com/watch?v=${e[5]}`;
  if (m[2] === 'sp') return `https://open.spotify.com/episode/${e[6]}`;
  return e[7] ? `${APPLE_SHOW}?i=${e[7]}` : APPLE_SHOW;
}

// Only what the browser needs: the links are looked up here.
const DATA = JSON.stringify(EPISODES.map(([ep, guest, credential, title, date, yt, , , words]) => [ep, guest, credential, title, date, yt, 0, 0, words]))
  .replace(/</g, '\\u003c');
const icon = (dest, color, path) => `<template id="finder-${dest}"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color:${color}">${path}</svg></template>`;
const BODY = '<form role="search" action="/">'
  + '<label class="finder-label" for="finder-input">Which guest/episode are you looking for?</label>'
  + '<span class="finder-field"><svg xmlns="http://www.w3.org/2000/svg" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.8-3.8"></path></svg>'
  + '<input id="finder-input" name="q" type="search" maxlength="80" placeholder="Vint Cerf, Turing Award, OpenAI…" enterkeyhint="search" autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false"/></span>'
  + '</form><ul id="finder-results" class="finder-results" aria-live="polite"></ul>'
  + icon('yt', '#ff0000', ICONS.youtube) + icon('sp', '#1db954', ICONS.spotify) + icon('ap', '#a970ff', ICONS.apple)
  + `<script type="application/json" id="finder-data">${DATA}</script><script>${FINDER_CLIENT}</script>`;

export function finder(view) {
  const tail = `?v=${encodeURIComponent(view.viewId)}&amp;s=${encodeURIComponent(view.platform)}`;
  return `<section id="finder" class="finder" aria-label="Find an episode" data-tail="${tail}">${BODY}</section>`;
}
