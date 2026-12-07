/* The two script documents must say exactly the same words.
 *
 * media/explainers/SCRIPTS.md carries the narration WITH the whiteboard scene
 * for each line, and is what the animation is built against.
 * media/explainers/RECORD-THIS.md carries the same narration with the scene
 * directions stripped, and is what Promise reads aloud into a camera.
 *
 * They are two views of one script, and nothing enforces that but this file.
 * If a line is improved in one and not the other, nothing breaks loudly: the
 * animation is simply drawing a sentence he never said, or holding on a scene
 * for words that are not there. That failure shows up at the very end, after
 * the recording is done, which is the most expensive moment to find it.
 *
 * So: extract the spoken words from both, ignoring each file's own furniture,
 * and compare them sentence by sentence.
 *
 * Run:  node tools/test/scripts.cjs
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..");
const A = path.join(ROOT, "media", "explainers", "SCRIPTS.md");
const B = path.join(ROOT, "media", "explainers", "RECORD-THIS.md");

/* The six films, in order, keyed by the id the build and the pipeline use. */
const IDS = ["found", "website", "system", "va", "tiktok", "property"];

function narration(file, splitRe) {
  const parts = fs.readFileSync(file, "utf8").split(splitRe).slice(1);
  return parts.map((whole) => {
    /* The split leaves the rest of the heading line on the front of each part
       (the film's title, or its file name). Drop it, or every film's first
       "sentence" is its own title glued to its opening line. */
    const part = whole.slice(whole.indexOf("\n") + 1);
    const lines = [];
    for (const raw of part.split("\n")) {
      const l = raw.trim();
      if (!l) continue;
      if (l.startsWith(">")) continue;          // whiteboard direction
      if (l.startsWith("#")) continue;          // heading
      if (l.startsWith("---")) continue;        // rule
      if (l.startsWith("|")) continue;          // table
      if (l.startsWith("*About")) continue;     // the runtime note
      if (/·/.test(l) && /words|minutes/.test(l)) continue;  // the subtitle
      lines.push(l.replace(/\*\*|\*|`/g, ""));
    }
    return lines.join(" ");
  });
}

/* Each file ends with its own closing matter after the last film. Cut both at
   the first line of it so the tail is never mistaken for narration - which is
   exactly what made an earlier count report 55 words of difference that was
   not there. */
/* Each file's closing matter. A line added here is cheap; a line forgotten
   makes the footer read as narration and reports a drift that is not there,
   which is exactly what happened when this footer was reworded. */
const TAIL = [
  "Narration only, measured at",
  "About twelve and a half minutes",
  "Twelve minutes twenty-four",
  "That is all six",
];
const trim = (s) => {
  let out = s;
  for (const t of TAIL) {
    const i = out.indexOf(t);
    if (i >= 0) out = out.slice(0, i);
  }
  return out.trim();
};

const a = narration(A, /\n# Film \d+ · /).map(trim);
const b = narration(B, /\n# FILM \d of 6 — /).map(trim);

let failures = 0;
const fail = (m) => { console.error("  FAIL  " + m); failures++; };

if (a.length !== IDS.length) fail(`SCRIPTS.md has ${a.length} films, expected ${IDS.length}`);
if (b.length !== IDS.length) fail(`RECORD-THIS.md has ${b.length} films, expected ${IDS.length}`);

const sentences = (s) => s.split(/(?<=[.?])\s+/).map((x) => x.trim()).filter(Boolean);

let total = 0;
console.log("scripts: narration in both documents\n");
for (let i = 0; i < Math.min(a.length, b.length); i++) {
  const sa = sentences(a[i]);
  const sb = sentences(b[i]);
  const words = b[i].split(/\s+/).filter(Boolean).length;
  const secs = (words / 150) * 60;
  total += secs;

  let same = sa.length === sb.length;
  if (same) {
    for (let k = 0; k < sa.length; k++) {
      if (sa[k] !== sb[k]) {
        same = false;
        fail(`${IDS[i]}: sentence ${k + 1} differs`);
        console.error(`          SCRIPTS: ${sa[k].slice(0, 90)}`);
        console.error(`          RECORD : ${(sb[k] || "(missing)").slice(0, 90)}`);
        break;
      }
    }
  } else {
    fail(`${IDS[i]}: ${sa.length} sentences in SCRIPTS.md, ${sb.length} in RECORD-THIS.md`);
  }

  const m = Math.floor(secs / 60), s = Math.round(secs % 60);
  console.log(`  ${same ? "ok   " : "FAIL "} ${IDS[i].padEnd(10)} ${String(words).padStart(4)} words  ${m}:${String(s).padStart(2, "0")}`);
}

/* No invented figures. Every cost line in these films hands the owner a blank
   and asks for HIS number; a statistic we made up is the one thing that loses
   a buyer who checks. An earlier draft of film two opened on "eight seconds
   later they were gone", which was exactly that, and it was the strongest
   line in the film - which is how one gets in. */
const SUSPECT = /\b(\d+)\s*(seconds?|minutes?|hours?|per ?cent|%|times more|x more)\b/gi;
const ALLOWED = new Set([
  "15 minutes",     // the length of the free call, which is a fact about us
  "five minutes",   // the agent who answered first, a stated comparison not a claim
  "thirteen hours", // the gap in the owner's own told story
  "eight months",   // likewise
  "two seconds",    // the recording instruction, not narration
]);
for (let i = 0; i < b.length; i++) {
  for (const m of b[i].matchAll(SUSPECT)) {
    if (!ALLOWED.has(m[0].toLowerCase())) {
      fail(`${IDS[i]}: "${m[0]}" looks like an invented figure - every number must be the owner's own or a fact about us`);
    }
  }
}

const tm = Math.floor(total / 60), ts = Math.round(total % 60);
console.log(`\n  total narration  ${tm}:${String(ts).padStart(2, "0")} at 150 wpm`);

if (failures) { console.error(`\nscripts: ${failures} failure(s)`); process.exit(1); }
console.log("\nscripts: both documents say the same words");
