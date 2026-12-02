/* Vix Assist: the hero cards that turn from a problem into its fix,
   and the banner that turns over by itself to show the video. */
(function () {
  "use strict";
  var calm = false;
  try { calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) {}

  /* ---------- hero cards ---------- */
  Array.prototype.forEach.call(document.querySelectorAll(".fh-card"), function (card) {
    var front = card.querySelector(".fh-front"),
        back = card.querySelector(".fh-back"),
        stepEl = card.querySelector("[data-step]"),
        barEl = card.querySelector("[data-bar]"),
        steps = (card.getAttribute("data-steps") || "").split("|").filter(Boolean);
    var on = false, locked = false, timer = null, f = 0;

    function paint(i, done) {
      if (!stepEl) return;
      stepEl.textContent = steps[i] || "";
      stepEl.classList.toggle("done", !!done);
      if (barEl) barEl.style.width = Math.round(((i + 1) / steps.length) * 100) + "%";
    }
    function reset() { f = 0; paint(0, false); }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function run() {
      stop();
      if (!steps.length) return;
      if (calm) { paint(steps.length - 1, true); return; }
      reset();
      timer = setInterval(function () {
        f = (f + 1) % (steps.length + 3);          /* the extra frames hold the result */
        var i = Math.min(f, steps.length - 1);
        paint(i, i === steps.length - 1);
      }, 700);
    }
    function flip(state) {
      if (on === state) return;
      on = state;
      card.classList.toggle("on", state);
      front.setAttribute("aria-hidden", String(state));
      back.setAttribute("aria-hidden", String(!state));
      card.setAttribute("aria-label", state ? "Show the problem again" : "Show the fix");
      if (state) run(); else { stop(); reset(); }
    }

    reset();
    front.setAttribute("aria-hidden", "false");
    back.setAttribute("aria-hidden", "true");

    /* A full-width hero must not flip on hover: the pointer is over it almost
       all the time, so the buttons on the face you want would flip away as you
       reach for them. Those cards ask for a deliberate click instead. */
    var byHover = card.getAttribute("data-hover") !== "off";

    if (byHover) {
      card.addEventListener("mouseenter", function () { if (!locked) flip(true); });
      card.addEventListener("mouseleave", function () { if (!locked) flip(false); });
      card.addEventListener("click", function (e) {
        if (e.target.closest("a, button")) return;
        locked = !locked;
        flip(locked);
      });
      card.addEventListener("keydown", function (e) {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        locked = !on;
        flip(locked);
      });
    } else {
      /* only the turn controls and the picture panel flip it */
      [].slice.call(card.querySelectorAll("[data-flip]")).forEach(function (btn) {
        btn.addEventListener("click", function (e) { e.stopPropagation(); flip(!on); });
      });
      card.addEventListener("click", function (e) {
        if (e.target.closest("a, button, [data-flip]")) return;
        if (!e.target.closest(".fh2-pic, .fh2-stack")) return;
        flip(!on);
      });
    }
  });

  /* ---------- the banner ---------- */
  var fb = document.querySelector(".fb");
  if (fb) {
    var fbFront = fb.querySelector(".fb-front"),
        fbBack = fb.querySelector(".fb-back"),
        video = fb.querySelector("video");
    var flipped = false, touched = false;

    function setFb(state) {
      if (flipped === state) return;
      flipped = state;
      fb.classList.toggle("on", state);
      fbFront.setAttribute("aria-hidden", String(state));
      fbBack.setAttribute("aria-hidden", String(!state));
      /* never leave the video talking to an empty room */
      if (!state && video && !video.paused) { try { video.pause(); } catch (e) {} }
    }

    Array.prototype.forEach.call(fb.querySelectorAll("[data-turn]"), function (b) {
      b.addEventListener("click", function () { touched = true; setFb(!flipped); });
    });

    /* turns over by itself the first time the visitor scrolls to it */
    if ("IntersectionObserver" in window) {
      var seen = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting || touched) return;
          touched = true;
          seen.disconnect();
          setTimeout(function () { if (!flipped) setFb(true); }, 1100);
        });
      }, { threshold: 0.45 });
      seen.observe(fb);
    }
  }
})();
