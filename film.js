/* Vix Assist: the "how it works" step-through, and the panel that holds it.

   This used to run on a timer and call itself a film. It was neither a video
   nor a page you could read at your own speed, which is the worst of both.
   Now the reader moves it, and nothing opens on its own: the panel is only
   shown when someone asks for it from the hero or the banner. */
(function () {
  "use strict";
  var film = document.getElementById("film");
  if (!film) return;

  var scenes = [].slice.call(film.querySelectorAll(".fs")),
      dots = [].slice.call(film.querySelectorAll(".film-dots i")),
      stepEl = film.querySelector("[data-film-step]"),
      prevBtn = film.querySelector("[data-film-prev]"),
      nextBtn = film.querySelector("[data-film-next]");
  var at = 0;

  function show(i) {
    at = Math.max(0, Math.min(scenes.length - 1, i));
    scenes.forEach(function (s, n) {
      s.classList.toggle("on", n === at);
      s.setAttribute("aria-hidden", String(n !== at));
    });
    dots.forEach(function (d, n) { d.classList.toggle("done", n <= at); });
    if (stepEl) stepEl.textContent = (at + 1) + " of " + scenes.length;
    if (prevBtn) prevBtn.disabled = at === 0;
    if (nextBtn) nextBtn.disabled = at === scenes.length - 1;
  }

  if (prevBtn) prevBtn.addEventListener("click", function () { show(at - 1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { show(at + 1); });
  dots.forEach(function (d, n) {
    d.addEventListener("click", function () { show(n); });
    d.setAttribute("role", "button");
    d.setAttribute("tabindex", "0");
    d.setAttribute("aria-label", "Step " + (n + 1));
    d.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(n); }
    });
  });
  show(0);

  /* ---------- the panel ---------- */
  var promo = document.getElementById("promo");
  if (!promo) return;
  var box = promo.querySelector(".promo-box"), opener = null;

  function openPromo(from) {
    if (!promo.hidden) return;
    opener = from || null;
    show(0);
    promo.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(function () { promo.classList.add("in"); });
    var x = promo.querySelector(".promo-x");
    if (x) x.focus();
  }
  function closePromo() {
    if (promo.hidden) return;
    promo.classList.remove("in");
    document.body.style.overflow = "";
    setTimeout(function () {
      promo.hidden = true;
      if (opener && opener.focus) opener.focus();
      opener = null;
    }, 320);
  }

  promo.addEventListener("click", function (e) { if (e.target === promo) closePromo(); });
  [].slice.call(promo.querySelectorAll("[data-promo-close]")).forEach(function (b) {
    b.addEventListener("click", closePromo);
  });
  document.addEventListener("keydown", function (e) {
    if (promo.hidden) return;
    if (e.key === "Escape") { closePromo(); return; }
    if (e.key === "ArrowRight") { show(at + 1); return; }
    if (e.key === "ArrowLeft") { show(at - 1); }
  });
  /* keep the keyboard inside the panel while it is open */
  promo.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var f = box.querySelectorAll('button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  [].slice.call(document.querySelectorAll("[data-promo-open]")).forEach(function (b) {
    b.addEventListener("click", function () { openPromo(b); });
  });
})();
