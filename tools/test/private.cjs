/* Checks that nothing private is reachable on the live site.
 *
 * There are two lists of what is private and they had drifted apart:
 *
 *   tools/publish.mjs  an ALLOWLIST. Names what goes into dist/.
 *   _redirects         a DENYLIST. Shuts off what must not be served.
 *
 * publish.mjs only protects anything if Cloudflare Pages is pointed at dist/.
 * It is not - Pages serves the repository root, which is why _redirects
 * exists and why its header says so. So the allowlist is the intention and
 * the denylist is the enforcement, and a new private directory added to one
 * and not the other is public.
 *
 * That is exactly what happened: media/tour/ went into publish.mjs's
 * PRIVATE_SUBDIRS and not into _redirects, and its pipeline source was live
 * on vixassist.com. This test is here so the next one is caught before it
 * ships rather than after.
 *
 *   node tools/test/private.cjs           check the repo against _redirects
 *   node tools/test/private.cjs --live    also fetch each path from the site
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const LIVE = process.argv.includes("--live");
const ORIGIN = "https://vixassist.com";

const read = p => fs.readFileSync(path.join(ROOT, p), "utf8");

/* ---- what _redirects shuts off ---------------------------------------- */
const rules = read("_redirects")
  .split("\n")
  .map(l => l.trim())
  .filter(l => l && !l.startsWith("#"))
  .map(l => l.split(/\s+/)[0]);

const blocked = p => {
  const s = "/" + p.replace(/^\/+/, "");
  return rules.some(r =>
    r.endsWith("/*") ? s === r.slice(0, -2) || s.startsWith(r.slice(0, -1)) : s === r);
};

/* ---- what publish.mjs considers private ------------------------------- */
const pub = read("tools/publish.mjs");
const listOf = name => {
  const m = pub.match(new RegExp(name + "\\s*=\\s*new Set\\(\\[([\\s\\S]*?)\\]\\)")) ||
            pub.match(new RegExp(name + "\\s*=\\s*\\[([\\s\\S]*?)\\]"));
  if (!m) throw new Error("could not read " + name + " out of tools/publish.mjs");
  return [...m[1].matchAll(/"([^"]+)"/g)].map(x => x[1]);
};
const KNOWN_PRIVATE = listOf("KNOWN_PRIVATE");
const PRIVATE_SUBDIRS = listOf("PRIVATE_SUBDIRS");

/* ---- check ------------------------------------------------------------ */
const fails = [];
const checked = [];

/* Everything publish.mjs leaves out of the website must be shut off by
   _redirects - unless git never ships it, in which case Pages never sees it. */
const tracked = new Set(
  require("child_process")
    .execSync("git ls-files", { cwd: ROOT, encoding: "utf8" })
    .split("\n").filter(Boolean));
const shipped = p =>
  tracked.has(p) || [...tracked].some(f => f.startsWith(p.replace(/\/$/, "") + "/"));

/* Directories Pages itself keeps private, so a _redirects rule would be
   noise. Each needs a reason that was CHECKED against the live site, not
   assumed - the whole point of this file is that assumptions about what is
   public were wrong. */
const PAGES_HANDLES = {
  functions: "Pages compiles functions/ and never serves it statically; " +
             "verified: /functions/api/[[path]].js returns the 404 page, not source",
};

for (const name of [...KNOWN_PRIVATE, ...PRIVATE_SUBDIRS]) {
  if (!fs.existsSync(path.join(ROOT, name))) continue;   // e.g. a stray wrangler.jsonc
  if (!shipped(name)) continue;                          // gitignored: Pages never gets it
  if (PAGES_HANDLES[name]) {
    console.log("  PASS " + name + "  (" + PAGES_HANDLES[name] + ")");
    continue;
  }
  checked.push(name);
  if (!blocked(name)) {
    fails.push(name + " is private to publish.mjs but has no _redirects rule, " +
               "so it is served from the repository root");
  }
}

for (const f of fails) console.log("  FAIL " + f);
for (const c of checked) if (!fails.some(f => f.startsWith(c))) console.log("  PASS " + c);

(async () => {
  if (LIVE) {
    console.log("\nfetching from " + ORIGIN + ":");
    for (const name of checked) {
      const p = name.endsWith("/") ? name : name + (fs.statSync(path.join(ROOT, name)).isDirectory() ? "/" : "");
      const r = await fetch(ORIGIN + "/" + p, { redirect: "manual" }).catch(e => ({ status: "ERR " + e.message }));
      const ok = r.status === 301 || r.status === 302 || r.status === 404;
      console.log("  " + (ok ? "PASS" : "FAIL") + " /" + p + "  " + r.status);
      if (!ok) fails.push("/" + p + " is reachable on the live site (" + r.status + ")");
    }
  }
  console.log("\n" + (checked.length - fails.length) + " passed, " + fails.length + " failed");
  process.exit(fails.length ? 1 : 0);
})();
