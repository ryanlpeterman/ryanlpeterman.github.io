// Who is asking: 0 a person, 1 a crawler or link previewer, 2 our own check.
//
// In-app browsers are people. Their user agents carry the app's name
// (Instagram, FBAN/FBAV, LinkedInApp, musical_ly, BytedanceWebview,
// "Twitter for iPhone"), none of which the pattern below matches; LinkedInBot,
// Twitterbot and facebookexternalhit are the same companies' crawlers and do.
// Telegram's crawler is TelegramBot; its Android app adds "Telegram-Android/…"
// (core.telegram.org/bots/webapps).
const BOT = /bot|crawler|spider|preview|facebookexternalhit|whatsapp|cardyb|embedly|iframely|mastodon|curl|wget|python|go-http|headless|lighthouse|monitor/i;

export function botClass({ method = 'GET', userAgent = '', linkCheck = '' } = {}) {
  if (linkCheck === '1') return 2;
  if (String(method).toUpperCase() === 'HEAD') return 1;
  const ua = String(userAgent || '').trim();
  if (!ua) return 1;
  return BOT.test(ua) ? 1 : 0;
}

export function botClassOf(request) {
  return botClass({ method: request.method, userAgent: request.headers.get('user-agent') || '', linkCheck: request.headers.get('x-link-check') || '' });
}
