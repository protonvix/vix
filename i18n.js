/* Automatic translation.
   ----------------------------------------------------------------------
   The visitor's own language, applied to the page they are already on.

   WHY THE DEVICE AND NOT THE COUNTRY. Country is the wrong signal and it
   is wrong in both directions: a Spanish speaker in Texas gets English,
   and an English speaker working in Lagos gets Yoruba. The language the
   person chose on their own device is the only thing that actually says
   what they read. Country is used once, as a tie-break, when the device
   says only "pt" and the country says Brazil rather than Portugal.

   WHY NOT SEPARATE PAGES PER LANGUAGE. The English pages are what rank,
   and the SEO cluster is deliberately English. Shipping 14 pages x N
   languages would multiply the site, split its authority and leave every
   future copy change needing N edits. The dictionary swaps text in the
   page the visitor already has, so a copy change stays one change.

   WHAT A VISITOR NEVER SEES: a half-translated page. A language is only
   offered once its dictionary covers enough of the page; below that it is
   not in the list. English is never delayed, and a dictionary that fails
   to load leaves the page exactly as it was.
   ---------------------------------------------------------------------- */
(function () {
  "use strict";
  if (window.__vxI18n) return; window.__vxI18n = true;

  var KEY = "vix-lang";
  var MIN_COVER = 0.8;   // below this a language is not offered at all

  /* Right-to-left scripts need the whole document mirrored, not just the
     text replaced. Getting this wrong is worse than not translating. */
  var RTL = { ar: 1, he: 1, fa: 1, ur: 1 };

  var LANGS = {
    es: { name: "Español",  en: "Spanish"    },
    fr: { name: "Français", en: "French"     },
    pt: { name: "Português",en: "Portuguese" },
    de: { name: "Deutsch",       en: "German"     },
    it: { name: "Italiano",      en: "Italian"    },
    nl: { name: "Nederlands",    en: "Dutch"      },
    ar: { name: "العربية", en: "Arabic" },
    hi: { name: "हिन्दी",       en: "Hindi"  },
    zh: { name: "中文",  en: "Chinese"    },
    ja: { name: "日本語", en: "Japanese" },
    cs: { name: "Čeština",       en: "Czech"      }
  };

  var saved = null;
  try { saved = localStorage.getItem(KEY); } catch (e) {}

  /* ---- what language is this person reading in? ---------------------- */
  function detect() {
    if (saved) return saved;                       // their choice always wins
    var list = navigator.languages && navigator.languages.length
             ? navigator.languages : [navigator.language || "en"];
    for (var i = 0; i < list.length; i++) {
      var tag = String(list[i] || "").toLowerCase();
      var base = tag.split("-")[0];
      if (base === "en") return "en";              // English anywhere in the
                                                   // list before another match
                                                   // means they read English
      if (LANGS[base]) return base;
    }
    return "en";
  }

  var lang = detect();

  /* ---- applying a dictionary ----------------------------------------- */
  var dict = null;

  function walkText(fn) {
    var skip = { SCRIPT: 1, STYLE: 1, CODE: 1, PRE: 1, TEXTAREA: 1, NOSCRIPT: 1 };
    var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        if (skip[n.parentNode.nodeName]) return NodeFilter.FILTER_REJECT;
        /* .split is skipped because its text has been shredded into one
           span per word by site.js. Those fragments match no dictionary
           key and must not be counted as coverage or swapped one word at
           a time; the headline is handled whole, through __vxSplit. */
        if (n.parentNode.closest &&
            n.parentNode.closest("[translate=no], .vx-no-translate, .split"))
          return NodeFilter.FILTER_REJECT;
        return n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var n, list = [];
    while ((n = w.nextNode())) list.push(n);
    list.forEach(fn);
  }

  var ATTRS = ["placeholder", "aria-label", "title", "alt"];
  var SKIP_SEL = "script, style, code, pre, textarea, noscript, "
               + "[translate=no], .vx-no-translate, .split";

  /* How much of THIS page a dictionary covers. Measured on the page in front
     of the visitor, not on the site as a whole: a dictionary can be complete
     for the home page and thin on a legal page, and the answer has to be
     right for the page being read.

     Against a SNAPSHOT of the English, taken once before anything is
     swapped. Measuring the live page instead looks correct and is not: as
     soon as the page has been translated its text no longer matches any
     dictionary's English keys, so every other language scores zero and the
     switcher collapses to just English and the current language. A Spanish
     visitor could not pick French. */
  var english = null;
  function snapshot() {
    var out = [];
    walkText(function (n) {
      var t = n.nodeValue.trim();
      if (t.length > 1 && /[A-Za-z]{2}/.test(t)) out.push(t);
    });
    /* Headlines come from the markup they had before the splitter ran, so
       coverage is measured against the sentence a dictionary can actually
       hold rather than the words it was cut into. Leaving them out would
       flatter every dictionary: the hardest, most visible strings on the
       page would not be counted at all. */
    var S = window.__vxSplit;
    if (S) S.sources().forEach(function (t) {
      if (t.length > 1 && /[A-Za-z]{2}/.test(t)) out.push(t);
    });
    return out;
  }
  function coverage(d) {
    if (!english) english = snapshot();
    if (!english.length) return 0;
    var have = 0;
    for (var i = 0; i < english.length; i++) if (d[english[i]]) have++;
    return have / english.length;
  }

  function apply(d) {
    applying = true;
    var S = window.__vxSplit;
    if (S) S.retranslate(function (t) { return d[t] || t; });
    walkText(function (n) {
      var t = n.nodeValue.trim();
      var hit = d[t];
      if (hit) n.nodeValue = n.nodeValue.replace(t, hit);
    });
    ATTRS.forEach(function (a) {
      Array.prototype.forEach.call(document.querySelectorAll("[" + a + "]"), function (el) {
        var v = el.getAttribute(a), hit = v && d[v.trim()];
        if (hit) el.setAttribute(a, hit);
      });
    });
    var html = document.documentElement;
    html.setAttribute("lang", lang);
    if (RTL[lang]) html.setAttribute("dir", "rtl"); else html.removeAttribute("dir");
    document.body.classList.add("vx-translated");
    applying = false;
    watch(d);
  }

  /* Everything above translates the page as it stands. Plenty of this site
     is written later: the calendar renders when its fetch returns, the chat
     appends each message, the review list arrives over the network. All of
     that lands after the dictionary has been applied and stays in English -
     on the booking page the calendar's own status line was the last English
     text left, which is the worst place on the site to leave it.
     So the dictionary keeps watching. Only added nodes are examined, never
     character data, because this function edits character data itself and
     would otherwise retranslate its own output forever. */
  var applying = false;

  function watch(d) {
    if (!window.MutationObserver) return;
    var queue = [], timer = null;
    var flush = function () {
      timer = null;
      var nodes = queue; queue = [];
      applying = true;
      nodes.forEach(function (root) {
        if (!root.parentNode && root !== document.body) return;
        if (root.nodeType === 3) {
          var p = root.parentNode;
          if (!p || (p.closest && p.closest(SKIP_SEL))) return;
          var t = root.nodeValue.trim();
          if (t && d[t]) root.nodeValue = root.nodeValue.replace(t, d[t]);
          return;
        }
        if (root.nodeType !== 1) return;
        if (root.closest && root.closest(SKIP_SEL)) return;
        var w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
        var list = [], n;
        while ((n = w.nextNode())) list.push(n);
        list.forEach(function (tn) {
          var p = tn.parentNode;
          if (!p || (p.closest && p.closest(SKIP_SEL))) return;
          var t = tn.nodeValue.trim();
          if (t && d[t]) tn.nodeValue = tn.nodeValue.replace(t, d[t]);
        });
        ATTRS.forEach(function (a) {
          var els = root.matches && root.matches("[" + a + "]") ? [root] : [];
          els = els.concat(Array.prototype.slice.call(
            root.querySelectorAll ? root.querySelectorAll("[" + a + "]") : []));
          els.forEach(function (el) {
            var v = el.getAttribute(a), hit = v && d[v.trim()];
            if (hit) el.setAttribute(a, hit);
          });
        });
      });
      applying = false;
    };
    new MutationObserver(function (recs) {
      if (applying) return;
      var any = false;
      recs.forEach(function (r) {
        Array.prototype.forEach.call(r.addedNodes, function (n) {
          queue.push(n); any = true;
        });
      });
      if (any && !timer) timer = setTimeout(flush, 0);
    }).observe(document.body, { childList: true, subtree: true });
  }

  function load(code, cb) {
    if (code === "en") return cb(null);
    var x = new XMLHttpRequest();
    x.open("GET", "/i18n/" + code + ".json", true);
    x.onreadystatechange = function () {
      if (x.readyState !== 4) return;
      /* A failed or malformed dictionary leaves the page in English. It
         never blanks the page and never half-applies. */
      if (x.status < 200 || x.status >= 300) return cb(null);
      try { cb(JSON.parse(x.responseText)); } catch (e) { cb(null); }
    };
    x.send();
  }

  /* ---- the switcher --------------------------------------------------- */
  function switcher(available) {
    /* Nothing to switch to is not a switcher. Until the dictionaries exist,
       or on a page none of them covers well enough, a select whose only
       option is "English" is a control that does nothing - worse than
       absent, because a visitor will click it. */
    if (!available.length) return;
    var host = document.querySelector("[data-lang-switch]")
            || document.querySelector("footer .wrap") || document.body;
    var wrap = document.createElement("div");
    wrap.className = "vx-lang";
    wrap.setAttribute("translate", "no");
    var sel = document.createElement("select");
    sel.setAttribute("aria-label", "Choose a language");
    var opts = [["en", "English"]].concat(available.map(function (c) {
      return [c, LANGS[c].name];
    }));
    opts.forEach(function (o) {
      var op = document.createElement("option");
      op.value = o[0]; op.textContent = o[1];
      if (o[0] === lang) op.selected = true;
      sel.appendChild(op);
    });
    sel.addEventListener("change", function () {
      try { localStorage.setItem(KEY, sel.value); } catch (e) {}
      location.reload();     // simplest correct reset, including back to English
    });
    var ic = document.createElement("i");
    ic.className = "ph ph-translate"; ic.setAttribute("aria-hidden", "true");
    wrap.appendChild(ic); wrap.appendChild(sel);
    host.appendChild(wrap);
  }

  /* Which languages are good enough to offer on this page. Asked once,
     cached for the session, so the list does not cost ten requests. */
  function offerable(cb) {
    var codes = Object.keys(LANGS), out = [], left = codes.length;
    var cached = null;
    try { cached = JSON.parse(sessionStorage.getItem("vix-lang-ok") || "null"); } catch (e) {}
    if (cached) return cb(cached);
    codes.forEach(function (c) {
      load(c, function (d) {
        if (d && coverage(d) >= MIN_COVER) out.push(c);
        if (--left === 0) {
          out.sort();
          try { sessionStorage.setItem("vix-lang-ok", JSON.stringify(out)); } catch (e) {}
          cb(out);
        }
      });
    });
  }

  function start() {
    english = snapshot();          // before a single node is touched
    if (lang === "en") { offerable(switcher); return; }
    load(lang, function (d) {
      if (d && coverage(d) >= MIN_COVER) { dict = d; apply(d); }
      else { lang = "en"; }          // not good enough: stay in English
      offerable(switcher);
    });
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", start);
  else start();
})();
