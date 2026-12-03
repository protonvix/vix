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

async function serve(context, opts) {
  const root = (opts && opts.root) || docroot();
  const missing = [];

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
    return route.fulfill({
      status: 200,
      contentType: TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream',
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
