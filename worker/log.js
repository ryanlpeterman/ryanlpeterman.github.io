// One row in the event log. Called inside ctx.waitUntil, after the response
// is on its way: it never throws, because a click that cannot be counted must
// still arrive. The preview Worker (PREVIEW = "1", no DB binding) writes
// nothing.
import { isPreview } from './data.js';

export const COLUMNS = ['ts', 'kind', 'path', 'code', 'episode', 'dest', 'platform', 'post', 'view_id', 'country', 'device', 'ref_host', 'bot', 'data'];

export async function logEvent(env, event) {
  if (isPreview(env) || !env.DB) return;
  try {
    const row = { ts: Date.now(), bot: 0, ...event };
    await env.DB.prepare(`INSERT INTO events (${COLUMNS.join(', ')}) VALUES (${COLUMNS.map(() => '?').join(', ')})`)
      .bind(...COLUMNS.map((c) => (row[c] === undefined || row[c] === '' ? null : row[c])))
      .run();
  } catch (error) {
    console.error('event not logged:', error && error.message);
  }
}
