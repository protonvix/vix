/* Serve the built site to Playwright without an HTTP server.
 *
 * The tests used to need `python3 -m http.server 8791` running alongside
 * them. That is one more thing to remember, one more thing to leave running,
 * and in some environments it simply cannot be started — which meant the
 * tests quietly stopped being run at all.
 *
 * Instead, every request to the fake origin is fulfilled from disk by
 * Playwright itself. Nothing listens on a port. The page still sees ordinary
 * absolute URLs, so relative paths, /picker.js and the API calls all behave
 * the way they do in a browser.
 *
 * Serves dist/ when it exists, so the tests check what visitors would
 * actually be given, and falls back to the repository root.
 *
 *   const { serve, ORIGIN } = require('./serve.cjs');
 *   await serve(context);
 *   await page.goto(ORIGIN + '/index.html');
 */
const fs = require('fs');
const path = require('path');

const ORIGIN = 'http://vix.test';
const ROOT = path.join(__dirname, '..', '..');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
  '.mp4': 'video/mp4',
  '.vtt': 'text/vtt',
  '.xml': 'application/xml',
  '.txt': 'text/plain; charset=utf-8',
  '.pdf': 'application/pdf',
};

/* Where the site lives. dist/ is the real website; the repo root is the
   fallback so the tests still run before a build. */
function docroot() {
  const dist = path.join(ROOT, 'dist');
  return fs.existsSync(path.join(dist, 'index.html')) ? dist : ROOT;
}

function resolve(pathname, root) {
  // Strip the query, decode, and refuse to climb out of the docroot.
  let rel = decodeURIComponent(pathname.split('?')[0]).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) return null;
  try {
    if (fs.statSync(full).isDirectory()) return path.join(full, 'index.html');
  } catch (e) {}
  return full;
}

/* The API is Cloudflare Functions, which are not running here.
   /api/chat answers 503 on purpose: that is what a visitor gets when the AI
   key is unset or Claude is busy, and the built-in answers are exactly what
   these tests are checking. */
function api(route, pathname) {
  if (pathname.startsWith('/api/chat')) {
    return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"ai unavailable in test"}' });
  }
  if (pathname.startsWith('/api/')) {
    return route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true,"test":true}' });
  }
  return null;
}

/* Read dist/_headers the way Cloudflare Pages does, so a test can measure the
   headers a visitor is ACTUALLY served rather than the ones we believe we
   wrote. Without this the whole file is invisible to the suite: a
   Content-Security-Policy that blocks the site's own scripts looks identical
   to a correct one until somebody opens the site in a browser.
   Supports the subset Pages uses here: a path pattern at column 0, then
   indented "Name: value" lines. Later matching rules win, which is how
   /portal/* beats /*. */
function readHeaderRules(root) {
  let text;
  try { text = fs.readFileSync(path.join(root, '_headers'), 'utf8'); } catch (e) { return []; }
  const rules = [];
  let current = null;
  for (const raw of text.split('\n')) {
    if (!raw.trim() || raw.trim().startsWith('#')) continue;
    if (!/^\s/.test(raw)) { current = { pattern: raw.trim(), headers: {} }; rules.push(current); continue; }
    if (!current) continue;
    const i = raw.indexOf(':');
    if (i < 0) continue;
    current.headers[raw.slice(0, i).trim()] = raw.slice(i + 1).trim();
  }
  return rules;
}
function headersFor(rules, pathname) {
  const out = {};
  for (const r of rules) {
    /* upgrade-insecure-requests is stripped for the harness only. On the real
       site every URL is already https and the directive does nothing; here it
       rewrites http://vix.test to https://vix.test, which nothing serves, so
       every stylesheet and script on the page fails to load. That looks
       exactly like a broken policy and is not one. The directive's presence in
       the shipped file is asserted separately, in security.cjs. */
    const re = new RegExp('^' + r.pattern.split('*').map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('.*') + '$');
    if (!re.test(pathname)) continue;
    const h = Object.assign({}, r.headers);
    if (h['Content-Security-Policy'])
      h['Content-Security-Policy'] = h['Content-Security-Policy']
        .split(';').map((x) => x.trim()).filter((x) => x !== 'upgrade-insecure-requests').join('; ');
    Object.assign(out, h);
  }
  return out;
}

async function serve(context, opts) {
  const root = (opts && opts.root) || docroot();
  const missing = [];
  /* Opt-in, so every existing suite keeps the behaviour it was written for. */
  const rules = opts && opts.headers ? readHeaderRules(root) : [];

  await context.route(ORIGIN + '/**', async (route) => {
    const pathname = new URL(route.request().url()).pathname;

    const handled = api(route, pathname);
    if (handled) return handled;

    const file = resolve(pathname, root);
    if (!file) return route.fulfill({ status: 403, body: 'outside the docroot' });

    let body;
    try {
      body = fs.readFileSync(file);
    } catch (e) {
      missing.push(pathname);
      return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
    }
    const type = TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream';
    /* The content type goes INSIDE headers, not beside them: when Playwright is
       given a headers object it replaces the lot, and a .js served with no
       content type is refused outright by X-Content-Type-Options: nosniff.
       That looked exactly like the policy blocking the script, which is the
       wrong thing to go and fix. */
    return route.fulfill({
      status: 200,
      headers: Object.assign({ 'content-type': type }, rules.length ? headersFor(rules, pathname) : {}),
      body,
    });
  });

  /* Nothing outside the site is fetched during a test: a suite that depends
     on a CDN fails for reasons that have nothing to do with the code.
     
     But a CAMERA is not a test. Recording the tour with everything external
     aborted filmed the site with no icon font and no Geist - the headline
     fell back to whatever Chromium had locally, and the icon tiles came out
     as blank squares. Worse, it was not obvious: document.fonts.check()
     answers true when a fallback can draw the text, so the recording script
     reported the font as loaded. Anything that produces a picture for a
     person to look at passes { external: true } and gets the real fonts. */
  const EXTERNAL_OK = ['fonts.googleapis.com', 'fonts.gstatic.com', 'unpkg.com'];
  await context.route(/^https?:\/\/(?!vix\.test)/, (r) => {
    if (!(opts && opts.external)) return r.abort();
    const host = new URL(r.request().url()).hostname;
    return EXTERNAL_OK.includes(host) ? r.continue() : r.abort();
  });

  return { root, missing };
}

module.exports = { serve, ORIGIN, docroot };
