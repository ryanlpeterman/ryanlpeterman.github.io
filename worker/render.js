// The page, as one HTML string: no React; the only client-side JavaScript is
// the episode search's (worker/finder.js) and the visit's (client/seen.js). static/globals.css, put inside the page by scripts/styles.mjs, draws it: three
// text sizes, no glow, nothing that moves (Ryan, 2026-12-25). The page he
// approved is worker/test/fixtures/page-main.html. Every outbound link goes through
// the Worker: /out/<key> for the page's own links (worker/site.js), /go/<code>
// for the latest episode, each carrying the view's id and platform so a click
// joins its view.
import { episodeCard, finder, finderScripts } from './finder.js';
import { SEEN_CLIENT } from './seen-client.js';
import { ICONS } from './icons.js';
import { FILES, STYLES } from './styles.js';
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
    + (noindex ? '' : `<link rel="preload" as="image" type="image/avif" href="${FILES.photo}" fetchpriority="high"/>`)
    + `<link rel="preload" as="font" type="font/woff2" href="${FILES.text}" crossorigin="anonymous"/>`
    + `<style>${STYLES}</style>`
    + (noindex ? '<meta name="robots" content="noindex"/>' : '')
    + '<meta name="theme-color" content="#0f0e0d"/>'
    + '<link rel="icon" href="/favicon.ico" sizes="32x32 64x64"/>'
    + '<link rel="icon" type="image/png" href="/favicon.png"/>'
    + `<title>${escapeHtml(META.title)}</title>`
    + `<meta name="description" content="${escapeHtml(META.description)}"/>`
    // What a link to the page shows when it is shared.
    + (noindex ? '' : (
      '<meta property="og:type" content="website"/><meta property="og:url" content="https://www.ryanlpeterman.dev/"/>'
      + `<meta property="og:title" content="${escapeHtml(META.title)}"/><meta property="og:description" content="${escapeHtml(META.description)}"/>`
      + '<meta property="og:image" content="https://www.ryanlpeterman.dev/share.png"/><meta property="og:image:width" content="1200"/><meta property="og:image:height" content="628"/>'
      + '<meta property="og:image:alt" content="Every episode, searchable"/><meta name="twitter:card" content="summary_large_image"/>'
    ));
}

const document = (headHtml, bodyHtml) => `<!DOCTYPE html><html lang="en"><head>${headHtml}</head><body>${bodyHtml}</body></html>`;

function socialRow(view) {
  const links = SOCIALS.map((s) => ext(
    outHref(s.key, view),
    ` title="${escapeHtml(s.label)}" aria-label="${escapeHtml(s.label)}"`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" aria-hidden="true">${s.icon}</svg>`
  )).join('');
  return `<div class="social-row">${links}</div>`;
}

// `search`: the episode search, as the last part of the podcast's tile.
function rows(view, latest, search = '') {
  const html = ROWS.map((row, i) => {
    const icons = row.platforms.map((p) => ext(
      outHref(p.key, view),
      ` title="${escapeHtml(p.label)}" aria-label="${escapeHtml(`${row.title} on ${p.label}`)}" class="platform-icon" style="color:${p.color}"`,
      `<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">${p.icon}</svg>`
    )).join('');
    return `<div class="link-button">`
      + ext(outHref(row.rowKey, view), ' class="row-link" aria-hidden="true" tabindex="-1"', '')
      + `<span class="link-body"><span class="link-title">${escapeHtml(row.title)}</span><span class="link-sub">${escapeHtml(row.sub)}</span></span>`
      + `<span class="platform-icons">${icons}</span>`
      + '</div>'
      + (i === 0 && latest ? card(latest, view) : '')
      + (i === 0 ? search : '');
  }).join('');
  return `<div class="links">${html}</div>`;
}

function about(view) {
  const items = ABOUT.map((pieces) => '<li>' + pieces.map((piece) => (
    typeof piece === 'string' ? escapeHtml(piece) : ext(outHref(piece.key, view), '', escapeHtml(piece.text))
  )).join('') + '</li>').join('');
  return `<div><h2 class="section-label">About me</h2><ul class="about-list">${items}</ul></div>`;
}

function posts(view) {
  const items = POSTS.map((post) => {
    let html = `<li>${ext(outHref(post.key, view), ' class="post-link"', escapeHtml(post.title))}<span class="post-year">${post.year}</span>`;
    if (post.credibility) {
      const zuck = post.credibility.zuck.map((c, i) => `<span>${i > 0 ? ', ' : ''}${ext(outHref(c.key, view), '', escapeHtml(c.label))}</span>`).join('');
      const outlets = post.credibility.outlets.map((o, i) => `<span>${i > 0 ? ', ' : ''}${ext(outHref(o.key, view), '', `ex${i + 1}`)}</span>`).join('');
      html += `<div class="credibility">as seen on: ${zuck} and several news outlets (${outlets})</div>`;
    }
    return html + '</li>';
  }).join('');
  return `<div><h2 class="section-label">Posts</h2><ul class="post-links">${items}</ul></div>`;
}

