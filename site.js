/* Vix Assist: shared behaviour for every page.
   Menu, dropdown, nav state, and the scroll animations (headlines rise word by word,
   paragraphs soften in, blocks fade up). */
(function () {
  "use strict";
  if (window.__vxSite) return; window.__vxSite = true;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------------------------------------------------------------------
     In-page links scroll without writing to the address bar.

     Every section link on the site is an anchor (#audit, #marketing,
     #system), so normal browsing left vixassist.com/#audit in the bar -
     which reads as an unfinished page rather than a product. The default
     jump is replaced with a smooth scroll and the URL is left alone.

     Three things this must not break, and does not:
       * The skip link. Scrolling without moving focus strands a keyboard
         or screen-reader user at the top of the page, so focus is moved
         explicitly, with a temporary tabindex where the target cannot
         hold it.
       * Deep links. Someone arriving at /#audit still lands on that
         section; the bar is tidied afterwards with replaceState, so the
         back button is not filled with fragments either.
       * Cross-page links (/pricing.html#plans). Those are left to the
         browser, and the destination page tidies itself on arrival.
     --------------------------------------------------------------------- */
  var goTo = function (el, focus) {
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (focus === false) return;
    if (!el.hasAttribute("tabindex")) {
      el.setAttribute("tabindex", "-1");
      el.addEventListener("blur", function once() {
        el.removeAttribute("tabindex");
        el.removeEventListener("blur", once);
      });
    }
    el.focus({ preventScroll: true });
  };

  document.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest('a[href^="#"]') : null;
    if (!a || a.hasAttribute("data-keep-hash")) return;
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
    var id = a.getAttribute("href").slice(1);
    if (!id) { e.preventDefault(); return; }   // a bare "#" never navigates
    var t = document.getElementById(id);
    if (!t) return;                            // not ours; leave it alone
    e.preventDefault();
    goTo(t, true);
  });

  /* An incoming fragment is honoured, then cleared from the bar.

     This cannot hang off "load" alone. A link to /#leak followed while the
     visitor is already on / does not reload the page - the browser only
     jumps to the fragment - so load never fires again and the hash stays
     put. That is not a corner case: it is what happens on a back button,
     on a second click of the same link, and on any inbound link from
     elsewhere to a section of a page the visitor is already reading.
     So the same handler runs on arrival AND on every hashchange. */
  var clean = function () {
    try { history.replaceState(null, "", location.pathname + location.search); } catch (x) {}
  };
  var takeHash = function () {
    if (location.hash.length < 2) return;
    var t = document.getElementById(location.hash.slice(1));
    if (!t) { clean(); return; }
    setTimeout(function () { goTo(t, true); clean(); }, 60);
  };
  addEventListener("hashchange", takeHash);
  if (location.hash.length > 1) {
    if (document.readyState === "complete") takeHash();
    else addEventListener("load", takeHash);
  }

  /* nav: hairline once you scroll */
  var nav = $(".nav");
  if (nav) { var onS = function () { nav.classList.toggle("scrolled", scrollY > 8); }; addEventListener("scroll", onS, { passive: true }); onS(); }

  /* mobile menu */
  var mb = $(".menu-btn"), panel = $("#mpanel");
  if (mb && panel) {
    var setMenu = function (open) {
      document.body.classList.toggle("menu-open", open);
      mb.setAttribute("aria-expanded", open); mb.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      panel.setAttribute("aria-hidden", !open);
      document.body.style.overflow = open ? "hidden" : "";
      $$("a", panel).forEach(function (a, i) { a.style.transitionDelay = open ? Math.min(i * 50, 400) + "ms" : "0ms"; });
    };
    mb.addEventListener("click", function () { setMenu(!document.body.classList.contains("menu-open")); });
    panel.addEventListener("click", function (e) { if (e.target.closest("a")) setMenu(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") setMenu(false); });
  }

  /* dropdown (click for touch) */
  var dd = $("#dd");
  if (dd) {
    var ddb = dd.querySelector("button");
    ddb.addEventListener("click", function () { var o = !dd.classList.contains("open"); dd.classList.toggle("open", o); ddb.setAttribute("aria-expanded", o); });
    document.addEventListener("click", function (e) { if (!dd.contains(e.target)) { dd.classList.remove("open"); ddb.setAttribute("aria-expanded", "false"); } });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape") dd.classList.remove("open"); });
  }

  /* current section in nav */
  var links = $$('.nav-links a[href^="#"]');
  if (links.length && "IntersectionObserver" in window) {
    var secIO = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) links.forEach(function (a) { a.setAttribute("aria-current", a.getAttribute("href") === "#" + e.target.id); }); });
    }, { rootMargin: "-45% 0px -50% 0px" });
    links.forEach(function (a) { var s = document.getElementById(a.getAttribute("href").slice(1)); if (s) secIO.observe(s); });
  }


  /* enquiry forms on service pages: <form data-brief="source"> posts to /api/brief */
  $$("form[data-brief]").forEach(function (f) {
    var done = f.parentNode.querySelector(".done"), err = f.querySelector(".err"), btn = f.querySelector("button[type=submit]"), label = btn.innerHTML;
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = Object.fromEntries(new FormData(f)), bad = [];
      $$(".invalid", f).forEach(function (x) { x.classList.remove("invalid"); });
      if (!(d.name || "").trim()) bad.push("name");
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test((d.email || "").trim())) bad.push("email");
      if (f.elements.message && f.elements.message.required && !(d.message || "").trim()) bad.push("message");
      if (bad.length) { bad.forEach(function (n) { f.elements[n].classList.add("invalid"); }); err.textContent = bad.indexOf("email") > -1 ? "Please enter a valid email so I can reply." : "Please fill in your name and a few details."; f.elements[bad[0]].focus(); return; }
      err.textContent = ""; btn.disabled = true; btn.textContent = "Sending…";
      var text = (f.dataset.subject || "Website enquiry") + "\n\nService: " + (d.service || "-") + "\n\n" + (d.message || "");
      fetch("/api/brief", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source: f.dataset.brief, subject: (f.dataset.subject || "Website enquiry") + ": " + (d.business || d.name), name: d.name, email: d.email, whatsapp: d.whatsapp, business: d.business, service: d.service, text: text, vx_trap: d.vx_trap }) })
        .then(function (r) { return r.json().then(function (j) { if (!r.ok) throw new Error(j.error || "That didn't send."); return j; }); })
        .then(function () { f.style.display = "none"; if (done) done.classList.add("show"); })
        .catch(function (x) { err.textContent = x.message + " You can also message me on WhatsApp: +44 7723 149573."; btn.disabled = false; btn.innerHTML = label; });
    });
  });
  /* "Ask for a quote" buttons preselect the service */
  $$("[data-pick]").forEach(function (b) {
    b.addEventListener("click", function () { var s = $("form[data-brief] select[name=service]"); if (!s) return; var k = b.dataset.pick.toLowerCase(); Array.prototype.some.call(s.options, function (o) { if (o.text.toLowerCase() === k) { s.value = o.value; return true; } }); });
  });

  /* Split headlines into masked words.
   *
   * This turns one text node into one span per word, which is what makes
   * the mask animation possible - and it is also why the translator cannot
   * see a headline. The walker in i18n.js finds "help", "real", "estate"
   * instead of the sentence those words came from, so no dictionary key
   * ever matches and every headline on the page stays in English. The body
   * text still translated, so the page cleared the 80% coverage gate and
   * shipped half in each language. That is worse than not translating at
   * all, and no screenshot of one language would show it.
   *
   * So the element remembers the markup it had before it was split, and
   * the splitter is published on window for i18n.js to re-run. One copy of
   * the logic, used by both, rather than a second copy in the translator
   * to drift out of step with this one.
   */
  var splitEls = [];
  function split(el) {
    if (el.dataset.split === "done") return;
    if (!el.__vxHTML) { el.__vxHTML = el.innerHTML; splitEls.push(el); }
    var i = 0;
    (function walk(node) {
      Array.prototype.slice.call(node.childNodes).forEach(function (n) {
        if (n.nodeType === 3) {
          var parts = n.textContent.split(/(\s+)/), frag = document.createDocumentFragment();
          parts.forEach(function (p) {
            if (!p) return;
            if (/^\s+$/.test(p)) { frag.appendChild(document.createTextNode(p)); return; }
            var m = document.createElement("span"); m.className = "wm";
            var w = document.createElement("span"); w.className = "wi"; w.style.setProperty("--i", i++); w.textContent = p;
            m.appendChild(w); frag.appendChild(m);
          });
          node.replaceChild(frag, n);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    })(el);
    el.dataset.split = "done";
    el.classList.add("split");
  }

  /* Re-render a split headline from the markup it started with, passing
     each original text node through tr(). Keeps .in, so a headline that
     has already been revealed does not animate again. */
  function resplit(el, tr) {
    if (!el.__vxHTML) return false;
    el.innerHTML = el.__vxHTML;
    if (tr) {
      (function walk(node) {
        Array.prototype.slice.call(node.childNodes).forEach(function (n) {
          if (n.nodeType === 3) {
            var t = n.nodeValue.trim();
            if (t) n.nodeValue = n.nodeValue.replace(t, tr(t));
          } else if (n.nodeType === 1) walk(n);
        });
      })(el);
    }
    el.dataset.split = "";
    el.classList.remove("split");
    split(el);
    return true;
  }

  /* The translator needs two things from here: the English a headline
     started as, so coverage is measured against the real string set, and a
     way to put the translation back through the same splitter. */
  /* A page can have more than one splitter: site.js cuts the headlines and
     assist.js cuts the home-page tagline. Assigning window.__vxSplit from
     each one means the last to load silently replaces the first, which is
     exactly what happened - the tagline translated and every headline on
     the home page stayed English. So it is a registry, created by whichever
     splitter loads first, and each one adds itself. */
  var vxSplit = (window.__vxSplit = window.__vxSplit || (function () {
    var parts = [];
    return {
      register: function (p) { parts.push(p); },
      sources: function () {
        var out = [];
        parts.forEach(function (p) { out = out.concat(p.sources()); });
        return out;
      },
      retranslate: function (tr) { parts.forEach(function (p) { p.retranslate(tr); }); }
    };
  })());
  vxSplit.register({
    sources: function () {
      var out = [];
      splitEls.forEach(function (el) {
        var d = document.createElement("div");
        d.innerHTML = el.__vxHTML || "";
        var w = document.createTreeWalker(d, NodeFilter.SHOW_TEXT);
        for (var n = w.nextNode(); n; n = w.nextNode()) {
          var t = n.nodeValue.trim();
          if (t) out.push(t);
        }
      });
      return out;
    },
    retranslate: function (tr) {
      splitEls.slice().forEach(function (el) { resplit(el, tr); });
    }
  });
  var heads = $$(".hero h1, .page-h1, .h2, .fcta h2, .cta-band h2, .prose h2, [data-split]").filter(function (el) { return !el.closest(".no-split"); });
  var paras = $$(".hero .sub, .page-hero .lead, .head .lead, [data-fade]");
  var blocks = $$(".rv");

  if (reduce || !("IntersectionObserver" in window)) {
    blocks.concat(paras).forEach(function (el) { el.classList.add("in"); });
    return;
  }
  heads.forEach(split);
  paras.forEach(function (p) { p.classList.add("fade"); });
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      /* Reveal on the way in, and also for anything the viewport has
         already passed. The observer fires on exit as well as entry, and
         with reveal-on-intersect alone an element carried out of view
         before the async callback ran - a jump-scroll, an anchor link, a
         restored scroll position - stayed at opacity 0 for the whole
         visit. Measured on the home page: three of the five step cards and
         the section lead were permanently blank after one fast scroll. */
      if (e.isIntersecting || e.boundingClientRect.top < 0) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
  heads.concat(paras, blocks).forEach(function (el) { io.observe(el); });

  /* Group stagger.
     A row of cards arriving together reads as a page that finished
     loading. The same row arriving one card at a time reads as a page
     that is showing you something. That is most of the difference between
     this and Apple, and it costs a custom property.

     The cards in these rows ALREADY have their own reveal (.rv). The first
     version of this skipped anything carrying .rv and so staggered nothing
     at all on any page - the build was fine, the page looked fine, and the
     effect did not exist. Measuring found it. So the delay is given to
     whatever reveal the element already has, rather than adding a second
     one on top: two animations on one element fight each other. */
  var GRID = ".eco, .grid, .grid2, .cards, .steps, .tlist, .trust, .plans,"
           + " .extras, .faq, .plan-row, .wstage-row, .presence-row, .rrow,"
           + " .grp, .two";
  $$(GRID).forEach(function (g) {
    var kids = $$(":scope > *", g).filter(function (el) {
      return !el.classList.contains("in") && !el.hasAttribute("data-split") &&
             !el.classList.contains("split");
    });
    // One card is not a group; staggering it just delays it.
    if (kids.length < 2) return;
    kids.forEach(function (el, i) {
      if (!el.classList.contains("rv") && !el.classList.contains("fade")) {
        el.classList.add("ap-up");
        io.observe(el);
      }
      el.style.setProperty("--ap-d", Math.min(i, 6) * 0.07 + "s");
      el.setAttribute("data-ap-i", i);
    });
    g.setAttribute("data-ap-group", kids.length);
  });

  /* Anything already on screen is revealed on the first frame.
     The observer does fire on first observe, but its callback is async: a
     jump-scroll (an anchor link, a restored scroll position, a test) can
     carry an element out of view before the callback runs, and because it
     only reveals on intersect, that element then stays at opacity 0 for
     the rest of the visit. A blank card reads as a content bug, not a
     motion bug, which is exactly why it is worth closing. */
  requestAnimationFrame(function () {
    $$(".ap-up, .rv, .fade").forEach(function (el) {
      var b = el.getBoundingClientRect();
      if (b.bottom > 0 && b.top < innerHeight * 0.95) el.classList.add("in");
    });
  });

  /* Safety net.
     The observer is the mechanism; this is the guarantee. A viewport that
     moves far enough in one frame can carry a short element from fully
     below to fully above without it ever reaching the 15% threshold, so no
     entry is ever delivered and the element stays blank for the rest of
     the visit. Measured on the home page: five cards and two headings,
     every time. A sweep costs one pass over a shrinking list per scroll
     frame and removes the whole class of failure. */
  var pend = $$(".ap-up, .rv, .fade");
  var sweep = function () {
    if (!pend.length) return;
    pend = pend.filter(function (el) {
      if (el.classList.contains("in")) return false;
      if (el.getBoundingClientRect().top < innerHeight) {
        el.classList.add("in");
        io.unobserve(el);
        return false;
      }
      return true;
    });
  };
  /* Its own listener: not every page carries the bar, and the sweep is the
     guarantee - it cannot depend on a element that may not be there. */
  var swTick = false;
  addEventListener("scroll", function () {
    if (swTick) return;
    swTick = true;
    requestAnimationFrame(function () { sweep(); swTick = false; });
  }, { passive: true });

  /* The bar gains its surface as soon as anything is behind it. */
  var apNav = document.querySelector(".nav");
  if (apNav) {
    var apTick = false;
    var apScroll = function () {
      if (apTick) return;
      apTick = true;
      requestAnimationFrame(function () {
        apNav.classList.toggle("ap-stuck", window.scrollY > 8);
        apTick = false;
      });
    };
    addEventListener("scroll", apScroll, { passive: true });
    apScroll();
  }
  // the first screen animates straight away
  requestAnimationFrame(function () {
    heads.concat(paras, blocks).forEach(function (el) { var r = el.getBoundingClientRect(); if (r.top < innerHeight * 0.92) el.classList.add("in"); });
  });
  // "Rate this website" tab on every page (except the reviews page itself)
  if (!/reviews\.html/.test(location.pathname)) {
    var fb = document.createElement("a");
    fb.className = "fb-tab"; fb.href = "reviews.html?experience=site#write";
    fb.innerHTML = '<i class="ph ph-star" aria-hidden="true"></i>Rate this website';
    document.body.appendChild(fb);
  }
})();
