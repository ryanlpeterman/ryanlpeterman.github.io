# ryanlpeterman.dev

Personal link-in-bio site, served by one Cloudflare Worker
(`ryanlpeterman-dev`) on `www.ryanlpeterman.dev/*` and `ryanlpeterman.dev/*`.
The Worker renders the page itself (no React; the only client-side
JavaScript is the episode search and the visit's report),
answers the `/go/<code>` short links, and logs page views and clicks to D1.
Plan and history: podcast-production `docs/LINK_ATTRIBUTION_PLAN.md` and
`links/MIGRATION_LOG.md`.

## Develop

- `npm test` — the Worker's tests (`node --test`, no dependencies)
- `npm run dev` — `wrangler dev --local` at `http://localhost:8799` (local KV
  and D1 only)
- `npm run build` — bundle the Worker without uploading (`wrangler deploy
  --dry-run`)

## Deploy

From Ryan's Mac Studio:

- `npm run deploy:preview` — build, test, then deploy the same code as a
  separate Worker, `ryanlpeterman-dev-preview`, at
  `https://ryanlpeterman-dev-preview.ryanlpeterman-dev.workers.dev`
  (`wrangler.preview.jsonc`: no routes, no D1, `PREVIEW = "1"`; it reads KV
  `site:data:preview` and writes nothing).
- `npm run deploy` — build, test, then `wrangler deploy` the live Worker
  (`wrangler.jsonc`, with its two routes).

Both run `scripts/deploy.sh`, which reads the Cloudflare token and account id
from `~/.config/secrets/cloudflare/` at run time and never prints them. Undo a
live deploy with `wrangler rollback` (same environment variables).

Pushing to GitHub is source control only; it deploys nothing to Cloudflare.
GitHub Pages has served nothing on the domain since 2026-12-20: the DNS
records are Cloudflare placeholders (`AAAA 100::`, proxied) and the Worker
answers everything. Its last deployment still exists and only sends
`ryanlpeterman.github.io` to the domain; it can be unpublished in the
repository's Settings → Pages.

## Structure

- `worker/index.js` — routing: `/go/*`, the apex 301 to `www`, `/`, `/out/*`,
  static files, the 404 page
- `worker/render.js` — the page and the 404 page as HTML strings
- `worker/site.js` — the page's content (rows, socials, About me, posts) and
  `OUT`, the table of its outbound links by key
- `worker/icons.js` — the SVG icons
- `worker/finder.js` — the episode search box and the addresses behind its
  results (`/out/ep-<episode>-<yt|sp|ap>`); `worker/catalog.js` is every
  published episode with its search words, `client/finder.js` the matching and
  drawing in the browser, put inside the page by `scripts/build-finder.mjs`
  (`worker/finder-client.js`, generated). `/?q=cerf` opens with it filled in.
  The catalog is a fixed list through E080; every later episode joins the
  search by itself from `site:data` (`latest`, `next` once it is out, and
  `episodes`, the ones before them).
- `site:trending` in KV (written daily by podcast-production's `site-trending` job): the episodes
  gaining the most views per platform. `worker/render.js` shows a visitor four of them, the newest
  always included: their platform's (ig, fb, th, x, tt), or `general` for LinkedIn and everyone
  else. Visitors from YouTube get About me, the three rows (the search inside the podcast's) and the posts instead.
- `worker/data.js` — the latest episode and the search's new episodes from KV `site:data`
  (published by the Studio), cached a minute; the scheduled next episode's
  card takes over at its go-live time
- `worker/page.js` — `/` (one `view` row per render, with a fresh view id)
  and `/out/<key>` (302, one `click` row joined to the view); `/newsletter`
  (302 to `SUBSTACK` in `worker/site.js`, one `link` row): the address in
  profiles, video descriptions and show notes, so a move of the Substack is
  one line here; `/zuck` (`ZUCK_POST` there): a LinkedIn post, behind a card in
  Ryan's LinkedIn Featured section, which takes no link to LinkedIn's own posts.
  People get a 302, link previewers a card with the title and `static/zuck.png`
- `client/seen.js` — what happened on a page view: shown, searched, a search with
  no match, how long it was on screen, how long it took to appear, how far it was scrolled, links clicked,
  whether the page went away after a click, and whether the visitor came back.
  `worker/seen.js` (`POST /seen`) logs each message as a `page` row joined to
  its view; the last one is the whole visit. What is typed is never sent. Read it
  with podcast-production's `npm run pp -- links page`
- `worker/styles.js` — `static/globals.css` and the fonts as one string inside the
  page, and the names of the files in `static/f/` (generated, `scripts/styles.mjs`)
- `worker/thumb.js` — `/thumb/<video>.jpg`, the card's picture at 320 by 180
- `worker/design.js` — a short name for the page as it looks now, logged with
  each view. The build makes it from the page and `globals.css`, so every
  redesign can be compared with the one before; a new episode does not change it
- `worker/go.js` — `/go/<code>` short links (KV `go:<code>`); link previewers
  get a card with the episode's title and thumbnail (KV `og:<E###>`).
  `/go/spotify-yt`, `/go/apple-yt`, `/go/keyboard-yt` are the YouTube channel's
  links (`PROFILE_LINKS` in `worker/site.js`, not in KV; one `link` row each).
  Another profile uses the same names with its own ending (`-ig`, `-li`, …)
- `worker/bot.js`, `worker/platform.js`, `worker/log.js`, `worker/schema.sql`
  — the bot rule, where a visitor came from, the D1 insert, the table
- `worker/test/` — tests; `fixtures/page-main.html` is the page Ryan approved,
  and any other page fails (`UPDATE_PAGE=1 npm test` writes it again after a
  change he approved). The `old-*` fixtures are the last Next.js build, for its
  links, icons, head and 404 page
- `static/` — `globals.css` (all styling, design tokens in `:root`), avatar,
  `share.png` (1200×628, the picture a shared link to the page shows), `zuck.png`
  (1200×628, a screenshot of Zuck's Instagram post taken 2026-12-24), favicons, robots.txt, sitemap.xml
- No cookies, no IP addresses, no user-agent strings are stored.

## Speed

Measured 2027-01-01 on a slow 4G line: the page appears at 0.7 s and is complete
at 1.0 s (1.8 s and 2.8 s before). What keeps it there:

- Nothing has to arrive before the page is drawn: styles and the name's font are in
  the HTML, every other file is the page's own, and the scripts come last.
- The top of the page is sent before the site's data is read (`worker/page.js`).
- Files in `static/f/` are kept for a year (`static/_headers`): a changed file
  needs a new name, the first 8 characters of its sha256.
- The photo is `static/avatar.png` at 276 pixels (three times its size on the page):
  `avifenc -q 70` and `cwebp -q 90`. The PNG stays for browsers without either.
- Fonts, from Google's Latin files with fonttools: `text` is Schibsted Grotesk, weights
  400 to 600, plain English characters; `latin` and `ext` are fetched only when a
  character needs them. `client/name.woff2` is Instrument Serif Italic with the
  letters of "Ryan Peterman" only: **another name needs a new file** (a test says so).
- Tried, no gain: the search's list in a file of its own; stronger compression.
- Cloudflare's 0-RTT is on for the domain (Speed > Settings, "0-RTT Connection
  Resumption"): a returning browser asks for the page while it reconnects, which saves
  one trip to the server. Seen working in Chrome, Instagram's tags included; not seen in
  iPhone Safari. Copies of such a request get through, so a GET here must never do more
  than answer and log, and its row in `events` has `early: 1` in `data`.
