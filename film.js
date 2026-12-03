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

/* The film in the page, which starts itself when you scroll to it.

   Browsers refuse to start a video with sound unless a person asked for it,
   so this starts muted and says so. One tap turns the sound on. The film
   carries its own words on screen, so it still reads silent.

   It pauses when it leaves the screen, so it is never playing to nobody and
   never two films at once. */
(function () {
  "use strict";
  var v = document.querySelector("[data-film-auto]");
  if (!v || !("IntersectionObserver" in window)) return;

  var box = v.closest(".film"),
      btn = box && box.querySelector("[data-film-sound]"),
      wanted = false,     // has a person asked for the sound?
      touched = false;    // have they taken the controls themselves?

  // Someone who asked for less motion, or is paying for data, gets the poster
  // and the play button, not a film that starts on its own.
  var still = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ||
              (navigator.connection && navigator.connection.saveData === true);

  function label(on) {
    if (!btn) return;
    btn.setAttribute("aria-pressed", on ? "true" : "false");
    btn.querySelector("i").className = "ph-fill " + (on ? "ph-speaker-simple-high" : "ph-speaker-simple-x");
    btn.querySelector("span").textContent = on ? "Sound on" : "Tap for sound";
  }

  if (btn) {
    btn.addEventListener("click", function () {
      wanted = !wanted;
      v.muted = !wanted;
      label(wanted);
      if (wanted && v.paused) { try { v.play(); } catch (e) {} }
    });
  }

  /* Once they work the controls themselves, stop second-guessing them.
     Watching for play/pause events would not do: the browser fires those for
     our own play() call too, and marks them trusted, so the film would stand
     itself down the moment it started. Watch for the hand instead. */
  ["pointerdown", "keydown"].forEach(function (ev) {
    v.addEventListener(ev, function () { touched = true; });
  });

  /* "On screen enough to watch": half the film showing, or enough of it to
     fill half the window when the film is taller than the window is. A bare
     ratio alone strands anyone on a short screen. */
  function enough(en) {
    var shown = en.intersectionRect.height;
    return en.intersectionRatio >= 0.5 || shown >= window.innerHeight * 0.5;
  }

  new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (still || touched) return;
      if (en.isIntersecting && enough(en)) {
        var r = v.play();
        if (r && r.catch) r.catch(function () {});   // a refusal is fine; the poster stays
      } else if (!v.paused) {
        try { v.pause(); } catch (e) {}
      }
    });
  }, { threshold: [0, 0.25, 0.5, 0.75] }).observe(v);
})();
