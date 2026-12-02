/* Vix Assist: the panel that holds the "how it works" film.

   Nothing opens on its own. The panel is shown only when someone asks for it,
   from the hero button or the banner's play button. The film itself is a plain
   <video> with controls, so the browser does the work and the viewer sets the
   pace. It never autoplays and it never follows you out of the panel. */
(function () {
  "use strict";
  var promo = document.getElementById("promo");
  if (!promo) return;

  var box = promo.querySelector(".promo-box"),
      video = promo.querySelector("video"),
      opener = null;

  function openPromo(from) {
    if (!promo.hidden) return;
    opener = from || null;
    promo.hidden = false;
    document.body.style.overflow = "hidden";
    requestAnimationFrame(function () { promo.classList.add("in"); });
    var x = promo.querySelector(".promo-x");
    if (x) x.focus();
  }

  function closePromo() {
    if (promo.hidden) return;
    /* never leave it playing to an empty room */
    if (video && !video.paused) { try { video.pause(); } catch (e) {} }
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
    if (e.key === "Escape" && !promo.hidden) closePromo();
  });

  /* keep the keyboard inside the panel while it is open */
  promo.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var f = box.querySelectorAll('button:not([disabled]), [href], video[controls], input, select, textarea, [tabindex]:not([tabindex="-1"])');
    if (!f.length) return;
    var first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  [].slice.call(document.querySelectorAll("[data-promo-open]")).forEach(function (b) {
    b.addEventListener("click", function () { openPromo(b); });
  });
})();
