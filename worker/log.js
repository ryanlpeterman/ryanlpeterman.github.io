// One row in the event log. Called inside ctx.waitUntil, after the response
// is on its way: it never throws, because a click that cannot be counted must
// still arrive. The preview Worker (PREVIEW = "1", no DB binding) writes
// nothing.
import { isPreview } from './data.js';

export const COLUMNS = ['ts', 'kind', 'path', 'code', 'episode', 'dest', 'platform', 'post', 'view_id', 'country', 'device', 'ref_host', 'bot', 'data'];

// A returning browser may send its request before the connection is ready
// (Cloudflare's 0-RTT, on since 2027-01-01). Such a request can be copied and
// sent again by someone on the line, and Cloudflare lets the copies through, so
// its row says `early`: that is where to look if a count seems too high.
const marked = (event, request) => (request.headers.get('early-data') === '1'
  ? { ...event, data: JSON.stringify({ ...JSON.parse(event.data || '{}'), early: 1 }) }
  : event);

export async function logEvent(env, event, request) {
  if (isPreview(env) || !env.DB) return;
  try {
    const row = { ts: Date.now(), bot: 0, ...marked(event, request) };
    await env.DB.prepare(`INSERT INTO events (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`)
      .bind(...COLUMNS.map((c) => (row[c] === undefined || row[c] === '' ? null : row[c])))
      .run();
  } catch (error) {
    console.error('event not logged:', error && error.message);
  }
}
