// The page, as one HTML string: no React; the only client-side JavaScript is
// the episode search's (worker/finder.js). The
// markup below the latest-episode card is the Next.js page's (app/page.js,
// app/layout.js) as it was built, element for element, so the same CSS
// (static/globals.css) draws the same page. Every outbound link goes through
// the Worker: /out/<key> for the page's own links (worker/site.js), /go/<code>
// for the card's buttons, each carrying the view's id and platform so a click
// joins its view.
import { finder } from './finder.js';
import { ICONS } from './icons.js';
import { ABOUT, META, POSTS, PROFILE, ROWS, SOCIALS } from './site.js';

export function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

const query = (view) => `?v=${encodeURIComponent(view.viewId)}&amp;s=${encodeURIComponent(view.platform)}`;
const outHref = (key, view) => `/out/${key}${query(view)}`;
const goHref = (code, view) => `/go/${code}${query(view)}`;
const ext = (href, attrs, inner) => `<a href="${href}" target="_blank" rel="noopener"${attrs}>${inner}</a>`;

function head({ noindex = false } = {}) {
  return '<meta charSet="utf-8"/>'
    + '<meta name="viewport" content="width=device-width, initial-scale=1"/>'
    + (noindex ? '' : '<link rel="preload" as="image" href="/avatar.png"/>')
    + '<link rel="stylesheet" href="/globals.css"/>'
    + (noindex ? '<meta name="robots" content="noindex"/>' : '')
    + '<meta name="theme-color" content="#0f0e0d"/>'
    + '<link rel="icon" href="/favicon.ico" sizes="32x32 64x64"/>'
    + '<link rel="icon" type="image/png" href="/favicon.png"/>'
    + '<link rel="preconnect" href="https://fonts.googleapis.com"/>'
    + '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="anonymous"/>'
    + `<title>${escapeHtml(META.title)}</title>`
    + `<meta name="description" content="${escapeHtml(META.description)}"/>`
    // What a link to the page shows when it is shared.
    + (noindex ? '' : (
      '<meta property="og:type" content="website"/><meta property="og:url" content="https://www.ryanlpeterman.dev/"/>'
      + `<meta property="og:title" content="${escapeHtml(META.title)}"/><meta property="og:description" content="${escapeHtml(META.description)}"/>`
      + '<meta property="og:image" content="https://www.ryanlpeterman.dev/avatar.png"/><meta property="og:image:width" content="512"/><meta property="og:image:height" content="512"/>'
      + '<meta name="twitter:card" content="summary"/>'
    ))
    + '<link href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&amp;family=Schibsted+Grotesk:ital,wght@0,400..900;1,400..900&amp;display=swap" rel="stylesheet"/>';
}

const document = (headHtml, bodyHtml) => `<!DOCTYPE html><html lang="en"><head>${headHtml}</head><body>${bodyHtml}</body></html>`;

function socialRow(view) {
  const links = SOCIALS.map((s) => ext(
    outHref(s.key, view),
    ` title="${escapeHtml(s.label)}" aria-label="${escapeHtml(s.label)}"`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">${s.icon}</svg>`
  )).join('');
  return `<div class="social-row rise" style="animation-delay:180ms">${links}</div>`;
}

