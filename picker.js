/* Service picker.
   Three seconds into a visit, once the reader has actually started moving
   down the page, ask the one question that routes them: what are you here for?
   Picking a service opens a short form carrying that choice, then sends them
   to that page. Closing the list offers the same form, more gently.

   Shown once per visitor. Never on the portal, the payment pages or a page
   where they are already filling something in. */
(function () {
  "use strict";

  var KEY = "vix-picker";
  var DELAY = 3000;           // three seconds of attention, not three of wall clock
  var SCROLL_MIN = 120;       // and they have to have moved

  // Don't interrupt someone mid-transaction.
  var PATH = location.pathname;
  var BLOCKED = /^\/(portal|pay|book|join)/.test(PATH) || /payment|refund|delivery|privacy|security/.test(PATH);

  try { if (localStorage.getItem(KEY)) return; } catch (e) {}
  if (BLOCKED) return;
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches === false) { /* motion ok */ }

  var SERVICES = [
    { id: "marketing",   icon: "ph-megaphone",    name: "Getting more customers",   desc: "Found in search, short video that gets watched, and a follow-up for everyone who looked and left.", href: "/#marketing" },
    { id: "website",     icon: "ph-browser",      name: "A website, new or rebuilt", desc: "Built to turn a visit into a booking, not just to look right.", href: "/#websites" },
    { id: "customer",    icon: "ph-users-three",  name: "Keeping the customers",    desc: "One inbox, booking, reminders, offers and follow-up, in your own account.", href: "/#system" },
    { id: "real-estate", icon: "ph-buildings",    name: "Real estate",              desc: "Buyer and seller leads answered in seconds and booked for a showing.", href: "/real-estate.html" },
    { id: "va",          icon: "ph-user-focus",   name: "A virtual assistant",      desc: "A trained person running the daily work inside your own account.", href: "/va-services.html" },
    { id: "unsure",      icon: "ph-compass",      name: "Not sure yet",             desc: "Tell us what is going wrong and we will say what would fix it.", href: "/book.html" }
  ];

  var el = null, lastFocus = null, chosen = null;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function seen() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) {} }

  function close(reason) {
    if (!el) return;
    el.classList.remove("open");
    var node = el;
    setTimeout(function () { if (node && node.parentNode) node.parentNode.removeChild(node); }, 260);
    el = null;
    document.documentElement.classList.remove("vxp-on");
    document.removeEventListener("keydown", onKey, true);
    if (lastFocus && lastFocus.focus) { try { lastFocus.focus(); } catch (e) {} }
    if (reason !== "form") seen();
  }

  function onKey(e) {
    if (!el) return;
    if (e.key === "Escape") { e.preventDefault(); step2(null); return; }
    if (e.key !== "Tab") return;
    var f = el.querySelectorAll('a[href],button:not([disabled]),input,select,textarea');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  function shell(inner, label) {
    if (!el) {
      el = document.createElement("div");
      el.className = "vxp";
      el.setAttribute("role", "dialog");
      el.setAttribute("aria-modal", "true");
      document.body.appendChild(el);
      /* The sticky "Create an account" pill carries a z-index near the 32-bit
         maximum, so it paints straight through this dialog and covers an
         option. Rather than bid higher, stand the floating furniture down
         while the dialog is up. */
      document.documentElement.classList.add("vxp-on");
      requestAnimationFrame(function () { el.classList.add("open"); });
      document.addEventListener("keydown", onKey, true);
    }
    el.setAttribute("aria-label", label);
    el.innerHTML = inner;
  }

  /* ---------- step 1: the list ---------- */
  function step1() {
    lastFocus = document.activeElement;
    var items = SERVICES.map(function (s) {
      return '<button class="vxp-item" type="button" data-id="' + esc(s.id) + '">' +
        '<span class="vxp-ic"><i class="ph ' + esc(s.icon) + '" aria-hidden="true"></i></span>' +
        '<span class="vxp-t"><b>' + esc(s.name) + '</b><span>' + esc(s.desc) + '</span></span>' +
        '<i class="ph ph-arrow-right vxp-go" aria-hidden="true"></i></button>';
    }).join("");

    shell(
      '<div class="vxp-box">' +
        '<button class="vxp-x" type="button" data-close aria-label="Close">&times;</button>' +
        '<p class="vxp-eyebrow">One question</p>' +
        '<h2 class="vxp-h">What brought you <em>here today?</em></h2>' +
        '<p class="vxp-sub">Pick the one that fits and we will take you straight to it.</p>' +
        '<div class="vxp-list">' + items + '</div>' +
      '</div>', "What are you looking for?");

    el.querySelector(".vxp-item").focus();
    el.addEventListener("click", function (e) {
      var b = e.target.closest("[data-close]");
      if (b) { step2(null); return; }
      var it = e.target.closest(".vxp-item");
      if (!it) return;
      var s = SERVICES.filter(function (x) { return x.id === it.getAttribute("data-id"); })[0];
      step2(s);
    });
  }

  /* ---------- step 2: the form ---------- */
  function step2(service) {
    chosen = service;
    var picked = !!service;
    var head = picked
      ? { h: 'Good choice. <em>Where do we send it?</em>',
          sub: 'Leave your details and I\'ll follow up about ' + esc(service.name).toLowerCase() + '. Taking you to that page either way.',
          cta: 'Send and take me there' }
      : { h: 'No problem. <em>What would help?</em>',
          sub: 'Tell us what you are after and we will point you at the right thing. Or close this and carry on reading.',
          cta: 'Send it' };

    shell(
      '<div class="vxp-box vxp-form-box">' +
        '<button class="vxp-x" type="button" data-close aria-label="Close">&times;</button>' +
        (picked ? '<p class="vxp-eyebrow"><i class="ph ' + esc(service.icon) + '" aria-hidden="true"></i>' + esc(service.name) + '</p>' : '<p class="vxp-eyebrow">Before you go</p>') +
        '<h2 class="vxp-h">' + head.h + '</h2>' +
        '<p class="vxp-sub">' + head.sub + '</p>' +
        '<form class="vxp-form" novalidate>' +
          '<label><span>Your name</span><input name="name" type="text" autocomplete="name" required></label>' +
          '<label><span>Email</span><input name="email" type="email" autocomplete="email" required></label>' +
          '<label><span>WhatsApp <i>(optional)</i></span><input name="whatsapp" type="tel" autocomplete="tel"></label>' +
          (picked ? '' : '<label><span>What are you looking for?</span><textarea name="text" rows="2"></textarea></label>') +
          '<p class="vxp-err" hidden></p>' +
          '<div class="vxp-acts">' +
            '<button class="btn btn-p" type="submit">' + head.cta + '</button>' +
            '<button class="btn btn-g" type="button" data-skip>' + (picked ? 'Just take me there' : 'No thanks') + '</button>' +
          '</div>' +
          '<p class="vxp-fine">Goes straight to Promise. Stored on Cloudflare, emailed through Resend, and nowhere else. No marketing list.</p>' +
        '</form>' +
      '</div>', picked ? "Your details" : "Tell us what you need");

    var form = el.querySelector(".vxp-form");
    form.querySelector('input[name="name"]').focus();

    el.addEventListener("click", function (e) {
      if (e.target.closest("[data-close]")) { close(); return; }
      if (e.target.closest("[data-skip]")) { seen(); go(); }
    });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = form.querySelector(".vxp-err");
      var d = {};
      ["name", "email", "whatsapp", "text"].forEach(function (k) {
        var f = form.querySelector('[name="' + k + '"]');
        d[k] = f ? f.value.trim() : "";
      });
      if (!d.name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) {
        err.textContent = "A name and a working email, and we will do the rest.";
        err.hidden = false;
        return;
      }
      var btn = form.querySelector('button[type="submit"]');
      btn.disabled = true;
      btn.textContent = "Sending…";
      seen();

      var what = chosen ? chosen.name : (d.text || "Not specified");
      fetch("/api/brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: "Service picker",
          subject: "Service picker: " + what,
          name: d.name,
          email: d.email,
          whatsapp: d.whatsapp,
          service: what,
          text: "Picked from the service picker on " + location.pathname +
                (chosen ? "\nWants: " + chosen.name : "") +
                (d.text ? "\nIn their words: " + d.text : "")
        })
      }).then(function () { done(); }).catch(function () { done(); });
    });
  }

  function done() {
    shell(
      '<div class="vxp-box vxp-done">' +
        '<span class="vxp-tick"><i class="ph-fill ph-check-circle" aria-hidden="true"></i></span>' +
        '<h2 class="vxp-h">Got it. <em>Thank you.</em></h2>' +
        '<p class="vxp-sub">' + (chosen ? 'Taking you to ' + esc(chosen.name).toLowerCase() + ' now.' : 'I\'ll come back to you shortly.') + '</p>' +
      '</div>', "Sent");
    setTimeout(go, 1100);
  }

  function go() {
    var href = chosen && chosen.href;
    close("form");
    if (href) location.href = href;
  }

  /* ---------- when to ask ---------- */
  var onPage = 0, scrolled = 0, fired = false, tick = null;

  /* Something else already has their attention: the chat, the promo, the
     tour, the open menu. Three seconds in, the chat is the common one — a
     visitor who taps it straight away is mid-conversation when the timer
     comes up. Wait rather than cancel: the moment they are free, we ask. */
  function busy() {
    return !!document.querySelector(
      ".vx-is-open, .promo.open, .tour-ov.open, .menu-open .mpanel, dialog[open]"
    ) || document.documentElement.classList.contains("menu-open");
  }

  function maybe() {
    if (fired || onPage < DELAY || scrolled < SCROLL_MIN || busy()) return;
    fired = true;
    clearInterval(tick);
    window.removeEventListener("scroll", onScroll);
    step1();
  }

  function onScroll() {
    scrolled = Math.max(scrolled, window.pageYOffset || document.documentElement.scrollTop || 0);
    maybe();
  }

  function start() {
    var last = Date.now();
    tick = setInterval(function () {
      var now = Date.now();
      // only count time the tab is actually in front of them
      if (!document.hidden) onPage += now - last;
      last = now;
      maybe();
    }, 500);
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
