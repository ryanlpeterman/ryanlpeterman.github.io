// What happened on the page, sent to /seen (worker/seen.js): once when a person
// first sees it, once at the first search, and each time the page is put away.
// Every message holds the visit so far, so the last one is the whole visit.
// What is typed in the search is never sent. Put inside the page by
// scripts/build-finder.mjs (worker/seen-client.js, generated).
(function () {
  'use strict';
  var view = document.currentScript && document.currentScript.getAttribute('data-view');
  if (!view || !navigator.sendBeacon) return;
  var now = function () { return performance.now(); };
  var shownAt = null, visible = 0, sent = 0, scrolled = 0, searched = 0, nomatch = 0, clicks = 0, clickedAt = null, left = 0, back = 0, told = 0, timer = null;
  var input = document.getElementById('finder-input'), list = document.getElementById('finder-results');
  var time = function () { return Math.round(visible + (shownAt === null ? 0 : now() - shownAt)); };
  var depth = function () {
    var all = document.documentElement.scrollHeight;
    scrolled = Math.max(scrolled, all ? Math.min(100, Math.round(100 * (scrollY + innerHeight) / all)) : 0);
  };
  var missed = function () { if (searched && input.value.trim().length > 2 && list && list.querySelector('.finder-none')) nomatch = 1; };
  // From the tap to the first thing drawn, the connection included; 0 when the browser does not say.
  var painted = function () { var p = performance.getEntriesByName ? performance.getEntriesByName('first-contentful-paint')[0] : null; return p ? Math.round(p.startTime) : 0; };
  var send = function (step) {
    if (sent >= 12) return;
    sent += 1;
    told = clicks;
    navigator.sendBeacon('/seen', JSON.stringify({ v: view, step: step, n: sent, ms: time(), paint: painted(), scroll: scrolled, searched: searched, nomatch: nomatch, clicks: clicks, left: left, back: back, auto: navigator.webdriver ? 1 : 0 }));
  };
  var show = function () {
    if (shownAt !== null) return;
    shownAt = now();
    if (!sent) { depth(); send('open'); } else if (left) back = 1;
  };
  var hide = function () {
    // Already away: only a click since then is news.
    if (shownAt === null && told === clicks) return;
    // Put away within five seconds of a click: the link took them somewhere.
    if (clickedAt !== null && now() - clickedAt < 5000) left = 1;
    if (shownAt !== null) visible += now() - shownAt;
    shownAt = null;
    missed();
    send('away');
  };
  var click = function (event) {
    var a = event.button !== 2 && event.target.closest && event.target.closest('a[href^="/out/"],a[href^="/go/"]');
    if (a) { clicks += 1; clickedAt = now(); }
  };
  document.addEventListener('click', click, true);
  document.addEventListener('auxclick', click, true);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') hide(); else show(); });
  addEventListener('pagehide', hide);
  addEventListener('pageshow', function () { if (document.visibilityState !== 'hidden') show(); });
  addEventListener('scroll', depth, { passive: true });
  if (input) input.addEventListener('input', function () {
    if (!input.value.trim()) return;
    if (!searched) { searched = 1; send('search'); }
    clearTimeout(timer);
    timer = setTimeout(missed, 800);
  });
  if (document.visibilityState !== 'hidden') show();
})();
