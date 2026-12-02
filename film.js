/* Vix Assist: the explainer film, and the pop-up that offers it.
   The film is a run of captioned scenes, so it needs no video file.
   The pop-up shows once per visitor, on wide screens only, and every
   way out of it works: the X, Escape, the backdrop, and "No thanks". */
(function () {
  "use strict";
  var film = document.getElementById("film");
  if (!film) return;

  var calm = false;
  try { calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  var scenes = [].slice.call(film.querySelectorAll(".fs")),
      dots = [].slice.call(film.querySelectorAll(".film-dots i")),
      playBtn = film.querySelector("[data-film-play]"),
      capEl = film.querySelector("[data-film-cap]");
  var at = -1, timer = null, playing = false;

  function show(i) {
    at = i;
    scenes.forEach(function (s, n) { s.classList.toggle("on", n === i); });
    var ms = +scenes[i].getAttribute("data-ms") || 4500;
    dots.forEach(function (d, n) {
      d.classList.remove("now");
      d.classList.toggle("done", n < i);
      if (n === i) {
        d.style.setProperty("--ms", ms + "ms");
        void d.offsetWidth;                       /* restart the fill */
        d.classList.add("now");
      }
    });
    if (capEl) capEl.textContent = scenes[i].getAttribute("data-cap") || "";
  }

  function step() {
    if (at >= scenes.length - 1) { stop(); return; }
    show(at + 1);
    queue();
  }
  function queue() {
    clearTimeout(timer);
    var ms = +scenes[at].getAttribute("data-ms") || 4500;
    timer = setTimeout(step, calm ? Math.max(ms, 6000) : ms);
  }
  function play() {
    playing = true;
    if (playBtn) { playBtn.innerHTML = "&#10073;&#10073;"; playBtn.setAttribute("aria-label", "Pause"); }
    if (at >= scenes.length - 1 || at < 0) show(0);
    queue();
  }
  function stop() {
    playing = false;
    clearTimeout(timer);
    if (playBtn) { playBtn.innerHTML = "&#9654;"; playBtn.setAttribute("aria-label", "Play"); }
  }
  function reset() { stop(); show(0); }

  if (playBtn) playBtn.addEventListener("click", function () { playing ? stop() : play(); });
  show(0);

  /* ---------- the pop-up ---------- */
  var promo = document.getElementById("promo");
  if (!promo) return;
  var box = promo.querySelector(".promo-box"), opener = null, lastY = 0;

  function openPromo(from) {
    if (!promo.hidden) return;
    opener = from || null;
    lastY = window.scrollY;
    promo.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(function () { promo.classList.add("in"); });
    var x = promo.querySelector(".promo-x"); if (x) x.focus();
    play();
    try { localStorage.setItem("vx_promo", "1"); } catch (e) {}
  }
  function closePromo() {
    if (promo.hidden) return;
    promo.classList.remove("in");
    stop();
    document.body.style.overflow = "";
    setTimeout(function () {
      promo.hidden = true;
      reset();
      if (opener && opener.focus) opener.focus();
      opener = null;
    }, 320);
  }

  promo.addEventListener("click", function (e) { if (e.target === promo) closePromo(); });
  [].slice.call(promo.querySelectorAll("[data-promo-close]")).forEach(function (b) {
    b.addEventListener("click", closePromo);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !promo.hidden) closePromo();
  });
  /* keep the keyboard inside the dialog while it is open */
  promo.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var f = box.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  /* anything on the page that opens it on purpose */
  [].slice.call(document.querySelectorAll("[data-promo-open]")).forEach(function (b) {
    b.addEventListener("click", function () { openPromo(b); });
  });

  /* ---------- offered by itself, once ---------- */
  var seen = false;
  try { seen = localStorage.getItem("vx_promo") === "1"; } catch (e) {}
  var wide = window.matchMedia && window.matchMedia("(min-width: 760px)").matches;
  /* Narrow screens are left alone on purpose: a pop-up over a phone is the
     pattern Google treats as an intrusive interstitial. */
  if (!seen && wide) {
    setTimeout(function () {
      if (document.hidden) return;                 /* not while the tab is in the background */
      if (window.scrollY > 1400) return;           /* they are already reading: leave them be */
      if (document.querySelector(".rv-modal:not([hidden]), .vx-chat.open")) return;
      openPromo(null);
    }, 3000);
  }
})();
