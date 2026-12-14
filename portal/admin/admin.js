/* Admin: create paid clients, update projects, deliver files, post growth numbers. */
(function () {
  "use strict";
  var api = VX.api, esc = VX.esc, $ = function (s, r) { return (r || document).querySelector(s); };
  var clients = [], sel = null;
  var LABEL = { website: "Website design", system: "Customer system setup & automation", tiktok: "TikTok marketing", other: "Project" };

  function boot() {
    api("admin/session").then(function () { $("#login-view").hidden = true; $("#app").hidden = false; refresh().then(function () { sel = null; drawList(); overview(); }); countInbox().catch(function () {}); })
      .catch(function () { $("#login-view").hidden = false; });
  }
  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault(); $("#login-err").textContent = "";
    api("admin/login", { password: e.target.password.value }).then(boot).catch(function (x) { $("#login-err").textContent = x.message; });
  });
  $("#logout").addEventListener("click", function () { api("logout", {}).finally(function () { location.reload(); }); });

  /* The rail shows which section you are in. Every view goes through here so
     there is exactly one place that decides, rather than each view
     remembering to light its own button. */
  var NAV = ["#over-btn", "#bell-btn", "#inbox-btn", "#chat-btn", "#pay-btn", "#new-btn", "#call-btn", "#rev-btn", "#mail-btn", "#set-btn"];
  function markNav(id) {
    NAV.forEach(function (n) { var b = $(n); if (b) b.setAttribute("aria-current", n === id ? "true" : "false"); });
  }
  NAV.forEach(function (n) { var b = $(n); if (b) b.addEventListener("click", function () { markNav(n); }); });

  /* A clock, because this screen is meant to look like it is watching
     something. It is also the quickest way to tell a stale tab from a live
     one: if the clock has stopped, the 30-second poll has stopped too. */
  (function clock() {
    var el = $("#ctl-clock"); if (!el) return;
    var tick = function () {
      try { el.textContent = new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }); }
      catch (e) { el.textContent = ""; }
    };
    tick(); setInterval(tick, 20000);
  })();
  $("#new-btn").addEventListener("click", function () { sel = null; drawList(); newForm(); });
  $("#over-btn").addEventListener("click", function () { onBell = false; onChats = false; sel = null; drawList(); overview(); });
  $("#mail-btn").addEventListener("click", function () { onBell = false; onChats = false; sel = null; drawList(); mailer(); });
  $("#inbox-btn").addEventListener("click", function () { sel = null; drawList(); inbox(); });
  $("#chat-btn").addEventListener("click", function () { sel = null; drawList(); chats(); });
  $("#pay-btn").addEventListener("click", function () { sel = null; drawList(); payments(); });
  $("#bell-btn").addEventListener("click", function () { sel = null; drawList(); bell(); });
  $("#set-btn").addEventListener("click", function () { onBell = false; sel = null; drawList(); settings(); });
  $("#call-btn").addEventListener("click", function () { onBell = false; onChats = false; sel = null; drawList(); callsView(); });
  $("#rev-btn").addEventListener("click", function () { onBell = false; onChats = false; sel = null; drawList(); reviewsView(); });


  /* ---------- strategy calls: availability, Google / Zoom, WhatsApp, booked calls ---------- */
  var DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  function callsView(into) {
    var box = into || $("#main");
    box.innerHTML = '<div class="card"><p class="note">Loading strategy calls…</p></div>';
    api("admin/book").then(function (d) {
      var s = d.settings, g = d.google, P = function (p) { return p === "zoom" ? "Zoom" : "Google Meet"; };
      var up = d.bookings.filter(function (b) { return !b.cancelled && Date.parse(b.end) > Date.now(); }).sort(function (a, b) { return a.start.localeCompare(b.start); });
      var past = d.bookings.filter(function (b) { return !b.cancelled && Date.parse(b.end) <= Date.now() && Date.now() - Date.parse(b.end) < 21 * 864e5; }).sort(function (a, b) { return b.start.localeCompare(a.start); });
      /* The last two keys are what the public form posted before it was
         renamed to system-*. Bookings already in the store still carry
         them, and dropping them here would print "Service not chosen" over
         a real enquiry. Read-only: nothing writes them. This page is behind
         a password and no client ever loads it, which is why they survive
         the supplier-name rule - see the counted allowance in
         tools/test/supplier.cjs. */
      var SVC = { marketing: "Getting more customers", "system-va": "System VA, monthly", "system-build": "System setup or rescue", "ghl-va": "System VA, monthly", "ghl-build": "System setup or rescue", "real-estate": "Customer system for real estate", website: "Website design", tiktok: "TikTok marketing", va: "Virtual assistance", unsure: "Not sure yet" };
      var inviteLine = function (b) {
        if (b.invite) return '<p class="note ' + (b.invite.emailed ? "ok" : "") + '" style="margin:6px 0 0">' + (b.invite.emailed ? "✓ Dashboard link emailed " : "Dashboard link ready (client emails are off, send it yourself) ") + esc(VX.date(b.invite.at, true)) + ' · <a href="' + esc(b.invite.link) + '" target="_blank" rel="noopener" style="text-decoration:underline">link</a> <button class="btn btn-g btn-sm" type="button" data-copy-link="' + esc(b.invite.link) + '" style="min-height:30px">Copy</button></p>';
        if (b.noShow) return '<p class="note" style="margin:6px 0 0;color:var(--warn)">Marked as no-show, no dashboard link will be sent. <button class="btn btn-g btn-sm" type="button" data-inv="undo" data-id="' + esc(b.id) + '" style="min-height:30px">Undo</button></p>';
        return '<p class="note" style="margin:6px 0 0">Dashboard link goes out automatically 30 minutes after the call.</p>';
      };
      var bkCard = function (b, isPast) {
        return '<div class="card" style="margin-top:8px;padding:14px 16px"><b>' + esc(when(b.start)) + " · " + esc(b.name) + (b.business ? " (" + esc(b.business) + ")" : "") + '</b><p class="muted" style="margin:4px 0">' + esc(SVC[b.service] || "Service not chosen") + " · " + P(b.platform) + " · " + esc(b.email) + (b.whatsapp ? " · " + esc(b.whatsapp) : "") + "</p>" +
          (b.notes ? '<p style="margin:4px 0;white-space:pre-wrap">' + esc(b.notes) + "</p>" : "") + inviteLine(b) +
          '<div class="acts" style="margin-top:8px">' + (!isPast ? (b.link ? '<a class="btn btn-p btn-sm" href="' + esc(b.link) + '" target="_blank" rel="noopener">Open call link</a>' : '<span class="note" style="color:var(--warn)">No call link was created. Send them one.</span>') : "") +
          (!b.invite && !b.noShow ? '<button class="btn btn-p btn-sm" type="button" data-inv="send" data-id="' + esc(b.id) + '">Send dashboard link now</button><button class="btn btn-g btn-sm" type="button" data-inv="noshow" data-id="' + esc(b.id) + '">They didn\'t show up</button>' : "") +
          (b.invite ? '<button class="btn btn-g btn-sm" type="button" data-inv="resend" data-id="' + esc(b.id) + '">Send again</button>' : "") +
          '<a class="btn btn-g btn-sm" href="mailto:' + esc(b.email) + '?subject=' + encodeURIComponent("Our strategy call") + '">Email</a>' + VX.waBtn(b.whatsapp, "", " btn-sm") +
          (!isPast ? '<button class="btn btn-g btn-sm" type="button" data-cancel="' + esc(b.id) + '">Free up this slot</button>' : "") + "</div></div>";
      };
      var when = function (iso) { try { return new Intl.DateTimeFormat("en-GB", { timeZone: s.tz, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)); } catch (e) { return iso; } };
      var stateRow = function (on, txt) { return '<li><i class="ph-fill ' + (on ? "ph-check-circle ok" : "ph-circle-dashed") + '" aria-hidden="true"' + (on ? "" : ' style="color:var(--soft)"') + "></i> " + txt + "</li>"; };
      box.innerHTML =
        '<div class="card"><div class="help"><div><h2 style="margin:0"><i class="ph ph-video-camera" aria-hidden="true"></i> Strategy calls</h2><p class="muted">People book at <a href="/book.html" target="_blank" rel="noopener" style="text-decoration:underline">/book.html</a>. Every booking goes to your Gmail, your phone notifications and WhatsApp (once set up).</p></div></div>' +
        '<h3 style="margin:16px 0 8px">Coming up (' + up.length + ")</h3>" +
        (up.length ? up.map(function (b) { return bkCard(b, false); }).join("") : '<p class="muted">No calls booked yet.</p>') +
        (past.length ? '<h3 style="margin:24px 0 8px">Recent calls (' + past.length + ")</h3>" + past.map(function (b) { return bkCard(b, true); }).join("") : "") + "</div>" +

        '<div class="card" style="margin-top:16px"><h2><i class="ph ph-plugs-connected" aria-hidden="true"></i>Connections</h2><ul style="list-style:none;padding:0;margin:8px 0;display:grid;gap:6px">' +
          stateRow(g.connected, g.connected ? "Google Calendar connected" + (g.email ? " (" + esc(g.email) + ")" : "") + ": unique Meet links, invites to the client, your busy times blocked" : "Google Calendar not connected" + (g.clientSet ? "" : " (add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Cloudflare first)")) +
          stateRow(d.zoom, d.zoom ? "Zoom connected: a unique Zoom meeting for every booking" : "Zoom API not connected (optional: add ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET). Your Zoom room link below is used instead") +
          stateRow(d.whatsapp, d.whatsapp ? "WhatsApp alerts on" : "WhatsApp alerts off (add CALLMEBOT_APIKEY in Cloudflare)") +
        "</ul>" + (g.error ? '<p class="err">' + esc(g.error) + "</p>" : "") +
        '<div class="acts">' + (g.clientSet ? (g.connected ? '<button class="btn btn-g btn-sm" type="button" id="g-off">Disconnect Google</button><a class="btn btn-g btn-sm" href="/api/admin/google/connect">Reconnect Google</a>' : '<a class="btn btn-p btn-sm" href="/api/admin/google/connect"><i class="ph ph-google-logo" aria-hidden="true"></i>Connect Google Calendar</a>') : "") +
        (d.whatsapp ? '<button class="btn btn-g btn-sm" type="button" id="wa-test"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i>Send a test WhatsApp</button>' : "") + '<span class="note" id="cx-msg"></span></div>' +
        (g.clientSet ? "" : '<p class="note">Google redirect URL to paste in Google Cloud: <code>' + esc(d.redirect) + "</code></p>") + "</div>" +

        '<div class="card" style="margin-top:16px" id="bk-set"><h2><i class="ph ph-clock" aria-hidden="true"></i>When people can book</h2>' +
        '<div class="row3"><label>Your time zone<input name="tz" value="' + esc(s.tz) + '" placeholder="Europe/London"></label><label>From<input name="start" type="time" value="' + esc(s.start) + '"></label><label>Until<input name="end" type="time" value="' + esc(s.end) + '"></label></div>' +
        '<div class="row3" style="margin-top:12px"><label>Call length<select name="length">' + [15, 20, 30, 45, 60].map(function (n) { return "<option" + (n === s.length ? " selected" : "") + ' value="' + n + '">' + n + " minutes</option>"; }).join("") + '</select></label><label>Minimum notice (hours)<input name="notice" type="number" min="0" max="72" value="' + s.notice + '"></label><label>Days ahead people can book<input name="ahead" type="number" min="3" max="60" value="' + s.ahead + '"></label></div>' +
        '<p style="margin:12px 0 6px;font-weight:500">Days</p><div class="acts">' + [1, 2, 3, 4, 5, 6, 0].map(function (n) { return '<label class="agree-row" style="display:flex;gap:6px;align-items:center"><input type="checkbox" name="day" value="' + n + '"' + (s.days.indexOf(n) > -1 ? " checked" : "") + "> " + DOW[n] + "</label>"; }).join("") + "</div>" +
        '<div class="row" style="margin-top:12px"><label>Your Google Meet link (used when Google isn\'t connected)<input name="meetLink" value="' + esc(s.meetLink) + '" placeholder="https://meet.google.com/abc-defg-hij"></label><label>Your Zoom room link (used when the Zoom API isn\'t connected)<input name="zoomLink" value="' + esc(s.zoomLink) + '" placeholder="https://us05web.zoom.us/j/1234567890?pwd=..."></label></div>' +
        '<div class="acts" style="margin-top:12px"><button class="btn btn-p" type="button" id="bk-save"><i class="ph ph-floppy-disk" aria-hidden="true"></i>Save booking settings</button><span class="note" id="bk-msg"></span></div></div>';

      box.querySelectorAll("[data-cancel]").forEach(function (b) { b.onclick = function () { if (!confirm("Free up this time so someone else can book it? Tell the client yourself.")) return; api("admin/book/cancel", { id: b.dataset.cancel }).then(function () { callsView(into); }); }; });
      box.querySelectorAll("[data-inv]").forEach(function (b) { b.onclick = function () {
        var a = b.dataset.inv; if (a === "resend" && !confirm("Email their dashboard link again?")) return;
        b.disabled = true; b.textContent = "Working…";
        api("admin/book/invite", { id: b.dataset.id, action: a }).then(function () { callsView(into); }).catch(function (x) { alert(x.message); callsView(into); });
      }; });
      box.querySelectorAll("[data-copy-link]").forEach(function (b) { b.onclick = function () { navigator.clipboard.writeText(b.dataset.copyLink).then(function () { b.textContent = "Copied ✓"; }); }; });
      var off = $("#g-off"); if (off) off.onclick = function () { api("admin/google/disconnect", {}).then(function () { callsView(into); }); };
      var wt = $("#wa-test"); if (wt) wt.onclick = function () { $("#cx-msg").textContent = "Sending…"; api("admin/book/whatsapp-test", {}).then(function () { $("#cx-msg").innerHTML = '<span class="ok">Sent ✓ Check WhatsApp.</span>'; }).catch(function (x) { $("#cx-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; }); };
      $("#bk-save").onclick = function () {
        var c = $("#bk-set"), v = function (n) { return c.querySelector("[name=" + n + "]").value; };
        var days = Array.prototype.map.call(c.querySelectorAll("[name=day]:checked"), function (x) { return +x.value; });
        $("#bk-msg").textContent = "Saving…";
        api("admin/book", { tz: v("tz"), start: v("start"), end: v("end"), length: +v("length"), notice: +v("notice"), ahead: +v("ahead"), days: days, meetLink: v("meetLink"), zoomLink: v("zoomLink") })
          .then(function () { $("#bk-msg").innerHTML = '<span class="ok">Saved ✓ Your booking page uses these times now.</span>'; })
          .catch(function (x) { $("#bk-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; });
      };
    }).catch(function (x) { box.innerHTML = '<div class="card"><p class="err">' + esc(x.message) + "</p></div>"; });
  }
  (function googleReturn() {
    var m = new URLSearchParams(location.search).get("google"); if (!m) return;
    history.replaceState(null, "", location.pathname);
    setTimeout(function () { alert(m === "connected" ? "Google Calendar connected ✓ New bookings now get their own Google Meet link and a calendar invite." : m); }, 400);
  })();

  /* Count a figure up to its value on first paint.
     Only plain numbers count: the money figures carry a currency symbol
     and sometimes three of them at once, and animating "NGN225,000 .
     GBP1,200" digit by digit produces nonsense on the way. Those get the
     bump instead, and only when they actually changed. */
  var lastKpi = {};
  function animateFigures(box) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.querySelectorAll(".kpi-row b").forEach(function (b, i) {
      var key = (b.previousElementSibling ? b.previousElementSibling.textContent : "") + i;
      var txt = b.textContent.trim();
      var changed = lastKpi[key] !== undefined && lastKpi[key] !== txt;
      var first = lastKpi[key] === undefined;
      lastKpi[key] = txt;
      if (!first && !changed) return;
      if (/^\d+$/.test(txt)) {
        var end = +txt;
        if (end === 0) return;
        var t0 = 0, dur = Math.min(900, 260 + end * 40);
        var step = function (t) {
          if (!t0) t0 = t;
          var k = Math.min(1, (t - t0) / dur);
          // the same deceleration the rest of the page uses
          b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3)));
          if (k < 1) requestAnimationFrame(step); else b.textContent = txt;
        };
        requestAnimationFrame(step);
      } else if (changed) {
        b.classList.remove("ctl-bump");
        void b.offsetWidth;
        b.classList.add("ctl-bump");
      }
    });
  }

  /* ---------- overview: the one screen that says what needs you now --------
     The admin page used to open on the "new paid client" form, which is the
     thing you do least often. This opens on the state of the business: what
     money moved, what is owed, and the list of things waiting on a decision -
     each one a button that goes straight to where you act on it. */
  function overview() {
    markNav("#over-btn");
    var box = $("#main");
    box.innerHTML = '<div class="card"><p class="note">Loading the overview…</p></div>';
    var P = function (path) { return api(path).catch(function () { return null; }); };
    Promise.all([P("admin/feed"), P("admin/payreqs"), P("admin/briefs"), P("admin/book")])
      .then(function (r) {
        var feed = r[0] || { items: [], unread: 0 }, pay = r[1] || { requests: [] },
            bri = r[2] || { briefs: [] }, bk = r[3] || { bookings: [] };
        var reqs = pay.requests || [];
        var paidItems = function (q) { return q.plan ? q.plan.items.filter(function (x) { return x.status === "paid"; }) : (q.status === "paid" ? [{ amount: q.total, paidAt: q.paidAt }] : []); };
        var since = Date.now() - 30 * 864e5;

        /* Money is kept per currency on purpose. Adding naira to pounds
           produces a number that is wrong in every currency, and this page
           is the one place the figure has to be trustworthy. */
        var inMoney = {}, owed = {}, overdue = {};
        var add = function (bag, cur, n) { bag[cur] = (bag[cur] || 0) + n; };
        reqs.forEach(function (q) {
          if (q.status === "cancelled") return;
          paidItems(q).forEach(function (x) { if (!x.paidAt || Date.parse(x.paidAt) >= since) add(inMoney, q.currency, x.amount); });
          var items = q.plan ? q.plan.items : [{ i: 0, amount: q.total, status: q.status === "paid" ? "paid" : "due", due: "now" }];
          items.forEach(function (x) {
            if (x.status === "paid") return;
            add(owed, q.currency, x.amount);
            if (/^\d{4}-/.test(x.due) && new Date(x.due + "T23:59:59").getTime() < Date.now()) add(overdue, q.currency, x.amount);
          });
        });
        var show = function (bag) {
          var k = Object.keys(bag).filter(function (c) { return bag[c] > 0; });
          return k.length ? k.map(function (c) { return VX.money(bag[c], c); }).join(" · ") : "—";
        };

        var unreadBriefs = (bri.briefs || []).filter(function (b) { return !b.read; });
        var transfers = reqs.filter(function (q) { return q.status !== "cancelled" && q.transfer; });
        var upcoming = (bk.bookings || []).filter(function (b) { return !b.cancelled && Date.parse(b.end) > Date.now(); });
        var unansweredChats = convos().filter(function (x) { return x.p.unreadAdmin > 0; });
        var pendingReviews = feed.items.filter(function (i) { return i.kind === "review" && i.unread; });
        var payRequests = feed.items.filter(function (i) { return i.kind === "payreq"; });
        var opened = reqs.filter(function (q) { return q.status === "pending" && !q.transfer && q.opened; });
        var liveClients = clients.filter(function (c) { return c.projects.some(function (p) { return p.stage < (p.stages ? p.stages.length - 1 : 4); }); });

        /* One queue, newest problem first. Everything in it is something only
           Promise can clear; anything the system handles itself stays out. */
        var todo = [];
        transfers.forEach(function (q) { todo.push({ w: 0, ic: "ph-bank", t: "Confirm " + VX.money(q.transfer.amount, q.currency) + " from " + (q.business || q.name), s: "They say the transfer is sent. Check your bank, then confirm so their project starts.", go: payments, cta: "Open payments" }); });
        if (Object.keys(overdue).filter(function (c) { return overdue[c] > 0; }).length) todo.push({ w: 1, ic: "ph-warning-circle", t: "Overdue: " + show(overdue), s: "An instalment passed its due date. Their files stay locked until it is paid.", go: payments, cta: "Open payments" });
        payRequests.forEach(function (i) { todo.push({ w: 0, ic: "ph-hand-coins", t: i.title, s: i.sub, go: bell, cta: "Open notifications" }); });
        opened.forEach(function (q) { todo.push({ w: 3, ic: "ph-eye", t: (q.business || q.name) + " opened their payment link", s: "Opened " + VX.date(q.opened, true) + " and has not paid. Worth a nudge.", go: payments, cta: "Open payments" }); });
        unreadBriefs.forEach(function (b) { todo.push({ w: 2, ic: "ph-tray", t: b.subject, s: [b.name, b.business, b.email].filter(Boolean).join(" · "), go: inbox, cta: "Open inbox" }); });
        unansweredChats.forEach(function (x) { todo.push({ w: 2, ic: "ph-chat-circle-dots", t: x.c.name + " is waiting on a reply", s: x.last ? x.last.text.slice(0, 120) : x.p.title, go: function () { chats(x.c.id); }, cta: "Open chat" }); });
        pendingReviews.forEach(function (i) { todo.push({ w: 4, ic: "ph-star", t: i.title, s: i.sub, go: reviewsView, cta: "Open reviews" }); });
        upcoming.slice(0, 3).forEach(function (b) { todo.push({ w: 5, ic: "ph-video-camera", t: "Call with " + (b.business || b.name), s: VX.date(b.start, true) + " · " + (b.service || "service not chosen"), go: callsView, cta: "Open calls" }); });
        todo.sort(function (a, b) { return a.w - b.w; });

        var kpi = function (cls, label, val, sub) {
          /* Three currencies side by side do not fit at 30px. The figure is
             the thing being read, so it shrinks rather than wrapping out of
             its tile. */
          var long = String(val).length > 12 ? ' style="font-size:' + (String(val).length > 22 ? 19 : 23) + 'px"' : "";
          return '<div class="' + cls + '"><span>' + label + "</span><b" + long + ">" + val + "</b>" + (sub ? '<span class="kpi-sub">' + sub + "</span>" : "") + "</div>";
        };
        box.innerHTML =
          '<div class="card"><h2><i class="ph ph-squares-four" aria-hidden="true"></i>Overview</h2>' +
          '<p class="panel-note">Everything on this page is live and refreshes itself every 30 seconds. <b>What needs you</b> below is the only list that matters: each row is something nobody else can do, and the button takes you to where you do it.</p>' +
          '<div class="kpi-row">' +
            kpi("good", "Received, 30 days", show(inMoney), "confirmed payments only") +
            kpi(Object.keys(owed).length ? "hot" : "", "Still owed", show(owed), "invoices not yet paid") +
            kpi(Object.keys(overdue).length ? "bad" : "", "Overdue", show(overdue), "past the due date") +
            kpi("", "Active projects", String(liveClients.length), "clients mid-build") +
          "</div>" +
          '<div class="kpi-row" style="margin-top:12px">' +
            kpi(feed.unread ? "hot" : "", "Unread alerts", String(feed.unread || 0), "payments, briefs, messages") +
            kpi(unreadBriefs.length ? "hot" : "", "Briefs to answer", String(unreadBriefs.length), "from both websites") +
            kpi("", "Calls booked", String(upcoming.length), upcoming.length ? "next " + VX.date(upcoming[0].start, true) : "nothing booked") +
            kpi(pendingReviews.length ? "hot" : "", "Reviews to approve", String(pendingReviews.length), "nothing goes public until you do") +
          "</div></div>" +

          '<div class="card" style="margin-top:16px"><h2><i class="ph ph-list-checks" aria-hidden="true"></i>What needs you' + (todo.length ? " (" + todo.length + ")" : "") + "</h2>" +
          (todo.length
            ? '<div class="feed-list" style="margin-top:12px">' + todo.map(function (x, i) {
                return '<button type="button" class="nf' + (x.w <= 1 ? " unread" : "") + '" data-todo="' + i + '"><span class="ic"><i class="ph-fill ' + x.ic + '" aria-hidden="true"></i></span><div><b>' + esc(x.t) + "</b><span>" + esc(x.s) + "</span></div><time>" + esc(x.cta) + "</time></button>";
              }).join("") + "</div>"
            : '<div class="empty" style="margin-top:12px"><i class="ph ph-check-circle" aria-hidden="true"></i>Nothing is waiting on you. Every payment is confirmed, every brief answered and every message replied to.</div>') +
          "</div>";
        box.querySelectorAll("[data-todo]").forEach(function (b) {
          b.onclick = function () { var x = todo[+b.dataset.todo]; if (x && x.go) x.go(); };
        });
        animateFigures(box);
      })
      .catch(function (x) { box.innerHTML = '<div class="card"><p class="err">' + esc(x.message) + "</p></div>"; });
  }

  /* ---------- write an email ----------------------------------------------
     Before this, the only way to email somebody from here was to reply to a
     brief they had already sent, or to be bounced out to Gmail with the text
     pre-filled. Neither covers "email a client about something I thought of".
     This sends from the same domain as everything else and keeps a copy
     against the client, so the thread is not split across two places. */
  function mailer(prefill) {
    markNav("#mail-btn");
    var box = $("#main");
    var people = [];
    clients.forEach(function (c) { if (c.email) people.push({ email: c.email, name: c.name, who: (c.business || c.name) + " · client" }); });
    var opts = people.map(function (p) { return '<option value="' + esc(p.email) + '">' + esc(p.who + " (" + p.email + ")") + "</option>"; }).join("");
    box.innerHTML =
      '<div class="card"><h2><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Write an email</h2>' +
      '<p class="panel-note">Sends from your own domain, the same address your payment confirmations come from, so it lands in the inbox rather than Promotions. If the client has a dashboard, a copy is added to their chat there too, so <b>you only have one thread per client</b>. If email is not switched on yet, this hands you a one-tap Gmail draft instead of failing.</p>' +
      '<div style="display:grid;gap:12px">' +
        (people.length ? '<label>Pick a client<select id="m-who"><option value="">— type an address instead —</option>' + opts + "</select></label>" : "") +
        '<label>To<input id="m-to" type="email" placeholder="name@business.com" value="' + esc((prefill && prefill.to) || "") + '"></label>' +
        '<label>Subject<input id="m-su" placeholder="e.g. Your website is ready to review" value="' + esc((prefill && prefill.subject) || "") + '"></label>' +
        '<label>Message<textarea id="m-bd" rows="12" placeholder="Write it as you would say it.">' + esc((prefill && prefill.body) || "") + "</textarea></label>" +
        '<p class="err" id="m-err"></p>' +
        '<div class="acts"><button class="btn btn-p" type="button" id="m-send"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Send email</button>' +
        '<span class="note" id="m-msg"></span></div>' +
      "</div></div>";
    var who = $("#m-who");
    if (who) who.onchange = function () { if (who.value) $("#m-to").value = who.value; };
    $("#m-send").onclick = function () {
      var to = $("#m-to").value.trim(), su = $("#m-su").value.trim(), bd = $("#m-bd").value;
      $("#m-err").textContent = "";
      if (!to || !/@/.test(to)) { $("#m-err").textContent = "Who is it going to? Add an email address."; return; }
      if (!su) { $("#m-err").textContent = "Give it a subject - without one it is far more likely to be filtered."; return; }
      if (!bd.trim()) { $("#m-err").textContent = "The message is empty."; return; }
      var b = this; b.disabled = true; $("#m-msg").textContent = "Sending…";
      api("admin/mail", { to: to, subject: su, text: bd }).then(function (d) {
        b.disabled = false;
        if (d.sent) {
          $("#m-msg").innerHTML = '<span class="ok">Sent to ' + esc(to) + " ✓" + (d.chat ? " Also added to their dashboard chat." : "") + "</span>";
          $("#m-su").value = ""; $("#m-bd").value = "";
          return;
        }
        var gm = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(to) +
                 "&su=" + encodeURIComponent(su) + "&body=" + encodeURIComponent(bd);
        $("#m-msg").innerHTML = '<span style="color:var(--warn)">Automatic sending is off (' + esc(d.why || "email not configured") +
          ').</span> <a class="btn btn-p btn-sm" target="_blank" rel="noopener" href="' + esc(gm) + '">Open it in Gmail</a>';
      }).catch(function (x) { b.disabled = false; $("#m-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; });
    };
  }

  /* ---------- settings: bank accounts shown for transfer payments ---------- */
  function settings() {
    $("#main").innerHTML = '<div class="card"><p class="note">Loading…</p></div>';
    api("pay/banks").then(function (d) {
      var banks = d.banks.length ? d.banks : [{ currency: "USD", label: "USD account (US)" }, { currency: "GBP", label: "GBP account (UK)" }, { currency: "EUR", label: "EUR account (Europe)" }, { currency: "NGN", label: "Naira account (Nigeria)" }];
      var row = function (b, i) {
        return '<div class="card" style="margin-top:12px" data-row="' + i + '"><div class="row3"><label>Show as<input name="label" value="' + esc(b.label || "") + '" placeholder="e.g. Cleva USD account"></label>' +
          '<label>Currency<select name="currency">' + ["USD", "GBP", "EUR", "NGN"].map(function (c) { return "<option" + (b.currency === c ? " selected" : "") + ">" + c + "</option>"; }).join("") + "</select></label>" +
          '<label>Bank name<input name="bank" value="' + esc(b.bank || "") + '" placeholder="e.g. Lead Bank (via Cleva)"></label></div>' +
          '<div class="row" style="margin-top:12px"><label>Account name<input name="accountName" value="' + esc(b.accountName || "") + '"></label><label>Account number<input name="accountNumber" value="' + esc(b.accountNumber || "") + '"></label></div>' +
          '<label style="margin-top:12px">Other details (routing number, sort code, SWIFT, IBAN, account type, bank address)<textarea name="extra" rows="3" placeholder="e.g. ACH routing: 123456789 · Account type: Checking">' + esc(b.extra || "") + "</textarea></label>" +
          '<input type="hidden" name="id" value="' + esc(b.id || "") + '"><div class="acts" style="margin-top:10px"><button class="btn btn-g btn-sm" type="button" data-del-row>Remove</button></div></div>';
      };
      $("#main").innerHTML = '<div class="card" id="ce-card"><h2><i class="ph ph-envelope-simple" aria-hidden="true"></i>Emails to clients</h2><p class="note" id="ce-state">Checking…</p>' +
        '<div class="send" style="margin-top:12px"><input id="ce-to" type="email" placeholder="Send a test to (your other email)"><button class="btn btn-p" type="button" id="ce-test">Send test email</button></div><p class="note" id="ce-msg"></p></div>' +
        '<div class="card" style="margin-top:16px"><h2><i class="ph ph-globe-hemisphere-west" aria-hidden="true"></i>Card payments</h2><label class="agree-row" style="display:flex;gap:10px;align-items:flex-start;color:var(--mute)"><input type="checkbox" id="intl-on"' + (d.intl ? " checked" : "") + '> <span>My payment provider has approved <b>international payments</b> on my account. Show "Cards from any country accepted" on payment pages.</span></label><p class="note" id="intl-msg">Turn this on only after the provider confirms it in writing. Otherwise foreign cards are declined at checkout, and it is the client who sees the failure, not you.</p></div>' +
        '<div class="card" style="margin-top:16px"><h2><i class="ph ph-bank" aria-hidden="true"></i>Bank accounts for transfer payments</h2>' +
        '<p class="note">Clients see these on the payment page when they choose "Pay by bank transfer". They are stored privately in your portal, not in the website code. Leave an account number empty to hide that account. Copy the details exactly from your Cleva or bank app.</p></div>' +
        '<div id="rows">' + banks.map(row).join("") + "</div>" +
        '<div class="acts" style="margin-top:12px"><button class="btn btn-g" type="button" id="add-row"><i class="ph ph-plus" aria-hidden="true"></i>Add another account</button><button class="btn btn-p" type="button" id="save-banks"><i class="ph ph-floppy-disk" aria-hidden="true"></i>Save accounts</button><span class="note" id="save-msg"></span></div>' +
        /* Backup, shown rather than buried. A backup nobody looks at is a
           belief, not a backup - which is the whole reason the status is
           tracked. Red when stale, so a backup that quietly stopped is
           something you SEE here, not something you discover on the worst
           day of the year. */
        '<div class="card" style="margin-top:16px" id="bk-card"><h2><i class="ph ph-shield-check" aria-hidden="true"></i>Backup</h2>' +
          '<p class="note" id="bk-state">Checking\u2026</p>' +
          '<div class="acts" style="margin-top:12px">' +
            '<a class="btn btn-g" id="bk-dl" href="/api/admin/backup" download><i class="ph ph-download-simple" aria-hidden="true"></i>Download a copy now</a>' +
            '<button class="btn btn-g" type="button" id="bk-run"><i class="ph ph-arrow-clockwise" aria-hidden="true"></i>Back up now</button>' +
            '<span class="note" id="bk-msg"></span>' +
          '</div></div>';

      function bkPaint(x) {
        var el = $("#bk-state"); if (!el) return;
        if (!x.last) {
          el.innerHTML = '<span class="err">No backup has ever run.</span> Everything \u2014 clients, projects, invoices, messages \u2014 exists in one place only. Destination: ' + esc(x.destination) + ".";
          return;
        }
        var when = new Date(x.last.at).toLocaleString("en-GB"), n = x.last.counts || {};
        /* Both halves come from the server. The count is forced to a number
           and the label is escaped: a value that cannot be text cannot carry
           markup, which is cheaper than trusting our own API for ever. */
        var what = Object.keys(n).map(function (k) { return Number(n[k]) + " " + esc(k); }).join(", ");
        if (x.last.error) {
          el.innerHTML = '<span class="err">Last backup FAILED:</span> ' + esc(x.last.error) + " (" + esc(when) + ")";
        } else if (x.stale) {
          el.innerHTML = '<span class="err">Last backup was ' + Number(x.ageHours) + " hours ago</span> (" + esc(when) + "), which is over " + Number(x.staleAfterHours) + ". Something has stopped.";
        } else {
          el.innerHTML = '<span class="ok">Backed up ' + Number(x.ageHours) + " hours ago \u2713</span> " + esc(when) + " to " + esc(x.last.where) + ". " + esc(what) + ".";
        }
      }
      api("admin/backup/status").then(bkPaint).catch(function () {
        var el = $("#bk-state"); if (el) el.innerHTML = '<span class="err">Could not read the backup status.</span>';
      });
      $("#bk-run").onclick = function () {
        $("#bk-msg").textContent = "Backing up\u2026";
        api("admin/backup/run", {}).then(function (r) {
          $("#bk-msg").innerHTML = r.error ? '<span class="err">' + esc(r.error) + "</span>" : '<span class="ok">Done \u2713</span>';
          return api("admin/backup/status").then(bkPaint);
        }).catch(function (e) { $("#bk-msg").innerHTML = '<span class="err">' + esc(e.message) + "</span>"; });
      };
      api("admin/client-email").then(function (x) {
        $("#ce-state").innerHTML = x.ready === "resend" ? '<span class="ok">On ✓ Payment confirmations are emailed from your own domain.</span>'
          : x.ready === "emailjs" ? '<span class="ok">On ✓ Payment confirmations are emailed from your Gmail (via EmailJS).</span>'
          : '<span style="color:var(--warn)">Off. Clients see their dashboard link on screen after paying, but don\'t get an email yet. Add the EmailJS settings in Cloudflare to switch it on.</span>';
      });
      $("#ce-test").onclick = function () {
        var b = this; b.disabled = true; $("#ce-msg").textContent = "Sending…";
        api("admin/client-email/test", { to: $("#ce-to").value }).then(function (x) { $("#ce-msg").innerHTML = '<span class="ok">Test sent ✓ via ' + esc(x.via) + ". Check that inbox (and Spam).</span>"; })
          .catch(function (x) { $("#ce-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; }).finally(function () { b.disabled = false; });
      };
      $("#intl-on").onchange = function () { var on = this.checked; api("admin/paysettings", { intl: on }).then(function () { $("#intl-msg").innerHTML = '<span class="ok">Saved ✓ ' + (on ? "Payment pages now say cards from any country are accepted." : "International card message hidden.") + "</span>"; }); };
      var n = banks.length;
      $("#add-row").onclick = function () { $("#rows").insertAdjacentHTML("beforeend", row({ currency: "USD" }, n++)); };
      $("#rows").addEventListener("click", function (e) { if (e.target.closest("[data-del-row]")) e.target.closest("[data-row]").remove(); });
      $("#save-banks").onclick = function () {
        var list = Array.prototype.map.call(document.querySelectorAll("[data-row]"), function (r) {
          var o = {}; ["id", "label", "currency", "bank", "accountName", "accountNumber", "extra"].forEach(function (k) { o[k] = r.querySelector("[name=" + k + "]").value; }); return o;
        });
        $("#save-msg").textContent = "Saving…";
        api("admin/banks", { banks: list }).then(function (d) { $("#save-msg").innerHTML = '<span class="ok">Saved ✓ ' + d.banks.length + " account(s) now show on your payment pages.</span>"; })
          .catch(function (x) { $("#save-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; });
      };
    });
  }


  /* ---------- reviews: approve, reply, hide ---------- */
  function reviewsView() {
    var box = $("#main");
    box.innerHTML = '<div class="card"><p class="note">Loading reviews…</p></div>';
    api("admin/reviews").then(function (d) {
      var stars = function (n) { return '<span style="color:#C98A00;letter-spacing:1px">' + "★★★★★".slice(0, n) + '<span style="color:var(--line2)">' + "★★★★★".slice(n) + "</span></span>"; };
      var ST = { pending: "Waiting for approval", approved: "Public", hidden: "Hidden" };
      var pendingC = function (r) { return r.comments.filter(function (c) { return c.status === "pending"; }).length; };
      var list = d.reviews.slice().sort(function (a, b) { return (b.status === "pending") - (a.status === "pending") || (pendingC(b) > 0) - (pendingC(a) > 0) || b.at.localeCompare(a.at); });
      var card = function (r) {
        return '<div class="card" style="margin-top:14px;border-left:4px solid ' + (r.status === "pending" ? "#C98A00" : r.status === "approved" ? "#1F5A45" : "#bbb") + '" data-r="' + r.id + '">' +
          '<div class="help"><div><b>' + stars(r.rating) + " " + esc(r.title || "") + '</b><p class="muted" style="margin:4px 0 0">' + esc(r.name) + (r.business ? " · " + esc(r.business) : "") + " · " + esc(r.experienceLabel) + (r.about ? ": <b>" + esc(r.about) + "</b>" : "") + " · " + VX.date(r.at, true) + "</p>" +
          '<p class="muted" style="margin:2px 0 0">' + esc(r.email || "no email") + (r.verified ? ' · <span class="ok">Verified client</span>' : "") + (r.hint && !r.verified ? " · " + esc(r.hint) : "") + "</p></div>" +
          '<span class="note' + (r.status === "approved" ? " ok" : "") + '">' + ST[r.status] + "</span></div>" +
          '<p style="white-space:pre-wrap;margin:10px 0">' + esc(r.text) + "</p>" +
          '<div class="acts">' + (r.status !== "approved" ? '<button class="btn btn-p btn-sm" type="button" data-a="approve">Approve &amp; publish</button>' : "") +
          (r.status !== "hidden" ? '<button class="btn btn-g btn-sm" type="button" data-a="hide">Hide</button>' : "") +
          '<button class="btn btn-g btn-sm" type="button" data-a="verify" data-on="' + (r.verified ? "0" : "1") + '">' + (r.verified ? "Remove verified badge" : "Mark as verified client") + "</button>" +
          '<button class="btn btn-g btn-sm" type="button" data-a="delete">Delete</button></div>' +
          '<label style="display:block;margin-top:12px">Your public reply<textarea rows="2" data-reply placeholder="Thank them, or answer their point. Shown under the review.">' + esc(r.reply ? r.reply.text : "") + '</textarea></label><div class="acts"><button class="btn btn-g btn-sm" type="button" data-a="reply">Save reply</button></div>' +
          (r.comments.length ? '<h4 style="margin:16px 0 6px">Comments (' + r.comments.length + ")</h4>" + r.comments.map(function (c) {
            return '<div style="padding:10px 12px;border:1px solid var(--line,#e4e1d9);border-radius:12px;margin-top:8px" data-c="' + c.id + '"><b>' + esc(c.name) + "</b>" + (c.owner ? " (you)" : "") + (c.verified ? ' <span class="ok">· Verified client</span>' : "") + (c.hint ? ' <span class="err">· ' + esc(c.hint) + "</span>" : "") + ' <span class="muted">· ' + VX.date(c.at, true) + " · " + (c.status === "approved" ? "Public" : c.status === "pending" ? "<b style='color:#C98A00'>Waiting for approval</b>" : "Hidden") + '</span><p style="margin:6px 0;white-space:pre-wrap">' + esc(c.text) + '</p><div class="acts">' +
              (c.status !== "approved" ? '<button class="btn btn-p btn-sm" type="button" data-ca="approve">Approve</button>' : "") + (c.status !== "hidden" ? '<button class="btn btn-g btn-sm" type="button" data-ca="hide">Hide</button>' : "") + '<button class="btn btn-g btn-sm" type="button" data-ca="delete">Delete</button></div></div>';
          }).join("") : "") +
          (r.status === "approved" ? '<label style="display:block;margin-top:12px">Add a comment as Vix Assist<textarea rows="2" data-cm></textarea></label><div class="acts"><button class="btn btn-g btn-sm" type="button" data-a="comment">Post comment</button></div>' : "") +
          '<p class="note" data-msg></p></div>';
      };
      var pend = d.reviews.filter(function (r) { return r.status === "pending"; }).length + d.reviews.reduce(function (s, r) { return s + pendingC(r); }, 0);
      var pub = d.reviews.filter(function (r) { return r.status === "approved"; });
      var avg = pub.length ? (pub.reduce(function (s, r) { return s + r.rating; }, 0) / pub.length).toFixed(1) : "–";
      box.innerHTML = '<div class="card"><div class="help"><div><h2 style="margin:0"><i class="ph ph-star" aria-hidden="true"></i> Reviews &amp; comments</h2><p class="muted">Nothing goes public until you approve it. Clients who are logged in to their dashboard get a "Verified client" badge automatically.</p></div><div class="acts"><a class="btn btn-g btn-sm" href="/reviews.html" target="_blank" rel="noopener">View public page</a></div></div>' +
        '<div class="kpi-row" style="margin-top:12px"><div><span>Waiting for you</span><b>' + pend + '</b></div><div><span>Public reviews</span><b>' + pub.length + '</b></div><div><span>Average rating</span><b>' + avg + "</b></div></div>" +
        '<p class="muted" style="margin-top:12px">Share this link with clients after a call or delivery: <b>vixassist.com/reviews.html#write</b></p></div>' +
        (list.length ? list.map(card).join("") : '<div class="card" style="margin-top:14px"><div class="empty"><i class="ph ph-star" aria-hidden="true"></i>No reviews yet. Send happy clients to vixassist.com/reviews.html#write.</div></div>');
      box.querySelectorAll("[data-r]").forEach(function (el) {
        var id = el.dataset.r, msg = el.querySelector("[data-msg]");
        var send = function (body) { msg.textContent = "Saving…"; return api("admin/reviews", body).then(function () { reviewsView(); poll(); }).catch(function (x) { msg.innerHTML = '<span class="err">' + esc(x.message) + "</span>"; }); };
        el.querySelectorAll("[data-a]").forEach(function (b) {
          b.onclick = function () {
            var a = b.dataset.a;
            if (a === "delete" && !confirm("Delete this review for good?")) return;
            if (a === "reply") return send({ id: id, action: "reply", text: el.querySelector("[data-reply]").value });
            if (a === "comment") return send({ id: id, action: "comment", text: el.querySelector("[data-cm]").value });
            if (a === "verify") return send({ id: id, action: "verify", on: b.dataset.on === "1" });
            send({ id: id, action: a });
          };
        });
        el.querySelectorAll("[data-c]").forEach(function (ce) {
          ce.querySelectorAll("[data-ca]").forEach(function (b) {
            b.onclick = function () { if (b.dataset.ca === "delete" && !confirm("Delete this comment?")) return; send({ id: id, commentId: ce.dataset.c, action: b.dataset.ca }); };
          });
        });
      });
      api("admin/feed/seen", { kind: "review", id: "" }).catch(function () {});
    }).catch(function (x) { box.innerHTML = '<div class="card"><p class="err">' + esc(x.message) + "</p></div>"; });
  }

  /* ---------- notifications: everything new, in bold, live ---------- */
  var ICON = { payment: "ph-currency-circle-dollar", transfer: "ph-bank", brief: "ph-file-text", offer: "ph-gift", founding: "ph-star", overdue: "ph-warning-circle", message: "ph-chat-circle-dots", call: "ph-video-camera", review: "ph-star", assist: "ph-sparkle", payreq: "ph-hand-coins" };
  var NLABEL = { payment: "Payment", transfer: "Bank transfer to confirm", brief: "Brief / enquiry", offer: "Free design request", founding: "Founding client application", overdue: "Payment overdue", message: "Client message", call: "Strategy call", review: "Review", assist: "Dashboard assistant", payreq: "Client asking for an invoice" };
  var lastUnread = null, onBell = false, known = {};
  function chime() {
    try {
      var A = window.AudioContext || window.webkitAudioContext, ctx = new A();
      [880, 1320].forEach(function (f, i) { var o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.type = "sine"; g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.15); g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.15 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.15 + 0.4); o.connect(g); g.connect(ctx.destination); o.start(ctx.currentTime + i * 0.15); o.stop(ctx.currentTime + i * 0.15 + 0.45); });
    } catch (e) {}
  }

  /* ---------- phone push notifications ---------- */
  var IOS = /iphone|ipad|ipod/i.test(navigator.userAgent), STANDALONE = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  var PUSH_OK = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  function phoneBox() {
    var inner;
    if (IOS && !STANDALONE) inner = '<p class="muted" style="margin:6px 0 0">On iPhone: tap the <b>Share</b> button in Safari, choose <b>Add to Home Screen</b>, then open <b>Vix Admin</b> from your home screen and come back here to turn alerts on. (Needs iOS 16.4 or newer.)</p>';
    else if (!PUSH_OK) inner = '<p class="muted" style="margin:6px 0 0">This browser can\'t show phone notifications. On Android use Chrome; on iPhone use Safari and add this page to your Home Screen.</p>';
    else inner = '<div class="acts" style="margin-top:10px"><button class="btn btn-p btn-sm" type="button" id="push-on"><i class="ph ph-device-mobile" aria-hidden="true"></i>Turn on phone notifications</button><button class="btn btn-g btn-sm" type="button" id="push-test" hidden>Send a test notification</button></div><p class="note" id="push-msg" style="margin:8px 0 0"></p>';
    return '<div class="card" style="margin-top:16px;padding:16px 18px"><b><i class="ph ph-bell-ringing" aria-hidden="true"></i> Phone notifications</b>' +
      '<p class="muted" style="margin:4px 0 0">Get a pop-up on this phone for every new quote, payment and client message, even when this page is closed.</p>' +
      inner + '<div id="push-devs"></div></div>';
  }

  /* Which phones are actually registered, and did the last alert reach them.
     The page used to say "Phone notifications on ✓" based only on this
     browser having a subscription object - which stays true after the phone
     has stopped receiving anything. If no device is listed here, no alert
     can arrive, and that is the thing to fix. */
  function drawDevices() {
    var box = $("#push-devs"); if (!box) return;
    api("admin/push/devices").then(function (d) {
      var list = d.devices || [];
      if (!list.length) {
        box.innerHTML = '<p class="note" style="margin:10px 0 0;color:var(--warn)">' +
          "<b>No phone is registered yet, so no alert can reach you.</b> Everything else is working - " +
          "payments, briefs and messages are all recorded and emailed - but nothing will buzz until you " +
          "press the button above on the phone you want alerted. On an iPhone you must add this page to " +
          "your Home Screen first and open it from there.</p>";
        return;
      }
      box.innerHTML = '<p class="rail-h" style="margin:14px 0 6px;padding:0">Registered devices</p>' +
        list.map(function (x) {
          var state = x.lastErr ? '<span class="err">last alert failed: ' + esc(x.lastErr) + "</span>"
            : x.lastOk ? '<span class="ok">last alert delivered ' + VX.date(x.lastOk, true) + "</span>"
            : '<span class="note">registered ' + VX.date(x.at, true) + ", no alert sent yet</span>";
          return '<div class="pr-row" style="margin-top:6px"><div><b>' + esc(x.device) + "</b><span>" + state + "</span></div>" +
            '<div class="acts"><button class="btn btn-g btn-sm" type="button" data-forget="' + esc(x.id) + '">Forget this device</button></div></div>';
        }).join("");
      box.querySelectorAll("[data-forget]").forEach(function (b) {
        b.onclick = function () {
          if (!confirm("Stop sending alerts to this device?")) return;
          api("admin/push/forget", { id: b.dataset.forget }).then(drawDevices);
        };
      });
    }).catch(function () {});
  }
  function keyBytes(k) { var s = atob(k.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((k.length + 3) % 4)); var a = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }
  function wirePhone() {
    var on = $("#push-on"), test = $("#push-test"), msg = $("#push-msg"); if (!on) return;
    navigator.serviceWorker.register("/portal/admin/sw.js", { scope: "/portal/admin/" }).then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (s) {
      if (s && Notification.permission === "granted") { on.innerHTML = '<i class="ph ph-check" aria-hidden="true"></i>Phone notifications on'; test.hidden = false; }
    }).catch(function () {});
    on.onclick = function () {
      on.disabled = true; msg.textContent = "Setting up…";
      Notification.requestPermission().then(function (p) {
        if (p !== "granted") throw new Error("Notifications are blocked. Allow them for this site in your phone's browser settings, then try again.");
        return Promise.all([navigator.serviceWorker.register("/portal/admin/sw.js", { scope: "/portal/admin/" }).then(function () { return navigator.serviceWorker.ready; }), api("admin/push/key")]);
      }).then(function (r) {
        var reg = r[0], key = r[1].key;
        return reg.pushManager.getSubscription().then(function (old) { return old || reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }); });
      }).then(function (sub) {
        return api("admin/push/subscribe", { subscription: sub.toJSON(), device: (IOS ? "iPhone" : /android/i.test(navigator.userAgent) ? "Android" : "Computer") });
      }).then(function () {
        on.innerHTML = '<i class="ph ph-check" aria-hidden="true"></i>Phone notifications on'; test.hidden = false;
        msg.textContent = "Done! Sending you a test notification now…";
        return api("admin/push/test", {});
      }).then(function (d) { msg.textContent = d && d.sent ? "Test sent ✓ You should see it on this phone in a few seconds." : "Saved, but the test didn't send. Try 'Send a test notification'."; on.disabled = false; })
        .catch(function (e) { msg.textContent = e.message; on.disabled = false; });
    };
    test.onclick = function () { msg.textContent = "Sending…"; api("admin/push/test", {}).then(function (d) { msg.textContent = d.sent ? "Test sent to " + d.sent + " device" + (d.sent > 1 ? "s" : "") + " ✓" : "No device received it. Tap 'Turn on phone notifications' again."; drawDevices(); }); };
  }
  function poll() {
    return api("admin/feed").then(function (d) {
      $("#bell-n").hidden = !d.unread; $("#bell-n").textContent = d.unread;
      var rv = d.items.filter(function (i) { return i.kind === "review" && i.unread; }).length; $("#rev-n").hidden = !rv; $("#rev-n").textContent = rv;
      /* Payments carries a count of what is WAITING ON PROMISE - a transfer
         to confirm, an overdue instalment, a client asking to be billed -
         not of payments that simply happened. A badge for things that need
         no action is a badge you learn to ignore. */
      var pn = d.items.filter(function (i) { return (i.kind === "transfer" || i.kind === "overdue" || i.kind === "payreq") && i.unread; }).length;
      if ($("#pay-n")) { $("#pay-n").hidden = !pn; $("#pay-n").textContent = pn; }
      document.title = (d.unread ? "(" + d.unread + ") " : "") + "Admin · Vix Assist";
      var fresh = d.items.filter(function (i) { return i.unread && !known[i.kind + i.id]; });
      if (lastUnread !== null && fresh.length) {
        chime();
        if (window.Notification && Notification.permission === "granted") fresh.slice(0, 3).forEach(function (i) { try { new Notification(NLABEL[i.kind] + ": " + i.title, { body: i.sub, icon: "/brand/favicon.svg", tag: i.kind + i.id }); } catch (e) {} });
      }
      d.items.forEach(function (i) { known[i.kind + i.id] = true; });
      lastUnread = d.unread;
      if (onBell) drawBell(d, fresh);
      return d;
    }).catch(function () {});
  }
  function bell() {
    onBell = true;
    $("#main").innerHTML = '<div class="card"><p class="note">Loading notifications…</p></div>';
    poll();
  }
  function drawBell(d, fresh) {
    if (!onBell) return;
    var freshIds = {}; (fresh || []).forEach(function (i) { freshIds[i.kind + i.id] = 1; });
    var count = function (k) { return d.items.filter(function (i) { return i.kind === k && i.unread; }).length; };
    var perm = window.Notification ? Notification.permission : "unsupported";
    $("#main").innerHTML = '<div class="card"><div class="help"><div><h2 style="margin:0"><i class="ph ph-bell-ringing" aria-hidden="true"></i> Notifications</h2><p class="muted">New payments, briefs, messages and reviews, newest first. Updates every 30 seconds.</p></div>' +
      '<div class="acts">' + (perm === "default" ? '<button class="btn btn-p btn-sm" type="button" id="alerts-on"><i class="ph ph-bell-simple-ringing" aria-hidden="true"></i>Turn on pop-up alerts</button>' : perm === "granted" ? '<span class="note ok">Pop-up alerts on ✓</span>' : "") +
      '<button class="btn btn-g btn-sm" type="button" id="all-read">Mark all as read</button></div></div>' + phoneBox() +
      '<div class="kpi-row" style="margin-top:16px"><div><span>Payments</span><b>' + (count("payment") + count("transfer") + count("overdue")) + '</b></div><div><span>Briefs &amp; founding</span><b>' + (count("brief") + count("founding")) + '</b></div><div><span>Free design requests</span><b>' + count("offer") + '</b></div><div><span>Client messages</span><b>' + count("message") + '</b></div><div><span>Assistant: help &amp; upgrades</span><b>' + count("assist") + '</b></div><button type="button" id="kpi-rev" style="text-align:left;cursor:pointer;font:inherit;color:inherit"><span>Reviews to approve</span><b>' + count("review") + "</b></button></div>" +
      '<div class="feed-list">' + (d.items.map(function (i) {
        return '<button type="button" class="nf k-' + i.kind + (i.unread ? " unread" : "") + (freshIds[i.kind + i.id] ? " fresh" : "") + '" data-kind="' + i.kind + '" data-id="' + esc(i.id) + '" data-client="' + esc(i.clientId || "") + '"><span class="ic"><i class="ph-fill ' + ICON[i.kind] + '" aria-hidden="true"></i></span><div><b>' + esc(i.title) + "</b><span>" + esc(NLABEL[i.kind] + " · " + i.sub) + "</span></div><time>" + VX.date(i.at, true) + "</time></button>";
      }).join("") || '<div class="empty"><i class="ph ph-bell-simple" aria-hidden="true"></i>Nothing yet. New payments, briefs and messages will appear here in bold.</div>') + "</div></div>";
    var on = $("#alerts-on"); if (on) on.onclick = function () { Notification.requestPermission().then(function () { poll(); }); };
    $("#all-read").onclick = function () { api("admin/feed/seen", { all: true }).then(poll); };
    $("#kpi-rev").onclick = function () { onBell = false; reviewsView(); };
    wirePhone();
    drawDevices();
    $("#main").querySelectorAll(".nf").forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.kind, id = b.dataset.id, cid = b.dataset.client;
        var go = function () { onBell = false; if (k === "payreq") { askToLink(id, cid); } else if (k === "transfer" || k === "overdue") { payments(); } else if (k === "brief" || k === "offer" || k === "founding") { inbox(); } else if (k === "call") { callsView(); } else if (k === "review") { reviewsView(); } else if ((k === "message" || k === "assist") && cid) { sel = null; refresh().then(function () { drawList(); chats(cid); }); } else if (cid) { sel = cid; refresh(true).then(function () { drawList(); showClient(cid); }); } };
        if (k === "message") go(); else api("admin/feed/seen", { kind: k, id: id }).then(go, go);
      };
    });
  }
  ["#new-btn", "#inbox-btn", "#pay-btn", "#set-btn", "#chat-btn"].forEach(function (s) { $(s).addEventListener("click", function () { onBell = false; }); });
  ["#new-btn", "#inbox-btn", "#pay-btn", "#set-btn", "#bell-btn"].forEach(function (s) { $(s).addEventListener("click", function () { onChats = false; }); });
  $("#clist").addEventListener("click", function () { onChats = false; });
  $("#clist").addEventListener("click", function () { onBell = false; });
  setInterval(function () { if (!$("#app").hidden) poll(); }, 30000);

  /* ---------- payments: secure payment links ---------- */
  function payments() {
    $("#main").innerHTML = ""; $("#main").appendChild($("#pay-tpl").content.cloneNode(true));
    var list = document.createElement("div"); list.className = "card"; list.style.marginTop = "16px"; list.innerHTML = '<p class="note">Loading payment links…</p>'; $("#main").appendChild(list);
    function load() {
      api("admin/payreqs").then(function (d) {
        list.innerHTML = '<h2><i class="ph ph-receipt" aria-hidden="true"></i>Payment links</h2>' + (d.ready ? "" : '<p class="note" style="color:var(--warn)">No payment provider is connected yet. You can create links, but clients can\'t pay until a provider key is set in Cloudflare.</p>') +
          '<div style="display:grid;gap:8px">' + (d.requests.map(function (q) {
            var link = location.origin + "/pay/?r=" + q.id;
            var claimed = q.status !== "cancelled" && q.transfer;
            var items = q.plan ? q.plan.items : null, paidAmt = items ? items.filter(function (x) { return x.status === "paid"; }).reduce(function (n, x) { return n + x.amount; }, 0) : (q.status === "paid" ? q.total : 0);
            var part = q.status === "paid" && items && paidAmt < q.total, nxt = items ? items.filter(function (x) { return x.status !== "paid"; })[0] : null;
            var overdue = part && nxt && /^\d{4}-/.test(nxt.due) && new Date(nxt.due + "T23:59:59").getTime() < Date.now();
            var stTxt = claimed ? "transfer sent · check your bank" : part ? (overdue ? "overdue" : "part-paid") : q.status;
            var planTxt = q.plan && q.plan.type !== "full" ? (q.plan.type === "half" ? "Half now, half on delivery" : q.plan.count + " instalments every " + q.plan.interval + " days") : "";
            return '<div class="pr-row"' + (claimed || overdue ? ' style="border-color:rgba(255,209,102,.5)"' : "") + '><div><b>' + esc(q.business || q.name) + " · " + VX.money(q.total, q.currency) + ' <span class="st ' + (claimed || part ? "pending" : q.status) + '">' + stTxt + "</span></b>" +
              (planTxt ? '<span style="display:block">' + esc(planTxt + " · paid " + VX.money(paidAmt, q.currency) + " of " + VX.money(q.total, q.currency) + (nxt ? " · next " + VX.money(nxt.amount, q.currency) + (nxt.due === "delivery" ? " on delivery" : nxt.due === "now" ? " now" : " due " + nxt.due) : " · paid in full ✓")) + "</span>" : "") + "<span>" + esc(q.email) + " · created " + VX.date(q.createdAt) + (q.paidAt ? " · paid " + VX.date(q.paidAt, true) + (q.channel ? " by " + esc(q.channel) : "") + (q.clientEmailed ? " · confirmation emailed ✓" : q.clientEmailError ? " · confirmation not emailed" : "") : "") + "</span></div>" +
              (claimed ? '<span style="display:block;color:var(--warn)">' + esc("Sent to the " + (q.transfer.currency || "?") + " account" + (q.transfer.payer ? " by " + q.transfer.payer : "") + " · ref VIX-" + q.id.slice(0, 6).toUpperCase() + " · " + VX.date(q.transfer.at, true)) + "</span>" : "") +
              '<div class="acts">' + (q.status === "pending" || claimed || part ? '<button class="btn btn-p btn-sm" type="button" data-confirm="' + q.id + '">Confirm received' + (part && nxt ? " (" + VX.money(nxt.amount, q.currency) + ")" : "") + '</button><button class="btn btn-g btn-sm" type="button" data-copy="' + esc(link) + '">Copy ' + (part ? "pay link" : "link") + "</button>" : "") + (q.status === "pending" ? '<button class="btn btn-g btn-sm" type="button" data-cancel="' + q.id + '">Cancel</button>' : "") + (q.clientId ? '<button class="btn btn-g btn-sm" type="button" data-client="' + q.clientId + '">Open client</button>' : "") + "</div></div>";
          }).join("") || '<p class="note">No payment links yet.</p>') + "</div>";
        list.querySelectorAll("[data-copy]").forEach(function (b) { b.onclick = function () { navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = "Copied ✓"; }); }; });
        list.querySelectorAll("[data-confirm]").forEach(function (b) {
          b.onclick = function () {
            if (!confirm("Only confirm once you can SEE the money in your bank or Cleva account. Start this client's project now?")) return;
            b.disabled = true;
            api("admin/payreqs/confirm", { id: b.dataset.confirm }).then(function (d) {
              if (d.instalment) { alert("Payment of " + VX.money(d.amount, d.currency) + " confirmed." + (d.fullyPaid ? " The client has now paid in full and their files are unlocked." : " The client's dashboard is updated.")); load(); return; }
              sel = d.client.id; refresh();
              kickoff(d.client, d.services.map(function (s) { return { type: s.type, title: s.title, amount: s.amount }; }), d.total, d.invite, d.loginUrl, d);
            }).catch(function (x) { alert(x.message); b.disabled = false; });
          };
        });
        list.querySelectorAll("[data-cancel]").forEach(function (b) { b.onclick = function () { if (confirm("Cancel this payment link? The client won't be able to pay with it.")) api("admin/payreqs/cancel", { id: b.dataset.cancel }).then(load); }; });
        list.querySelectorAll("[data-client]").forEach(function (b) { b.onclick = function () { sel = b.dataset.client; refresh(true).then(function () { drawList(); showClient(sel); }); }; });
      }).catch(function (x) { list.innerHTML = '<p class="err">' + esc(x.message) + "</p>"; });
    }
    load();
    $("#pay-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target, services = [];
      ["website", "system", "tiktok", "other"].forEach(function (t) {
        if (f[t].checked) services.push({ type: t, amount: f[t + "_amount"].value, eta: f[t + "_eta"] ? f[t + "_eta"].value : "", title: t === "other" ? f.other_title.value : "" });
      });
      if (!f.name.value.trim() || !f.email.value.trim()) { $("#pay-err").textContent = "Name and email are required."; return; }
      if (!services.length || services.some(function (s) { return !(+s.amount > 0); })) { $("#pay-err").textContent = "Tick at least one service and give each ticked service an amount."; return; }
      var btn = f.querySelector("button[type=submit]"); btn.disabled = true; $("#pay-err").textContent = "";
      api("admin/payreqs", { name: f.name.value, email: f.email.value, business: f.business.value, whatsapp: f.whatsapp.value, currency: f.currency.value, note: f.note.value, services: services })
        .then(function (d) {
          var q = d.request, first = q.name.split(" ")[0], amount = VX.money(q.total, q.currency);
          var msg = "Hi " + first + ", thank you for choosing Vix Assist! 🙏\n\nHere is your secure payment link for " + amount + ":\n" + d.link + "\n\nYou can pay securely by card on that page. As soon as payment is confirmed, your project starts and you'll get access to your client dashboard.\n\n– Promise, Vix Assist";
          var gmail = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(q.email) + "&su=" + encodeURIComponent("Your payment link: " + (q.business || "your project") + " | Vix Assist") + "&body=" + encodeURIComponent(msg);
          var box = document.createElement("div"); box.className = "card result"; box.style.marginTop = "16px";
          box.innerHTML = '<h2 class="ok"><i class="ph-fill ph-check-circle" aria-hidden="true"></i>Payment link ready: ' + esc(amount) + '</h2><label>Link<input readonly value="' + esc(d.link) + '"></label><label>Message<textarea readonly style="min-height:150px">' + esc(msg) + "</textarea></label>" +
            '<div class="acts">' + VX.waBtn(q.whatsapp, msg, "") +
            '<a class="btn btn-p" target="_blank" rel="noopener" href="' + esc(gmail) + '"><i class="ph ph-envelope-simple" aria-hidden="true"></i>Send by Gmail</a><button class="btn btn-g" type="button" id="pl-copy">Copy link</button><a class="btn btn-g" target="_blank" rel="noopener" href="' + esc(d.link) + '">Preview</a></div>';
          f.after(box); f.reset(); btn.disabled = false; load();
          box.querySelector("#pl-copy").onclick = function () { navigator.clipboard.writeText(d.link).then(function () { box.querySelector("#pl-copy").textContent = "Copied ✓"; }); };
          box.scrollIntoView({ behavior: "smooth", block: "center" });
        }).catch(function (x) { $("#pay-err").textContent = x.message; btn.disabled = false; });
    });
  }

  /* A client asked to be billed: open the payment form with everything we
     already know filled in, and mark the request handled so it stops
     sitting in the queue. The amount they suggested goes in as "other" with
     their own words as the title - it is a starting point for Promise, not
     a price the client got to set. */
  function askToLink(askId, clientId) {
    markNav("#pay-btn");
    payments();
    api("admin/feed").then(function (d) {
      var it = d.items.filter(function (i) { return i.kind === "payreq" && i.id === askId; })[0];
      var c = clients.filter(function (x) { return x.id === clientId; })[0];
      var f = $("#pay-form"); if (!f) return;
      if (c) { f.name.value = c.name || ""; f.email.value = c.email || ""; f.business.value = c.business || ""; f.whatsapp.value = c.whatsapp || ""; }
      if (it) {
        var what = String(it.sub || "").split(" · ")[0];
        f.other.checked = true;
        f.other_title.value = what.slice(0, 80);
        var m = String(it.title).match(/:\s*\D*([\d,]+)/);
        if (m) f.other_amount.value = m[1].replace(/,/g, "");
        f.note.value = "For: " + what;
      }
      var box = document.createElement("p");
      box.className = "panel-note";
      box.innerHTML = "This is prefilled from " + esc(c ? c.name : "the client") +
        "'s request. Check the amount before you create the link - they only said what they expected to pay.";
      f.querySelector("h2").after(box);
      f.scrollIntoView({ behavior: "smooth", block: "center" });
      api("admin/payasks/done", { id: askId }).then(poll).catch(function () {});
    }).catch(function () {});
  }

  /* ---------- inbox: briefs & enquiries from the websites ---------- */
  function countInbox() {
    return api("admin/briefs").then(function (d) {
      var n = d.briefs.filter(function (b) { return !b.read; }).length;
      $("#inbox-n").hidden = !n; $("#inbox-n").textContent = n; return d;
    });
  }
  function inbox() {
    $("#main").innerHTML = '<div class="card"><p class="note">Loading…</p></div>';
    countInbox().then(function (d) {
      var head = '<div class="card"><div class="help"><div><h2 style="margin:0"><i class="ph ph-tray" aria-hidden="true"></i> Inbox</h2><p class="muted">Every brief and enquiry from both websites, newest first.</p></div>' +
        '<div class="acts"><button class="btn btn-g btn-sm" type="button" id="test-mail"><i class="ph ph-envelope-simple" aria-hidden="true"></i>Send a test email</button></div></div>' +
        (d.emailReady ? '<p class="note ok" id="mail-state">Email delivery is on: new briefs are also emailed to vixautomations@gmail.com.</p>' : '<p class="note" id="mail-state" style="color:var(--warn)">Email delivery is not set up yet (RESEND_API_KEY missing). Briefs are saved here, but not emailed.</p>') + "</div>";
      var list = d.briefs.map(function (b) {
        return '<div class="card" style="margin-top:12px' + (b.read ? ";opacity:.75" : "") + '"><div class="help"><div><h2 style="margin:0">' + (b.read ? "" : '<span class="pill-new" style="margin:0 8px 0 0">New</span>') + esc(b.subject) + '</h2><p class="muted">' + esc([b.name, b.business, b.email, b.whatsapp].filter(Boolean).join(" · ")) + " · " + VX.date(b.at, true) + " · via " + esc(b.source) + (b.emailed ? " · emailed ✓" : " · not emailed") + "</p></div></div>" +
          '<details class="box" style="margin-top:12px"' + (b.read ? "" : " open") + '><summary>Full message</summary><div><pre style="white-space:pre-wrap;margin:0;font:inherit;font-size:14px;color:var(--mute)">' + esc(b.text) + "</pre></div></details>" +
          ((b.replies || []).length ? '<div class="chat" style="margin-top:12px;max-height:none">' + b.replies.map(function (r) { return '<div class="msg mine">' + esc(r.text) + "<time>You · " + VX.date(r.at, true) + (r.emailed ? " · emailed ✓" : " · not emailed") + (r.chat ? " · in their dashboard ✓" : "") + "</time></div>"; }).join("") + "</div>" : "") +
          (b.email ? '<form class="reply-box" data-rf="' + b.id + '" hidden style="margin-top:12px"><label>Reply to ' + esc(b.name) + " (" + esc(b.email) + ')<textarea name="text" rows="6" required placeholder="Write your reply…">Hi ' + esc((b.name || "").split(" ")[0]) + ',\n\nThank you for your message.\n\n</textarea></label><div class="acts" style="margin-top:10px"><button class="btn btn-p btn-sm" type="submit"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Send email</button><button class="btn btn-g btn-sm" type="button" data-cx>Cancel</button></div><p class="note" data-rmsg style="margin:8px 0 0"></p></form>' : "") +
          '<div class="acts" style="margin-top:12px">' +
          (b.email ? '<button class="btn btn-p btn-sm" type="button" data-reply="' + b.id + '"><i class="ph ph-envelope-simple" aria-hidden="true"></i>Reply by email</button>' : "") +
          VX.waBtn(b.whatsapp, "", " btn-sm") +
          '<button class="btn btn-g btn-sm" type="button" data-read="' + b.id + '" data-v="' + (!b.read) + '">' + (b.read ? "Mark unread" : "Mark as read") + "</button>" +
          '<button class="btn btn-g btn-sm" type="button" data-del="' + b.id + '">Delete</button></div></div>';
      }).join("");
      $("#main").innerHTML = head + (list || '<div class="card" style="margin-top:12px"><div class="empty"><i class="ph ph-tray" aria-hidden="true"></i>No briefs yet. They\'ll appear here as soon as someone sends one.</div></div>');
      $("#test-mail").onclick = function () {
        var b = this; b.disabled = true;
        api("admin/test-email", {}).then(function () { $("#mail-state").innerHTML = '<span class="ok">Test email sent ✓ Check vixautomations@gmail.com (and the Spam folder).</span>'; })
          .catch(function (x) { $("#mail-state").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; }).finally(function () { b.disabled = false; });
      };
      $("#main").querySelectorAll("[data-read]").forEach(function (b) { b.onclick = function () { api("admin/briefs", { id: b.dataset.read, read: b.dataset.v === "true" }).then(inbox); }; });
      $("#main").querySelectorAll("[data-reply]").forEach(function (b) {
        b.onclick = function () { var f = $("#main").querySelector('[data-rf="' + b.dataset.reply + '"]'); f.hidden = false; var t = f.text; t.focus(); t.setSelectionRange(t.value.length, t.value.length); };
      });
      $("#main").querySelectorAll("[data-rf]").forEach(function (f) {
        f.querySelector("[data-cx]").onclick = function () { f.hidden = true; };
        f.addEventListener("submit", function (e) {
          e.preventDefault();
          var btn = f.querySelector("button[type=submit]"), out = f.querySelector("[data-rmsg]"), brief = d.briefs.find(function (x) { return x.id === f.dataset.rf; });
          btn.disabled = true; out.textContent = "Sending…";
          api("admin/briefs/reply", { id: f.dataset.rf, text: f.text.value }).then(function (r) {
            if (r.emailed) { out.innerHTML = '<span class="ok">Sent to ' + esc(brief.email) + " ✓" + (r.chat ? " Also added to their dashboard chat." : "") + "</span>"; setTimeout(inbox, 1800); return; }
            var gm = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(brief.email) + "&su=" + encodeURIComponent("Re: " + brief.subject) + "&body=" + encodeURIComponent(f.text.value + "\n\nBest regards,\nPromise Felix Onome\nVix Assist");
            out.innerHTML = (r.chat ? '<span class="ok">Added to their dashboard chat ✓</span> ' : "") + '<span style="color:var(--warn)">Automatic email isn\'t set up yet (' + esc(r.emailError || "client emails off") + ').</span> <a class="btn btn-p btn-sm" target="_blank" rel="noopener" href="' + esc(gm) + '">Send it from Gmail (1 tap)</a>';
            btn.disabled = false;
          }).catch(function (x) { out.innerHTML = '<span class="err">' + esc(x.message) + "</span>"; btn.disabled = false; });
        });
      });
      $("#main").querySelectorAll("[data-del]").forEach(function (b) { b.onclick = function () { if (confirm("Delete this message?")) api("admin/briefs", { id: b.dataset.del, delete: true }).then(inbox); }; });
    }).catch(function (x) { $("#main").innerHTML = '<div class="card"><p class="err">' + esc(x.message) + "</p></div>"; });
  }


  /* ---------- chats ---------- */
  var onChats = false, chatSel = null, chatTimer = null;
  function convos() {
    var list = [];
    clients.forEach(function (c) { c.projects.forEach(function (p) { var ms = p.messages || [], last = ms[ms.length - 1]; list.push({ c: c, p: p, last: last, at: last ? last.at : p.paidAt || c.createdAt }); }); });
    return list.sort(function (a, b) { return (b.p.unreadAdmin || 0) - (a.p.unreadAdmin || 0) || String(b.at).localeCompare(String(a.at)); });
  }
  function chats(clientId) {
    onChats = true; onBell = false;
    if (clientId) { var f = convos().find(function (x) { return x.c.id === clientId; }); if (f) chatSel = f.p.id; }
    drawChats(true);
    clearInterval(chatTimer);
    chatTimer = setInterval(function () { if (!onChats || $("#app").hidden) { clearInterval(chatTimer); return; } refresh().then(function () { if (onChats) drawChats(false); }); }, 15000);
  }
  function drawChats(scroll) {
    var all = convos();
    if (!all.length) { $("#main").innerHTML = '<div class="card"><h2 style="margin:0"><i class="ph ph-chats-circle" aria-hidden="true"></i> Chats</h2><div class="empty"><i class="ph ph-chat-teardrop-text" aria-hidden="true"></i>No clients yet. Once you add a client, you can chat with them here and they\'ll see it on their dashboard.</div></div>'; return; }
    if (!chatSel || !all.some(function (x) { return x.p.id === chatSel; })) chatSel = all[0].p.id;
    var cur = all.find(function (x) { return x.p.id === chatSel; });
    var draft = $("#chat-text") ? $("#chat-text").value : "";
    var listH = all.map(function (x) {
      return '<button type="button" class="citem" data-cv="' + x.p.id + '" aria-current="' + (x.p.id === chatSel) + '"><b>' + esc(x.c.name) + (x.p.unreadAdmin && x.p.id !== chatSel ? '<span class="dot-r">' + x.p.unreadAdmin + "</span>" : "") + "</b><span>" + esc((x.c.business ? x.c.business + " · " : "") + x.p.title) + "</span><span>" + (x.last ? esc((x.last.from === "vix" ? "You: " : "") + x.last.text.slice(0, 60)) : "No messages yet") + "</span></button>";
    }).join("");
    var ms = cur.p.messages || [];
    var thread = ms.length ? ms.map(function (m) { return '<div class="msg ' + (m.from === "vix" ? "mine" : "them") + '">' + esc(m.text) + "<time>" + (m.from === "vix" ? "You" : esc(cur.c.name.split(" ")[0])) + " · " + VX.date(m.at, true) + "</time></div>"; }).join("") : '<div class="empty"><i class="ph ph-chat-teardrop-text" aria-hidden="true"></i>Say hello 👋 Your message appears on ' + esc(cur.c.name.split(" ")[0]) + "'s dashboard straight away" + (cur.c.activated ? "" : " (they haven't created their dashboard yet, so it's also emailed when email is set up)") + ".</div>";
    $("#main").innerHTML = '<div class="card"><div class="help"><div><h2 style="margin:0"><i class="ph ph-chats-circle" aria-hidden="true"></i> Chats</h2><p class="muted">Messages you send here appear instantly on the client\'s dashboard. New replies show up here automatically.</p></div></div>' +
      '<div class="chats"><div class="clist chat-list">' + listH + '</div><div class="chat-pane"><div class="chat-head"><b>' + esc(cur.c.name) + "</b><span>" + esc([cur.c.business, cur.p.title, cur.c.email].filter(Boolean).join(" · ")) + '</span></div><div class="chat" id="chat-thread">' + thread + '</div><form class="send" id="chat-form"><textarea id="chat-text" name="text" rows="2" placeholder="Message ' + esc(cur.c.name.split(" ")[0]) + '…" required></textarea><button class="btn btn-p" type="submit"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Send</button></form><p class="note" id="chat-msg" style="margin:6px 0 0"></p></div></div></div>';
    $("#chat-text").value = draft;
    var th = $("#chat-thread"); th.scrollTop = th.scrollHeight;
    $("#main").querySelector(".chat-list").onclick = function (e) { var b = e.target.closest("[data-cv]"); if (b) { chatSel = b.dataset.cv; $("#chat-text").value = ""; drawChats(true); } };
    if (cur.p.unreadAdmin) api("admin/read", { projectId: cur.p.id }).then(function () { cur.p.unreadAdmin = 0; drawList(); }).catch(function () {});
    $("#chat-text").addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey && window.innerWidth > 760) { e.preventDefault(); $("#chat-form").requestSubmit(); } });
    $("#chat-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var t = $("#chat-text"), btn = e.target.querySelector("button"); if (!t.value.trim()) return;
      btn.disabled = true;
      api("admin/post", { projectId: cur.p.id, text: t.value, kind: "message" }).then(function (d) {
        t.value = "";
        return refresh().then(function () { drawChats(true); $("#chat-msg").innerHTML = d.emailed ? '<span class="ok">Sent ✓ Also emailed to ' + esc(cur.c.email) + "</span>" : '<span class="ok">Sent to their dashboard ✓</span>' + (d.emailError ? ' <span class="muted">(email copy not sent: ' + esc(d.emailError) + ")</span>" : ""); });
      }).catch(function (x) { $("#chat-msg").innerHTML = '<span class="err">' + esc(x.message) + "</span>"; btn.disabled = false; });
    });
  }
  function refresh(keep) {
    return api("admin/clients").then(function (d) {
      clients = d.clients; drawList();
      if (keep && sel) showClient(sel);
    });
  }
  function drawList() {
    var tot = clients.reduce(function (n, c) { return n + c.projects.reduce(function (m, p) { return m + (p.unreadAdmin || 0); }, 0); }, 0);
    $("#chat-n").hidden = !tot; $("#chat-n").textContent = tot;
    $("#clist").innerHTML = clients.length ? clients.map(function (c) {
      var unread = c.projects.reduce(function (n, p) { return n + (p.unreadAdmin || 0); }, 0);
      return '<button type="button" class="citem" data-id="' + c.id + '" aria-current="' + (c.id === sel) + '"><b>' + esc(c.name) + (unread ? '<span class="dot-r">' + unread + "</span>" : "") + "</b><span>" + esc(c.business || c.email) + " · " + c.projects.map(function (p) { return (VX.TYPE[p.type] || VX.TYPE.other).label; }).join(", ") + (c.activated ? "" : " · not activated") + "</span></button>";
    }).join("") : '<p class="note">No clients yet. Click "New paid client" when your first payment arrives.</p>';
    $("#clist").onclick = function (e) { var b = e.target.closest("[data-id]"); if (b) { sel = b.dataset.id; drawList(); showClient(sel); } };
  }

  /* ---------- new client ---------- */
  function newForm() {
    $("#main").innerHTML = ""; $("#main").appendChild($("#new-tpl").content.cloneNode(true));
    $("#new-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var f = e.target, services = [];
      ["website", "system", "tiktok", "other"].forEach(function (t) {
        if (f[t].checked) services.push({ type: t, amount: f[t + "_amount"].value, eta: f[t + "_eta"] ? f[t + "_eta"].value : "", title: t === "other" ? f.other_title.value : "" });
      });
      if (!f.name.value.trim() || !f.email.value.trim()) { $("#new-err").textContent = "Name and email are required."; return; }
      if (!services.length) { $("#new-err").textContent = "Tick at least one service."; return; }
      var btn = f.querySelector("button[type=submit]"); btn.disabled = true;
      api("admin/clients", { name: f.name.value, email: f.email.value, business: f.business.value, whatsapp: f.whatsapp.value, currency: f.currency.value, services: services })
        .then(function (d) {
          sel = d.client.id;
          var total = services.reduce(function (n, s) { return n + (+s.amount || 0); }, 0);
          kickoff(d.client, services, total, d.invite, d.loginUrl, d);
          refresh();
        }).catch(function (x) { $("#new-err").textContent = x.message; btn.disabled = false; });
    });
  }

  function kickoff(c, services, total, invite, loginUrl, res) {
    res = res || {};
    var first = c.name.split(" ")[0];
    var names = services.map(function (s) { return s.title || LABEL[s.type]; });
    var list = names.length > 1 ? names.slice(0, -1).join(", ") + " and " + names[names.length - 1] : names[0];
    var subject = "Your " + list + " project has started 🚀 | Vix Assist";
    var body = "Hi " + first + ",\n\n" +
      (total ? "Thank you for your payment of " + VX.money(total, c.currency) + ". Your " + list + " project has officially started!" : "Your free " + list + " project has officially started! We'll share your first design preview on your dashboard for you to review.") + "\n\n" +
      (invite ? "Create your private client dashboard here:\n" + invite + "\n\n(This link works once and lasts 14 days.)\n\n" : "Log in to your client dashboard here:\n" + loginUrl + "\n\n") +
      "On your dashboard you can:\n• See exactly where your project is, step by step\n• Read every update from our team\n• Download your website and files the moment they're ready\n• Track your growth numbers\n• Send us questions or change requests\n\n" +
      "We'll be in touch shortly with your next steps. If you need anything, just reply to this email or message us on WhatsApp: +44 7723 149573.\n\n" +
      "Welcome aboard,\nPromise Felix Onome\nVix Assist\nhttps://vixassist.com";
    var gmail = "https://mail.google.com/mail/?view=cm&fs=1&to=" + encodeURIComponent(c.email) + "&su=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
    var waText = "Hi " + first + ", " + (total ? "thank you for your payment! " : "great news! ") + "Your " + list + " project has officially started 🚀\n\n" + (invite ? "Create your client dashboard here to track progress and receive your deliveries:\n" + invite : "Track your progress here:\n" + loginUrl) + "\n\nWe've also sent this to your email.\n– Promise, Vix Assist";
    $("#main").innerHTML = '<div class="card result"><h2 class="ok"><i class="ph-fill ph-check-circle" aria-hidden="true"></i>' + esc(c.name) + "'s project has started</h2>" +
      (res.clientEmailed ? '<p class="ok" style="margin:0"><i class="ph-fill ph-envelope-simple-open" aria-hidden="true"></i> Payment confirmation and dashboard link emailed to ' + esc(c.email) + ' automatically. You can also send it on WhatsApp below.</p>'
        : '<p class="muted" style="margin:0">Send the kickoff message: the email opens in Gmail, ready to send from your own inbox.' + (res.clientEmailError ? ' <span style="color:var(--warn)">(Automatic email not sent: ' + esc(res.clientEmailError) + ")</span>" : "") + "</p>") +
      '<label>Subject<input readonly value="' + esc(subject) + '"></label><label>Email<textarea readonly>' + esc(body) + "</textarea></label>" +
      '<div class="acts"><a class="btn btn-p" target="_blank" rel="noopener" href="' + esc(gmail) + '"><i class="ph ph-envelope-simple" aria-hidden="true"></i>Open in Gmail</a>' +
      VX.waBtn(c.whatsapp, waText, "") +
      '<button class="btn btn-g" type="button" id="copy"><i class="ph ph-copy" aria-hidden="true"></i>Copy email</button>' +
      '<button class="btn btn-g" type="button" id="open-c">Open client</button></div></div>';
    $("#copy").onclick = function () { navigator.clipboard.writeText(body).then(function () { $("#copy").textContent = "Copied ✓"; }); };
    $("#open-c").onclick = function () { showClient(c.id); };
  }


  /* ---------- software plan and social workspace ----------
   *
   * The one field on this page that can do real damage. A client's social
   * workspace id decides WHOSE accounts their posts land in, and there is no
   * way to guess it or derive it - so the server refuses an over-long paste
   * outright rather than trimming it to something valid-looking, and refuses
   * an id already linked to another client, naming them. Both refusals are
   * shown here verbatim, because "saved" over a silently wrong id is the
   * failure that posts one client's content to another's audience.
   */
  function planPanel(c) {
    var ends = c.planEndsAt ? new Date(c.planEndsAt) : null;
    var live = ends && ends.getTime() > Date.now();
    var trialEnds = c.trialEndsAt ? new Date(c.trialEndsAt) : null;
    var trialing = trialEnds && trialEnds.getTime() > Date.now();
    var state = live ? (c.plan === "pro" ? "Pro" : "Starter") + " until " + VX.date(c.planEndsAt)
      : c.planEndsAt ? "Plan ended " + VX.date(c.planEndsAt)
      : "No software plan";
    return '<div class="card" id="plan-panel"><div class="help"><div>' +
      '<h2 style="margin:0">Software plan</h2>' +
      '<p class="muted" style="margin:4px 0 0">' + esc(state) +
        (trialing ? ' · <span class="ok">trial until ' + esc(VX.date(c.trialEndsAt)) + "</span>" : "") +
        (c.socialLinked ? ' · <span class="ok">social workspace linked</span>' : ' · <span class="muted">no social workspace</span>') +
      "</p></div></div>" +
      '<div class="pp-grid">' +
        '<label>Plan<select id="pp-plan">' +
          '<option value=""' + (c.plan ? "" : " selected") + ">None</option>" +
          '<option value="starter"' + (c.plan === "starter" ? " selected" : "") + ">Starter · $49</option>" +
          '<option value="pro"' + (c.plan === "pro" ? " selected" : "") + ">Pro · $99</option>" +
        "</select></label>" +
        '<label>Add months<input id="pp-months" type="number" min="0" max="36" step="1" value="0" placeholder="0"></label>' +
        '<label>Extra trial days<input id="pp-trial" type="number" min="0" max="90" step="1" value="0" placeholder="0"></label>' +
      "</div>" +
      '<p class="note" style="margin:4px 0 12px">Months are ADDED to whatever is left, never replace it. Leave both at 0 to change the workspace id without touching their plan. Extra trial days only ever extend a trial - they cannot shorten one.</p>' +
      '<label>Social workspace id<input id="pp-loc" value="' + esc(c.locationId || "") + '" placeholder="8-40 letters and numbers" autocomplete="off" spellcheck="false"></label>' +
      '<p class="note" style="margin:4px 0 12px">This decides whose accounts their posts go to. Paste it from their workspace and check it against the business name before saving. Leave it empty to unlink.</p>' +
      '<label>Posting user id <span class="muted">optional</span><input id="pp-user" value="' + esc(c.socialUserId || "") + '" placeholder="Leave empty unless asked for" autocomplete="off" spellcheck="false"></label>' +
      '<div class="acts" style="margin-top:14px"><button class="btn btn-p" type="button" id="pp-save"><i class="ph ph-floppy-disk" aria-hidden="true"></i>Save</button></div>' +
      '<p id="pp-out" class="note" style="margin-top:10px"></p>' +
    "</div>";
  }

  function wirePlanPanel(c) {
    var btn = $("#pp-save"); if (!btn) return;
    btn.onclick = function () {
      var out = $("#pp-out"), plan = $("#pp-plan").value, months = +$("#pp-months").value || 0, trial = +$("#pp-trial").value || 0;
      var body = { id: c.id, locationId: $("#pp-loc").value.trim(), socialUserId: $("#pp-user").value.trim() };
      /* The plan is only touched when it was actually CHANGED, or when
         months were typed in deliberately.
         The select is pre-filled with whatever the client is on, so sending
         it on every save would have added a month to a paying client's plan
         every time somebody opened this panel to paste a workspace id - for
         free, silently, and only visible weeks later on the renewal date.
         And sending plan:"" unconditionally would have CLEARED it. Neither
         is a thing Promise asked for by clicking Save. */
      var changed = plan !== (c.plan || "");
      if (changed || months) {
        if (plan && !months) { out.innerHTML = '<span class="err">Say how many months to add.</span>'; return; }
        if (!plan && months) { out.innerHTML = '<span class="err">Pick a plan for those months, or set months back to 0.</span>'; return; }
        body.plan = plan || null; body.months = months;
      }
      if (trial) body.trialDays = trial;
      btn.disabled = true; out.textContent = "Saving…";
      api("admin/client/plan", body).then(function (d) {
        out.innerHTML = '<span class="ok">Saved ✓ ' + esc(d.linked ? "Social workspace linked." : "No social workspace linked.") + "</span>";
        refresh(true);
      }).catch(function (x) {
        out.innerHTML = '<span class="err">' + esc(x.message) + "</span>";
      }).finally(function () { btn.disabled = false; });
    };
  }

  /* ---------- client detail ---------- */
  function showClient(id) {
    var c = clients.find(function (x) { return x.id === id; }); if (!c) return;
    var html = '<div class="card"><div class="help"><div><h2 style="margin:0">' + esc(c.name) + "</h2><p class=\"muted\">" + esc([c.business, c.email, c.whatsapp].filter(Boolean).join(" · ")) + " · " + (c.activated ? '<span class="ok">Dashboard active</span>' : "Dashboard not created yet") + "</p></div>" +
      '<div class="acts"><button class="btn btn-g btn-sm" type="button" id="reinvite"><i class="ph ph-link" aria-hidden="true"></i>' + (c.activated ? "Password reset link" : "New dashboard link") + "</button></div></div><p id=\"inv-out\" class=\"note\" style=\"word-break:break-all\"></p></div>";
    html += planPanel(c);
    c.projects.forEach(function (p) { html += projectCard(p); });
    $("#main").innerHTML = html;
    wirePlanPanel(c);
    $("#reinvite").onclick = function () {
      api("admin/invite", { clientId: c.id }).then(function (d) { $("#inv-out").innerHTML = 'Send this link to the client (works once, lasts 14 days): <a class="ok" href="' + esc(d.invite) + '" target="_blank" rel="noopener">' + esc(d.invite) + "</a>"; });
    };
    c.projects.forEach(function (p) { wireProject(p); });
  }

  function projectCard(p) {
    var t = VX.TYPE[p.type] || VX.TYPE.other, id = p.id;
    var h = '<div class="card proj" style="margin-top:16px" id="p-' + id + '"><div class="help"><div><span class="badge"><i class="ph ' + t.icon + '" aria-hidden="true"></i>' + t.label + '</span><h2 style="margin:8px 0 0">' + esc(p.title) + '</h2><p class="muted">' + (p.billing && p.billing.type !== "full" ? esc(p.billing.label) + " · paid " + VX.money(p.billing.paid, p.billing.currency) + " of " + VX.money(p.billing.total, p.billing.currency) + (p.billing.fullyPaid ? " ✓" : " · 🔒 deliveries locked until paid in full") : "Paid " + VX.money(p.amount, p.currency) + " on " + VX.date(p.paidAt)) + (p.deliveredAt ? " · delivered " + VX.date(p.deliveredAt) : "") + "</p>" +
      (p.billing && !p.billing.fullyPaid ? '<p class="note">Moving this project to its final stage marks it as delivered. For "half on delivery" plans, that makes the balance due and emails the client.</p>' : "") + "</div></div>";
    // status
    h += '<details class="box" open><summary>Progress &amp; links</summary><div><form data-f="project">' +
      '<div class="row"><label>Stage<select name="stage">' + p.stages.map(function (s, i) { return '<option value="' + i + '"' + (i === p.stage ? " selected" : "") + ">" + (i + 1) + ". " + esc(s) + "</option>"; }).join("") + '</select></label>' +
      '<label>Progress: <output>' + p.progress + '</output>%<input type="range" name="progress" min="0" max="100" step="5" value="' + p.progress + '"></label></div>' +
      '<div class="row" style="margin-top:12px"><label>Status line (client sees this)<input name="status" value="' + esc(p.status) + '"></label><label>Expected finish<input name="eta" value="' + esc(p.eta) + '"></label></div>' +
      '<div class="row" style="margin-top:12px"><label>Preview link<input name="previewUrl" type="url" value="' + esc(p.previewUrl) + '" placeholder="https://…"></label><label>Live website link<input name="liveUrl" type="url" value="' + esc(p.liveUrl) + '" placeholder="https://…"></label></div>' +
      '<div class="acts" style="margin-top:12px"><button class="btn btn-p btn-sm" type="submit">Save progress</button><span class="note" data-msg></span></div></form></div></details>';
    // update
    h += '<details class="box"><summary>Post an update</summary><div><form data-f="update"><textarea name="text" rows="3" placeholder="e.g. Your homepage design is ready for review." required></textarea><div class="acts" style="margin-top:10px"><button class="btn btn-p btn-sm" type="submit">Post update</button><span class="note" data-msg></span></div></form></div></details>';
    // deliverables
    h += '<details class="box"><summary>Deliver files &amp; links (' + (p.deliverables || []).length + ")</summary><div>" +
      (p.deliverables || []).map(function (d) { return '<div class="dl-row"><span>' + esc(d.title) + ' <span class="note">· ' + (d.fileId ? VX.size(d.size) : "link") + " · " + VX.date(d.at) + (d.isNew ? " · not seen yet" : " · seen") + '</span></span><button class="btn btn-g btn-sm" type="button" data-rm="' + d.id + '">Remove</button></div>'; }).join("") +
      '<form data-f="deliver"><div class="row"><label>Title<input name="title" placeholder="e.g. Your finished website (ZIP)" required></label><label>Link (or choose a file below)<input name="url" type="url" placeholder="https://drive.google.com/…"></label></div>' +
      '<label style="margin-top:12px">File (up to 20 MB)<input name="file" type="file"></label><div class="acts" style="margin-top:10px"><button class="btn btn-p btn-sm" type="submit"><i class="ph ph-upload-simple" aria-hidden="true"></i>Deliver to client</button><span class="note" data-msg></span></div></form></div></details>';
    // metrics
    if (p.metricKeys.length) {
      var lastM = (p.metrics || []).slice(-1)[0] || {};
      h += '<details class="box"><summary>Growth numbers (' + (p.metrics || []).length + ' entries)</summary><div><form data-f="metric"><div class="row3"><label>Date<input name="date" type="date" value="' + new Date().toISOString().slice(0, 10) + '"></label>' +
        p.metricKeys.map(function (k) { return '<label style="text-transform:capitalize">' + k + '<input name="' + k + '" type="number" min="0" placeholder="' + (lastM[k] != null ? "last: " + lastM[k] : "") + '"></label>'; }).join("") +
        '</div><div class="acts" style="margin-top:10px"><button class="btn btn-p btn-sm" type="submit">Save numbers</button><span class="note" data-msg>Totals for the period (e.g. this week). Same date replaces the entry.</span></div></form></div></details>';
    }
    // messages
    h += '<details class="box"' + (p.unreadAdmin ? " open" : "") + '><summary>Messages' + (p.unreadAdmin ? ' <span class="dot-r">' + p.unreadAdmin + "</span>" : "") + '</summary><div><div class="chat">' +
      ((p.messages || []).map(function (m) { return '<div class="msg ' + (m.from === "vix" ? "mine" : "them") + '">' + esc(m.text) + "<time>" + (m.from === "vix" ? "You" : "Client") + " · " + VX.date(m.at, true) + "</time></div>"; }).join("") || '<p class="note">No messages yet.</p>') +
      '</div><form data-f="message" class="send"><textarea name="text" rows="2" placeholder="Reply to the client…" required></textarea><button class="btn btn-p" type="submit">Send</button></form></div></details>';
    return h + "</div>";
  }

  function wireProject(p) {
    var box = $("#p-" + p.id);
    var range = box.querySelector("input[type=range]");
    range.addEventListener("input", function () { range.previousElementSibling.value = range.value; box.querySelector("output").textContent = range.value; });
    box.querySelectorAll("form").forEach(function (f) {
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var kind = f.dataset.f, msg = f.querySelector("[data-msg]"), btn = f.querySelector("button[type=submit]"), req;
        if (kind === "project") req = api("admin/project", { id: p.id, stage: f.stage.value, progress: f.progress.value, status: f.status.value, eta: f.eta.value, previewUrl: f.previewUrl.value, liveUrl: f.liveUrl.value });
        if (kind === "update") req = api("admin/post", { projectId: p.id, text: f.text.value, kind: "update" });
        if (kind === "message") req = api("admin/post", { projectId: p.id, text: f.text.value, kind: "message" });
        if (kind === "metric") { var v = {}; p.metricKeys.forEach(function (k) { v[k] = f[k].value; }); req = api("admin/metric", { projectId: p.id, date: f.date.value, values: v }); }
        if (kind === "deliver") {
          var fd = new FormData(); fd.append("projectId", p.id); fd.append("title", f.title.value); fd.append("url", f.url.value);
          if (f.file.files[0]) fd.append("file", f.file.files[0]);
          req = api("admin/deliverable", fd);
        }
        btn.disabled = true; if (msg) msg.textContent = "Saving…";
        req.then(function (d) { if (msg) msg.innerHTML = '<span class="ok">Saved ✓</span>'; if (kind === "message") alert(d && d.emailed ? "Sent ✓ It's on their dashboard and emailed to them." : "Sent to their dashboard ✓" + (d && d.emailError ? "\n\n(Email not sent: " + d.emailError + ")" : "")); return refresh(true); })
          .catch(function (x) { if (msg) msg.innerHTML = '<span class="err">' + esc(x.message) + "</span>"; btn.disabled = false; });
      });
    });
    box.querySelectorAll("[data-rm]").forEach(function (b) {
      b.addEventListener("click", function () { if (confirm("Remove this delivery from the client's dashboard?")) api("admin/deliverable/remove", { projectId: p.id, deliverableId: b.dataset.rm }).then(function () { refresh(true); }); });
    });
    if (p.unreadAdmin) box.querySelector("details.box:last-of-type").addEventListener("toggle", function () { api("admin/read", { projectId: p.id }).catch(function () {}); }, { once: true });
  }

  boot();
})();
