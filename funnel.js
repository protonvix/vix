/* The shop-on-a-street analogy, animated.

   One customer walks the street. In "without a system" it shows the five
   places that customer can walk away, one per run, so over a few runs a
   visitor sees every gap their own business probably has. In "with one" the
   same customer makes it to the end and then comes back round, which is the
   whole point of the third pillar.

   One dot, never a crowd: a crowd would imply a conversion rate, and we do
   not have one to claim. A single customer is a story, not a statistic.

   Nothing here runs until the block is on screen, and a visitor who has asked
   for less motion, or who is on a metered connection, gets the finished state
   with no animation at all. */
(function () {
  "use strict";

  /* Every state class is prefixed. An earlier version used a bare "done",
     which collided with the site-wide .done{display:none} form-success
     utility and made three of the five cards disappear. */
  var root = document.getElementById("funnel");
  if (!root) return;

  var track  = root.querySelector(".fnl-track");
  var dot    = root.querySelector(".fnl-dot");
  var stages = [].slice.call(root.querySelectorAll(".fnl-st"));
  var tabs   = [].slice.call(root.querySelectorAll(".fnl-tab"));
  if (!track || !dot || stages.length < 2) return;

  var still = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) ||
              (navigator.connection && navigator.connection.saveData === true);

  var mode = "leak";   /* leak | seal */
  var run = 0;         /* bumped on every restart; an older loop sees the
                          change and stops, so switching tabs mid-run cannot
                          leave two loops fighting over the same dot */
  var dropAt = 0;
  var visible = false;

  function sleep(ms, token) {
    return new Promise(function (res) {
      setTimeout(function () { res(token === run); }, ms);
    });
  }

  /* Where the dot should sit for a given stage, in track coordinates. Measured
     rather than calculated, so it follows the layout from phone to desktop
     without the two having to agree about anything. */
  function at(i) {
    var m = stages[i].querySelector(".fnl-dock");
    if (!m) return null;
    var a = m.getBoundingClientRect(), b = track.getBoundingClientRect();
    return {
      x: a.left - b.left + a.width / 2 - dot.offsetWidth / 2,
      y: a.top - b.top + a.height / 2 - dot.offsetHeight / 2
    };
  }

  function place(i, how) {
    var p = at(i);
    if (!p) return;
    /* Position lives in custom properties, not in an inline transform, so the
       drop and return keyframes can start from wherever the dot currently is
       instead of snapping it back to the corner. */
    dot.style.transition = how === "jump" ? "none" : "";
    dot.style.setProperty("--fx", p.x + "px");
    dot.style.setProperty("--fy", p.y + "px");
    if (how === "jump") { void dot.offsetWidth; dot.style.transition = ""; }
  }

  function mark(i) {
    stages.forEach(function (s, n) {
      s.classList.toggle("fnl-at", n === i);
      s.classList.toggle("fnl-done", mode === "seal" ? n < i : false);
    });
  }

  /* "seen" is deliberately not cleared here: within one mode the gaps already
     shown stay marked, so each run adds to the picture rather than replacing
     it. Switching mode wipes them. */
  function clear() {
    stages.forEach(function (s) { s.classList.remove("fnl-at", "fnl-done", "fnl-gap"); });
    dot.classList.remove("fnl-lost", "fnl-won", "fnl-back");
  }

  function wipe() {
    stages.forEach(function (s) { s.classList.remove("fnl-seen"); });
  }

  async function loop() {
    var me = ++run;
    clear();
    place(0, "jump");
    dot.classList.add("fnl-go");
    if (!(await sleep(380, me))) return;

    for (var i = 0; i < stages.length; i++) {
      if (me !== run) return;
      mark(i);
      place(i);
      if (!(await sleep(760, me))) return;

      if (mode === "leak" && i === dropAt) {
        stages[i].classList.add("fnl-gap", "fnl-seen");
        dot.classList.add("fnl-lost");
        if (!(await sleep(1450, me))) return;
        dropAt = (dropAt + 1) % stages.length;
        if (me !== run) return;
        return loop();          /* same customer, next gap */
      }
    }

    if (me !== run) return;
    /* Made it. Then round again, because a customer you keep is the only one
       you do not have to buy twice. */
    dot.classList.add("fnl-won");
    stages[stages.length - 1].classList.add("fnl-done");
    if (!(await sleep(1500, me))) return;
    if (me !== run) return;
    dot.classList.add("fnl-back");
    if (!(await sleep(1200, me))) return;
    if (me !== run) return;
    return loop();
  }

  function stop() { run++; }

  function setMode(next) {
    mode = next;
    root.setAttribute("data-mode", next);
    wipe();
    tabs.forEach(function (t) {
      var on = t.getAttribute("data-fnl") === next;
      t.classList.toggle("on", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    if (still) { settle(); return; }
    dropAt = 0;
    if (visible) loop();
  }

  /* No animation wanted: show the state each mode ends in and leave it. */
  function settle() {
    stop();
    clear();
    if (mode === "seal") {
      stages.forEach(function (s) { s.classList.add("fnl-done"); });
      place(stages.length - 1, "jump");
      dot.classList.add("fnl-won");
    } else {
      stages[0].classList.add("fnl-gap");
      place(0, "jump");
      dot.classList.add("fnl-lost");
    }
  }

  tabs.forEach(function (t) {
    t.addEventListener("click", function () { setMode(t.getAttribute("data-fnl")); });
  });

  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) {
      visible = e.isIntersecting;
      if (still) { settle(); return; }
      if (visible) loop(); else stop();
    });
  }, { threshold: 0.25 });
  io.observe(root);

  /* The dock positions move when the layout does. */
  var t = null;
  window.addEventListener("resize", function () {
    clearTimeout(t);
    t = setTimeout(function () {
      if (still) settle();
      else if (visible) loop();
    }, 180);
  });

  root.setAttribute("data-mode", "leak");
  if (still) settle();
})();