function rows(view) {
  const html = ROWS.map((row, i) => {
    const index = String(i + 1).padStart(2, '0');
    const icons = row.platforms.map((p) => ext(
      outHref(p.key, view),
      ` title="${escapeHtml(p.label)}" aria-label="${escapeHtml(`${row.title} on ${p.label}`)}" class="platform-icon" style="color:${p.color}"`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p.icon}</svg>`
    )).join('');
    return `<div class="link-button rise" style="animation-delay:${240 + i * 70}ms">`
      + ext(outHref(row.rowKey, view), ' class="row-link" aria-hidden="true" tabindex="-1"', '')
      + `<span class="link-index">${index}</span>`
      + `<span class="link-body"><span class="link-title">${escapeHtml(row.title)}</span><span class="link-sub">${escapeHtml(row.sub)}</span></span>`
      + `<span class="platform-icons">${icons}</span>`
      + '</div>';
  }).join('');
  return `<div class="links">${html}</div>`;
}

function about(view) {
  const items = ABOUT.map((pieces) => '<li>' + pieces.map((piece) => (
    typeof piece === 'string' ? escapeHtml(piece) : ext(outHref(piece.key, view), '', escapeHtml(piece.text))
  )).join('') + '</li>').join('');
  return `<div class="rise" style="animation-delay:580ms"><h2 class="section-label">About me</h2><ul class="about-list">${items}</ul></div>`;
}

function posts(view) {
  const items = POSTS.map((post) => {
    let html = `<li><span class="post-year">${post.year}</span>${ext(outHref(post.key, view), '', escapeHtml(post.title))}`;
    if (post.credibility) {
      const zuck = post.credibility.zuck.map((c, i) => `<span>${i > 0 ? ', ' : ''}${ext(outHref(c.key, view), '', escapeHtml(c.label))}</span>`).join('');
      const outlets = post.credibility.outlets.map((o, i) => `<span>${i > 0 ? ', ' : ''}${ext(outHref(o.key, view), '', `ex${i + 1}`)}</span>`).join('');
      html += `<div class="credibility">as seen on: ${zuck} and several news outlets (${outlets})</div>`;
    }
    return html + '</li>';
  }).join('');
  return `<div class="rise" style="animation-delay:640ms"><h2 class="section-label section-label-tight">Posts</h2><ul class="post-links">${items}</ul></div>`;
}

// The latest episode, for every visitor. `latest` has already been checked
// (worker/data.js); a button whose code is missing is left out.
const CARD_BUTTONS = [
  { dest: 'yt', label: 'YouTube', color: '#ff0000', icon: ICONS.youtube },
  { dest: 'sp', label: 'Spotify', color: '#1db954', icon: ICONS.spotify },
  { dest: 'ap', label: 'Apple Podcasts', color: '#a970ff', icon: ICONS.apple }
];

export function thumbnailOf(latest) {
  return latest.thumbnail || `https://i.ytimg.com/vi/${latest.youtubeId}/hqdefault.jpg`;
}

function card(latest, view) {
  const buttons = CARD_BUTTONS.filter((b) => latest.codes[b.dest]).map((b) => ext(
    goHref(latest.codes[b.dest], view),
    ' class="episode-button"',
    `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style="color:${b.color}">${b.icon}</svg><span>${b.label}</span>`
  )).join('');
  const thumbCode = latest.codes.yt || latest.codes.sp || latest.codes.ap;
  const img = `<img src="${escapeHtml(thumbnailOf(latest))}" alt="" width="480" height="270" loading="eager" decoding="async"/>`;
  return '<section class="episode-card rise" style="animation-delay:210ms" aria-label="Latest episode">'
    + ext(goHref(thumbCode, view), ' class="episode-thumb" aria-hidden="true" tabindex="-1"', img)
    + '<div class="episode-body">'
    + '<span class="episode-eyebrow">Latest episode</span>'
    + `<span class="episode-guest">${escapeHtml(latest.guest)}</span>`
    + (latest.credential ? `<span class="episode-credential">${escapeHtml(latest.credential)}</span>` : '')
    + `<span class="episode-title">${escapeHtml(latest.title)}</span>`
    + '</div>'
    + `<div class="episode-buttons">${buttons}</div>`
    + '</section>';
}

// view: { viewId, platform }; latest: checked site data's latest, or null.
export function renderPage({ view, latest = null }) {
  const main = '<main class="page">'
    + '<div class="rise" style="animation-delay:0ms"><img class="avatar" src="/avatar.png" alt="Ryan Peterman" width="92" height="92"/></div>'
    + `<h1 class="profile-name rise" style="animation-delay:60ms">${escapeHtml(PROFILE.name)}</h1>`
    + `<p class="profile-bio rise" style="animation-delay:120ms">${PROFILE.bio.map(escapeHtml).join('<br/>')}</p>`
    + socialRow(view)
    + finder(view)
    + (latest ? card(latest, view) : '')
    + rows(view)
    + about(view)
    + posts(view)
    + '</main>';
  return document(head(), main);
}

export function renderNotFound() {
  return document(
    head({ noindex: true }),
    '<div style="display:flex;min-height:40vh;align-items:center;justify-content:center;flex-direction:column;gap:8px"><h2>404: This page could not be found.</h2><a href="/" style="text-decoration:underline">Go home</a></div>'
  );
}
