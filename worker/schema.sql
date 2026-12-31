-- The event log: one row per short-link redirect, page view or page click.
-- No IP address, no user-agent string, nothing that identifies a person.
CREATE TABLE IF NOT EXISTS events (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  ts        INTEGER NOT NULL,           -- ms since epoch, UTC
  kind      TEXT NOT NULL,              -- 'go' (short link), 'view' (page), 'click' (page button), 'link' (/newsletter, /zuck),
                                        -- 'page' (what happened on a view, client/seen.js; the last row of a view_id is the whole visit)
  path      TEXT,                       -- request path without query
  code      TEXT,                       -- short link code, or site:<key> for one of the page's own links
  episode   TEXT,                       -- E079
  dest      TEXT,                       -- yt | sp | ap | tr | other | missing
  platform  TEXT,                       -- where the visitor came from
  post      TEXT,
  view_id   TEXT,                       -- ties a click to its page view
  country   TEXT,
  device    TEXT,                       -- ios | android | desktop | other
  ref_host  TEXT,                       -- hostname of Referer only
  bot       INTEGER NOT NULL DEFAULT 0, -- 0 human, 1 crawler/preview, 2 our own checks
  data      TEXT                        -- JSON. view: { design, inapp, source, medium, content }; page: worker/seen.js
);
CREATE INDEX IF NOT EXISTS events_ts ON events (ts);
CREATE INDEX IF NOT EXISTS events_code ON events (code, ts);
CREATE INDEX IF NOT EXISTS events_view ON events (view_id);
