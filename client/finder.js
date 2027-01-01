// The episode search in the browser (worker/finder.js draws the box and puts
// this file and the catalog inside the page, so typing never waits for the
// network). Plain ES2017, no dependencies.
//
//   createSearch(episodes)(query) → up to 12 episodes, best first
//
// Every word typed must match a word of the episode: exactly, as its start, by
// sound ("surf" finds Cerf), or with a typo or two. A guest's name counts for
// more than a title, a title for more than the search words, and a close match
// is shown only when nothing matches better. A new episode's topics (its public
// "In this episode" list) match as typed only.
(function (root) {
  'use strict';
  var STOP = { a: 1, about: 1, an: 1, and: 1, by: 1, created: 1, episode: 1, episodes: 1, for: 1, from: 1, full: 1, guy: 1, in: 1, interview: 1, invented: 1, is: 1, made: 1, of: 1, on: 1, podcast: 1, that: 1, the: 1, video: 1, who: 1, with: 1, wrote: 1 };
  var NONE = 99, MAX = 12;

  function words(text) {
    return String(text).normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().split(/[^a-z0-9+#]+/).filter(Boolean);
  }

  // How a word sounds, roughly: first sound, then consonants.
  function sound(word) {
    var s = word.replace(/ph/g, 'f').replace(/ck/g, 'k').replace(/c(?=[eiy])/g, 's').replace(/[cq]/g, 'k').replace(/z/g, 's').replace(/x/g, 'ks').replace(/j/g, 'y').replace(/w/g, 'v').replace(/h/g, '');
    return (/^[aeiouy]/.test(s) ? 'a' : '') + s.replace(/[aeiouy]/g, '').replace(/(.)\1+/g, '$1');
  }

  // Edits between what was typed and the closest start of a word, a swap of
  // two letters counting once; NONE past `max`.
  function typos(typed, word, max) {
    var n = word.length, before = null, prev = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= typed.length; i++) {
      var cur = [i], low = i;
      for (j = 1; j <= n; j++) {
        var same = typed[i - 1] === word[j - 1] ? 0 : 1;
        var d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + same);
        if (i > 1 && j > 1 && typed[i - 1] === word[j - 2] && typed[i - 2] === word[j - 1]) d = Math.min(d, before[j - 2] + 1);
        cur[j] = d;
        if (d < low) low = d;
      }
      if (low > max) return NONE;
      before = prev; prev = cur;
    }
    var best = NONE;
    for (j = Math.max(0, typed.length - max); j <= n; j++) if (prev[j] < best) best = prev[j];
    return best <= max ? best : NONE;
  }

  // 0 the word itself, 2 its start, 20 and up a guess. Only names are matched by sound.
  function match(typed, typedSound, entry) {
    var word = entry.w;
    if (word === typed) return 0;
    if (word.indexOf(typed) === 0) return 2;
    if (entry.f > 4 || typed.length < 4 || typed[0] === '.' || /[0-9+#]/.test(typed)) return NONE;
    var max = typed.length < 5 ? 1 : 2, d = typed[0] === word[0] || typed.length > 6 ? typos(typed, word, max) : NONE;
    if (d < NONE) return 20 + d * 4;
    return !entry.f && typedSound.length > 1 && entry.s === typedSound && Math.abs(word.length - typed.length) < 4 ? 25 : NONE;
  }

  function createSearch(episodes) {
    var index = episodes.map(function (e) {
      var seen = {}, list = [];
      [[e[1], 0], [e[2], 3], [e[3], 3], [e[8], 4], [e[0], 4], [e[9] || '', 5]].forEach(function (field) {
        words(field[0]).forEach(function (w) { if (!seen[w]) { seen[w] = 1; list.push({ w: w, s: sound(w), f: field[1] }); } });
      });
      return list;
    });
    return function search(query) {
      var typed = words(query), kept = typed.filter(function (w) { return !STOP[w]; });
      if (kept.length) typed = kept;
      if (!typed.length) return [];
      var sounds = typed.map(sound), found = [], strict = false, joined = typed.length > 1 ? typed.join('') : '';
      for (var i = 0; i < index.length; i++) {
        var total = 0, missed = 0, guessed = false;
        for (var t = 0; t < typed.length; t++) {
          var best = NONE;
          for (var k = 0; k < index[i].length && best > 0; k++) {
            var m = match(typed[t], sounds[t], index[i][k]);
            if (m < NONE && m + index[i][k].f < best) best = m + index[i][k].f;
          }
          if (best === NONE) { missed++; total += 60; } else { total += best; if (best >= 20) guessed = true; }
        }
        // "neet code", "hashi corp": one word typed as two.
        if (joined && (missed || guessed) && index[i].some(function (entry) { return entry.w.indexOf(joined) === 0; })) { total = 2; missed = 0; guessed = false; }
        // One word of three or more may match nothing.
        if (missed > (typed.length > 2 ? 1 : 0)) continue;
        if (!missed && !guessed) strict = true;
        found.push([total, i, missed || guessed]);
      }
      if (strict) found = found.filter(function (f) { return !f[2]; });
      else if (found.length) {
        var top = Math.min.apply(null, found.map(function (f) { return f[0]; }));
        found = found.filter(function (f) { return f[0] <= top + 3; });
      }
      return found.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).slice(0, MAX).map(function (f) { return episodes[f[1]]; });
    };
  }
  root.createSearch = createSearch;

  if (typeof document === 'undefined') return;
  var box = document.getElementById('finder'), input = document.getElementById('finder-input'), list = document.getElementById('finder-results');
  if (!box || !input || !list) return;
  var search = createSearch(JSON.parse(document.getElementById('finder-data').textContent)), tail = box.getAttribute('data-tail'), icons = {};
  ['yt', 'sp', 'ap'].forEach(function (d) { icons[d] = document.getElementById('finder-' + d).innerHTML; });
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
  var link = function (e, dest) { return '/out/ep-' + e[0] + '-' + dest + tail; };
  var icon = function (e, dest, label) {
    return '<a class="platform-icon" target="_blank" rel="noopener" href="' + link(e, dest) + '" title="' + label + '" aria-label="' + esc(e[1]) + ' on ' + label + '">' + icons[dest] + '</a>';
  };
  // The name and credential are on the lines above: a title does not say them again.
  var titleOf = function (e) {
    for (var i = 1; i < 3; i++) if (e[i] && e[3].indexOf(e[i] + ': ') === 0) return e[3].slice(e[i].length + 2);
    return e[3];
  };
  var row = function (e) {
    return '<li class="finder-row"><a class="row-link" target="_blank" rel="noopener" href="' + link(e, 'yt') + '" aria-label="' + esc(e[1] + ': ' + e[3]) + '"></a>'
      + '<img src="https://i.ytimg.com/vi/' + e[5] + '/mqdefault.jpg" alt="" width="96" height="54" loading="lazy" decoding="async"/>'
      + '<span class="finder-text"><span class="finder-guest">' + esc(e[1]) + '</span>' + (e[2] ? '<span class="finder-credential">' + esc(e[2]) + '</span>' : '') + '<span class="finder-title">' + esc(titleOf(e)) + '</span></span>'
      + '<span class="platform-icons">' + icon(e, 'yt', 'YouTube') + icon(e, 'sp', 'Spotify') + icon(e, 'ap', 'Apple Podcasts') + '</span></li>';
  };
  var shown = null;
  var draw = function () {
    var on = Boolean(input.value.trim()), results = on ? search(input.value) : [];
    var html = !on ? '' : results.length ? results.map(row).join('') : '<li class="finder-none">No episode matches that. <a target="_blank" rel="noopener" href="/out/pod-youtube' + tail + '">See them all on YouTube</a></li>';
    box.classList.toggle('finder-on', on);
    if (html !== shown) { list.innerHTML = html; shown = html; }
  };
  input.addEventListener('input', draw);
  input.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') { input.value = ''; draw(); }
  });
  box.querySelector('form').addEventListener('submit', function (event) {
    event.preventDefault();
    var first = list.querySelector('.finder-row .row-link');
    if (first && !phone) first.click(); else input.blur();
  });
  // A phone's keyboard covers half the screen: while the box is in use there,
  // it is the top of the page (globals.css .finder-open, .tile-open), so results show above
  // the keyboard. The rows below stay under it until something is typed.
  var phone = matchMedia('(pointer: coarse)').matches;
  // In the podcast's tile (YouTube's visitors) the box is further down: what is
  // above the tile goes too, and the page returns to where it was afterwards.
  var tile = box.classList.contains('finder-tile'), page = tile ? box.parentNode.parentNode : box.parentNode, name = tile ? 'tile-open' : 'finder-open', from = 0;
  var place = function () {
    var open = phone && (document.activeElement === input || Boolean(input.value.trim()));
    if (page.classList.contains(name) === open) return;
    if (open) from = scrollY;
    page.classList.toggle(name, open);
    if (open) scrollTo(0, 0); else if (tile) scrollTo(0, from);
  };
  input.addEventListener('focus', place);
  // Later, so a tap on the clear button or a result lands before the page moves.
  input.addEventListener('blur', function () { setTimeout(place, 150); });
  // A link can open with the search filled in: /?q=cerf
  var asked = new URLSearchParams(location.search).get('q');
  if (asked && !input.value) input.value = asked.slice(0, 80);
  draw(); place();
  // Not in the tile: those visitors came to read, and a space should scroll.
  if (matchMedia('(pointer: fine)').matches && !tile) input.focus({ preventScroll: true });
})(typeof globalThis === 'undefined' ? window : globalThis);
