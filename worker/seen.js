// POST /seen: what client/seen.js says happened on one page view, logged as
// kind 'page' and joined to the view by its id. The answers are numbers and
// yes/no only: never what was typed, nothing that names a person. Anything
// else in the message is dropped.
import { botClassOf } from './bot.js';
import { logEvent } from './log.js';
import { deviceOf } from './platform.js';

const VIEW_ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const STEPS = ['open', 'search', 'away'];
const MAX_BODY = 1000;
const DAY_MS = 86400000;

const whole = (value, max) => (typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0);
const flag = (value) => (value === 1 ? 1 : 0);

export function readSeen(text) {
  let m;
  try { m = JSON.parse(text); } catch { return null; }
  if (!m || !VIEW_ID.test(String(m.v)) || !STEPS.includes(m.step)) return null;
  return {
    viewId: m.v,
    auto: flag(m.auto),
    data: { step: m.step, n: whole(m.n, 99), ms: whole(m.ms, DAY_MS), paint: whole(m.paint, DAY_MS), scroll: whole(m.scroll, 100), searched: flag(m.searched), nomatch: flag(m.nomatch), clicks: whole(m.clicks, 999), left: flag(m.left), back: flag(m.back) }
  };
}

export async function handleSeen(request, env, ctx) {
  const done = (status) => new Response(null, { status, headers: { 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return done(403);
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY) return done(413);
  const text = await request.text();
  const seen = text.length <= MAX_BODY ? readSeen(text) : null;
  if (!seen) return done(400);
  ctx.waitUntil(logEvent(env, {
    kind: 'page',
    path: '/',
    view_id: seen.viewId,
    country: (request.cf && request.cf.country) || null,
    device: deviceOf(request.headers.get('user-agent') || ''),
    // A browser driven by software says so itself.
    bot: botClassOf(request) || seen.auto,
    data: JSON.stringify(seen.data)
  }, request));
  return done(204);
}