// The picture comes through this Worker (worker/thumb.js), 320 pixels wide: no
// second connection, and a tenth of YouTube's full size.
// The latest episode, for every visitor: guest and credential under the podcast's row,
// which already has the platform icons. `latest` has been checked
// (worker/data.js); the line opens YouTube, or the first app with a code.
export function thumbnailOf(latest) {
  const id = /\/vi\/([^/]+)\//.exec(latest.thumbnail || '');
  return `/thumb/${id ? id[1] : latest.youtubeId}.jpg`;
}

function card(latest, view) {
  const code = latest.codes.yt || latest.codes.sp || latest.codes.ap;
  return '<section class="episode-card" aria-label="Latest episode">'
    + ext(goHref(code, view), ' class="episode-link"',
      `<img src="${escapeHtml(thumbnailOf(latest))}" alt="" width="112" height="63" loading="eager" decoding="async"/>`
      + '<span class="episode-body">'
      + `<span class="episode-guest">Latest episode: <span>${escapeHtml(latest.guest)}</span></span>`
      + (latest.credential ? `<span class="episode-credential">${escapeHtml(latest.credential)}</span>` : '')
      + '</span>')
    + '</section>';
}

// What a visitor most likely came for. A platform never says which clip they
// saw, so its visitors get the newest episode and the three most watched there
// now, in place of the latest episode's card. LinkedIn, where no clips go, and
// those who do not say where they came from get what is watched everywhere.
const HEADINGS = { ig: 'Full episodes from my reels', fb: 'Full episodes from my reels', th: 'Full episodes from my clips', tt: 'Full episodes from my clips', x: 'Full episodes from my clips' };
const SHOWN = 4;
function trendingRow(view, { latest, episodes, trending }) {
  if (!trending) return '';
  const newest = latest && latest.episode ? latest.episode.toLowerCase() : null;
  const own = HEADINGS[view.platform] && trending[view.platform];
  const cards = (own || trending.general).filter((key) => key !== newest).map((key) => episodeCard(key, episodes)).filter(Boolean).slice(0, SHOWN - (newest ? 1 : 0));
  const first = newest && episodeCard(newest, episodes);
  if (first) cards.splice(Math.max(0, Math.min((own || trending.general).indexOf(newest), cards.length)), 0, first);
  if (cards.length < SHOWN) return '';
  return `<section class="reels" aria-labelledby="reels-label"><h2 id="reels-label" class="reels-label">${own ? HEADINGS[view.platform] : 'Popular episodes right now'}</h2><div class="reels-row">`
    + cards.map((c) => ext(outHref(`reel-${c.key}`, view), '',
      `<img src="/thumb/${c.youtubeId}.jpg" alt="" width="320" height="180" decoding="async"/><span>${escapeHtml(c.guest)}</span>`
      + (c.credential ? `<span class="reel-credential">${escapeHtml(c.credential)}</span>` : ''))).join('')
    + '</div></section>';
}

// From YouTube people come to read about Ryan and what he makes (Ryan,
// 2027-01-01): About me, his three things with the search in the podcast's
// tile, his posts.
const aboutFirst = (view) => view.platform === 'yt';

// The page in two pieces, so the first can be on its way while the site's data
// is read: everything above the episodes, then the rest. The scripts come
// last, after all there is to see.
// view: { viewId, platform }; latest: checked site data's latest, or null.
export function pageTop({ view }) {
  return `<!DOCTYPE html><html lang="en"><head>${head()}</head><body><main class="page">`
    + `<div><picture><source type="image/avif" srcSet="${FILES.photo}"/><source type="image/webp" srcSet="${FILES.avatar}"/><img class="avatar" src="/avatar.png" alt="Ryan Peterman" width="92" height="92"/></picture></div>`
    + `<h1 class="profile-name">${escapeHtml(PROFILE.name)}</h1>`
    + `<p class="profile-bio">${PROFILE.bio.map(escapeHtml).join('<br/>')}</p>`
    + socialRow(view)
    + (aboutFirst(view) ? about(view) : '');
}

export function pageRest({ view, ...site }) {
  const row = aboutFirst(view) ? '' : trendingRow(view, site);
  return (aboutFirst(view)
    ? rows(view, site.latest, finder(view, { tile: true })) + posts(view)
    : row + finder(view) + rows(view, row ? null : site.latest) + about(view) + posts(view))
    + '</main>'
    + `<script data-view="${escapeHtml(view.viewId)}">${SEEN_CLIENT}</script>`
    + finderScripts(site.episodes)
    + '</body></html>';
}

export const renderPage = (page) => pageTop(page) + pageRest(page);

export function renderNotFound() {
  return document(
    head({ noindex: true }),
    '<div style="display:flex;min-height:40vh;align-items:center;justify-content:center;flex-direction:column;gap:8px"><h2>404: This page could not be found.</h2><a href="/" style="text-decoration:underline">Go home</a></div>'
  );
}
