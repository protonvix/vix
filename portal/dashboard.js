/* Client dashboard */
(function () {
  "use strict";
  var api = VX.api, esc = VX.esc, $ = function (s) { return document.querySelector(s); };
  var data = null, current = null, metricKey = null;
  var COLORS = { visitors: "#9db4ff", enquiries: "#7ff3d4", leads: "#9db4ff", appointments: "#7ff3d4", reviews: "#ffd166", automations: "#c3a6ff", views: "#ff5c87", followers: "#7ff3d4", likes: "#ffd166", videos: "#9db4ff" };

  function showLogin() { $("#login-view").hidden = false; $("#dash-view").hidden = true; }
  function load() {
    /* me() already carries the plan state, so the dashboard can never paint a
       panel that disagrees with the gate. The catalogue (prices and periods)
       is a second, cacheable call and a failure there must not stop the
       dashboard loading - a client whose project is mid-build does not care
       that the price list is briefly unavailable. */
    return api("me").then(function (d) {
      data = d; $("#login-view").hidden = true; $("#dash-view").hidden = false;
      if (d.plan && d.plan.state !== "none" && !data.plans) {
        api("plan").then(function (pd) {
          data.plans = pd.plans || []; data.periods = pd.periods || {};
          paintPlan();
        }).catch(function () { data.plans = []; paintPlan(); });
      }
      if (!current || !data.projects.some(function (p) { return p.id === current; })) current = data.projects[0] && data.projects[0].id;
      render();
    }).catch(function (e) { if (e.status === 401) showLogin(); else alert(e.message); });
  }

  $("#login-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var f = new FormData(e.target), btn = e.target.querySelector("button");
    btn.disabled = true; $("#login-err").textContent = "";
    api("login", { email: f.get("email"), password: f.get("password") }).then(load).catch(function (er) { $("#login-err").textContent = er.message; }).finally(function () { btn.disabled = false; });
  });
  $("#logout").addEventListener("click", function () { api("logout", {}).finally(function () { location.reload(); }); });
  $("#toast-x").addEventListener("click", function () { $("#toast").classList.remove("show"); });

  function render() {
    var c = data.client, first = (c.name || "").split(" ")[0];
    $("#hello-h").innerHTML = "Welcome, <em>" + esc(first || "there") + "</em>";
    $("#hello-p").textContent = c.business ? c.business + " · Client since " + VX.date(c.createdAt) : "Client since " + VX.date(c.createdAt);
    var tabs = $("#tabs");
    tabs.innerHTML = data.projects.length > 1 ? data.projects.map(function (p) {
      return '<button class="tab" role="tab" type="button" data-id="' + p.id + '" aria-selected="' + (p.id === current) + '"><i class="ph ' + (VX.TYPE[p.type] || VX.TYPE.other).icon + '" aria-hidden="true"></i>' + esc(p.title) + (p.unreadClient ? "<b>" + p.unreadClient + "</b>" : "") + "</button>";
    }).join("") : "";
    tabs.onclick = function (e) { var b = e.target.closest("[data-id]"); if (b) { current = b.dataset.id; metricKey = null; render(); } };
    paintPlan();
    paintContacts();
    paintSocial();
    var p = data.projects.find(function (x) { return x.id === current; });
    if (!p) {
      /* Somebody who signed themselves up has no project and never will have
         one unless they also buy a build. Telling them "your project will
         appear here shortly" is a promise nobody made, and it would have them
         waiting for something that is not coming. */
      var software = data.plan && data.plan.state !== "none";
      $("#project").innerHTML = software
        ? '<div class="card empty"><i class="ph ph-squares-four" aria-hidden="true"></i>Your tools are above. Want a website or a full system built for you as well? <a href="/book.html" style="color:var(--blue);font-weight:600">Book a call</a>.</div>'
        : '<div class="card empty"><i class="ph ph-hourglass" aria-hidden="true"></i>Your project will appear here shortly.</div>';
      return;
    }
    $("#project").innerHTML = view(p);
    wire(p);
    announce(p);
    assistant.refresh(p);
  }


  /* ---- Plan, trial and upgrade -------------------------------------------

     Four states, and the one that matters most is "none": a client Promise
     created for a website build has never had a trial and is not buying
     software. Showing them an upgrade panel would be nagging a paying
     customer to buy a thing they did not come for, so they see nothing at
     all. The panel exists only for people who signed themselves up.

     The feature list painted here comes from the SAME place the server's gate
     reads, so the page cannot promise something the API then refuses. A tick
     next to a feature that returns 402 when clicked is worse than no tick. */
  var FEAT = {
    contacts: "Contacts", pipeline: "Pipeline", booking: "Calendar & booking",
    reviews: "Reviews", forms: "Forms", social: "Social posting",
    campaigns: "Email & SMS", funnels: "Funnels", workflows: "Automations", ai: "AI assistant"
  };
  /* Promise's own line, not a client's, so it is a fixed international
     number rather than anything VX.wa() has to resolve. One copy: four
     separate literals in this file is four places to miss. */
  var WA_US = "https://wa.me/447723149573";
  var term = "m1";

  function planView() {
    var pl = data.plan;
    if (!pl || pl.state === "none") return "";
    var has = {}; (pl.features || []).forEach(function (f) { has[f] = 1; });
    var feats = Object.keys(FEAT).map(function (k) {
      return '<li class="' + (has[k] ? "on" : "") + '">' + (has[k] ? "✓ " : "") + esc(FEAT[k]) + "</li>";
    }).join("");

    var tone = "", head = "", sub = "", days = "";
    if (pl.state === "trial") {
      tone = pl.daysLeft <= 1 ? "warn" : "";
      head = "Your free trial";
      days = pl.daysLeft === 1 ? "Last day" : pl.daysLeft + " days left";
      sub = "Every feature is switched on until " + VX.date(pl.until, true) + ". Nothing is charged, and the trial stops on its own.";
    } else if (pl.state === "paid") {
      head = esc(pl.planName || "Your plan");
      days = "Active";
      sub = "Runs until " + VX.date(pl.until) + "." + (pl.trialing ? " Your free trial is still running alongside it until " + VX.date(pl.trialUntil) + ", so everything is open until then." : "");
    } else if (pl.state === "trial_over") {
      tone = "bad"; head = "Your free trial has ended"; days = "Ended";
      sub = "Your account and everything in it is still here. Pick a plan to switch the tools back on.";
    } else {
      tone = "bad"; head = "Your plan has ended"; days = "Ended";
      sub = "It ran out on " + VX.date(pl.until) + ". Nothing has been deleted - pick a plan to carry on.";
    }

    var pick = pl.priced ? planPicker(pl) : '<p class="plan-sub" style="margin-top:14px">Plans are not open for self-service yet. <a href="' + WA_US + '?text=Hello%20Vix%20Assist%2C%20I%20would%20like%20to%20carry%20on%20after%20my%20trial." target="_blank" rel="noopener"><b>Message us</b></a> and we will set you up.</p>';

    return '<section class="plan-card ' + tone + '">' +
      '<div class="plan-top"><h2>' + head + '</h2><span class="plan-days">' + esc(days) + "</span></div>" +
      '<p class="plan-sub">' + sub + "</p>" +
      '<ul class="plan-feats">' + feats + "</ul>" +
      pick +
    "</section>";
  }

  function planPicker(pl) {
    var periods = (data.periods || {}), plans = (data.plans || []);
    if (!plans.length) return "";
    var keys = Object.keys(periods);
    var terms = keys.map(function (k) {
      var pd = periods[k];
      return '<button type="button" data-term="' + k + '" aria-pressed="' + (k === term) + '">' + esc(pd.label) +
        (pd.off ? ' <span class="plan-save">−' + pd.off + "%</span>" : "") + "</button>";
    }).join("");
    var pd = periods[term] || { months: 1, off: 0, label: "1 month" };
    var cards = plans.map(function (pn) {
      var gross = pn.usd * pd.months, total = Math.round(gross * (100 - pd.off)) / 100;
      var per = Math.round((total / pd.months) * 100) / 100;
      var mine = pl.state === "paid" && pl.plan === pn.id;
      return '<div class="plan-opt' + (pn.id === "pro" ? " best" : "") + '">' +
        "<h3>" + esc(pn.name) + "</h3>" +
        '<div class="plan-price">$' + per.toFixed(2) + '<small>/month</small></div>' +
        '<p class="plan-sub" style="margin:0">$' + total.toFixed(2) + " for " + esc(pd.label) + (pd.off ? ", saving $" + (gross - total).toFixed(2) : "") + "</p>" +
        "<ul>" + pn.features.map(function (f) { return "<li>" + esc(FEAT[f] || f) + "</li>"; }).join("") + "</ul>" +
        '<label class="opt-row" style="margin-top:4px"><input type="checkbox" data-consent="' + pn.id + '"><span>I authorise a one-off payment of $' + total.toFixed(2) + ' today for ' + esc(pd.label) + ' of ' + esc(pn.name) + '. Nothing further is taken without my approval.</span></label>' +
        '<button class="btn btn-p" type="button" data-buy="' + pn.id + '">' + (mine ? "Extend " : "Choose ") + esc(pn.name) + "</button>" +
      "</div>";
    }).join("");
    return '<div class="plan-term">' + terms + "</div>" +
      '<div class="plan-pick">' + cards + "</div>" +
      '<p class="err" id="plan-err" role="alert"></p>';
  }

  function planWire() {
    var host = $("#plan");
    if (!host) return;
    host.onclick = function (e) {
      var t = e.target.closest("[data-term]");
      if (t) { term = t.dataset.term; paintPlan(); return; }
      var b = e.target.closest("[data-buy]");
      if (!b) return;
      var err = $("#plan-err"); if (err) err.textContent = "";
      var box = host.querySelector('[data-consent="' + b.dataset.buy + '"]');
      /* The authorisation box is not decoration: every other payment on this
         site records an explicit consent for that exact amount, and a
         subscription-shaped purchase is the last place to drop that. */
      if (!box || !box.checked) { if (err) err.textContent = "Please tick the authorisation box first."; if (box) box.focus(); return; }
      b.disabled = true; b.textContent = "Opening payment…";
      api("plan/upgrade", { plan: b.dataset.buy, period: term, consent: true }).then(function (d) {
        if (d && d.url) location.assign(d.url);
        else { if (err) err.textContent = "We couldn't open the payment page. Please try again."; b.disabled = false; }
      }).catch(function (x) {
        if (err) err.textContent = x.message;
        b.disabled = false; b.textContent = "Try again";
      });
    };
  }

  function paintPlan() {
    var host = $("#plan");
    if (!host) return;
    host.innerHTML = planView();
    planWire();
  }


  /* ---------------- the customer list ----------------
   *
   * This is the thing everything else hangs off. A reminder needs somebody to
   * send it to and an appointment needs somebody it belongs to, so contacts
   * come first and are the first feature in the plan's feature list.
   *
   * Three things here are deliberate and each one has a test:
   *
   * 1. A NUMBER IS NEVER GUESSED. Every WhatsApp link goes through
   *    VX.waBtn(), which resolves what is unambiguous and refuses the rest.
   *    A client in Boston whose customer wrote "0412 345 678" sees the number
   *    and "needs a country code", not a button that opens a stranger's chat
   *    in Lagos. The phone field's placeholder carries a + and a country code
   *    for the same reason: a field with no example invites the local format.
   *
   * 2. A REFUSED NUMBER STILL SAVES. Their customer is not lost because their
   *    spreadsheet was written for a local phone. The contact is kept exactly
   *    as typed, flagged, and counted at the top of the card so it can be
   *    fixed in one sitting rather than discovered when a reminder never goes.
   *
   * 3. THE LIST REPAINTS ON ITS OWN. Searching repaints #ct-list and nothing
   *    else, so typing in the search box cannot wipe a half-written form
   *    above it. Filtering is done here rather than by refetching, because a
   *    fetch per keystroke also means a repaint per keystroke, which steals
   *    the caret. The server's own ?q= stays the API's contract.
   */
  var ctState = {
    q: "", form: null, killing: "", msg: "", msgTone: "bad",
    busy: false, loading: false, importing: false, result: null, csv: "",
  };
  function ctHas() {
    var pl = data && data.plan;
    return !!(pl && (pl.features || []).indexOf("contacts") >= 0);
  }
  function ctAll() { return (data.contacts && data.contacts.contacts) || []; }
  function ctFound() {
    var q = ctState.q.trim().toLowerCase();
    if (!q) return ctAll();
    return ctAll().filter(function (c) {
      return [c.name, c.email, c.phone, (c.tags || []).join(" ")].join(" ").toLowerCase().indexOf(q) >= 0;
    });
  }

  function ctRow(c) {
    var who = '<div class="ct-who"><b>' + esc(c.name || "No name yet") + "</b>"
      + (c.email ? '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>" : "")
      + "</div>";
    /* The number, then the button or the reason there is no button. Never a
       missing button: a client has to be able to see WHY they cannot message
       somebody, or they will assume we lost the number. */
    var ph = '<div class="ct-ph">';
    if (!c.phone) ph += '<span class="ct-none">No number</span>';
    else if (c.phoneOk) ph += "<span>" + esc(c.phone) + "</span>";
    else ph += '<span class="ct-bad-num"><i class="ph ph-warning-circle" aria-hidden="true"></i>'
      + esc(c.phone) + " &mdash; " + esc(c.phoneWhy) + "</span>";
    ph += "</div>";

    var tags = (c.tags || []).length
      ? '<div class="ct-tags">' + c.tags.map(function (t) { return '<span class="ct-tag">' + esc(t) + "</span>"; }).join("") + "</div>"
      : '<div class="ct-tags"></div>';

    var first = (c.name || "").split(" ")[0];
    var wa = VX.waBtn(c.phone, first ? "Hi " + first + "," : "", " btn-sm");
    var act = '<div class="ct-act">' + wa
      + '<button class="btn btn-g btn-sm" type="button" data-ct-edit="' + c.id + '">'
      + '<i class="ph ph-pencil-simple" aria-hidden="true"></i>Edit</button>';
    /* Two taps to delete, and the second one says what it will do. A
       window.confirm() is a browser dialog nobody reads; this is in the row,
       next to the name it is about. */
    if (ctState.killing === c.id) {
      act += '<button class="btn btn-sm ct-kill" type="button" data-ct-kill="' + c.id + '">'
        + '<i class="ph ph-trash" aria-hidden="true"></i>Delete ' + esc(first || "this contact") + "?</button>"
        + '<button class="btn btn-g btn-sm" type="button" data-ct-keep="1">Keep</button>';
    } else {
      act += '<button class="btn btn-g btn-sm" type="button" data-ct-ask="' + c.id + '" aria-label="Delete ' + esc(c.name || "contact") + '">'
        + '<i class="ph ph-trash" aria-hidden="true"></i></button>';
    }
    act += "</div>";
    return '<li class="ct">' + who + ph + tags + act + "</li>";
  }

  function ctListHTML() {
    if (!data.contacts) {
      return '<p class="ct-load"><i class="ph ph-circle-notch" aria-hidden="true"></i>Loading your customers…</p>';
    }
    var found = ctFound();
    if (!found.length) {
      /* Two different empty states. "No customers yet" and "nothing matched
         that search" are not the same problem and must not share a message. */
      return ctState.q.trim()
        ? '<p class="ct-empty">Nothing matched &ldquo;' + esc(ctState.q.trim()) + '&rdquo;.</p>'
        : '<div class="ct-empty ct-first"><i class="ph ph-address-book" aria-hidden="true"></i>'
          + "<b>No customers in here yet.</b>"
          + "<span>Add the last person who called you, or paste in the spreadsheet you already keep. "
          + "Everything else &mdash; booking, reminders, review requests &mdash; works off this list.</span></div>";
    }
    return '<ul class="ct-list">' + found.map(ctRow).join("") + "</ul>";
  }

  function ctFormHTML() {
    var f = ctState.form;
    if (!f) return "";
    var editing = !!f.id;
    return '<form class="ct-form" id="ct-form" novalidate>'
      + "<h3>" + (editing ? "Edit " + esc(f.name || "this contact") : "Add a customer") + "</h3>"
      + '<div class="ct-two">'
      + "<label>Name<input name=\"name\" autocomplete=\"name\" value=\"" + esc(f.name || "") + '"></label>'
      + "<label>Email<input name=\"email\" type=\"email\" autocomplete=\"email\" value=\"" + esc(f.email || "") + '"></label>'
      + "</div>"
      + '<div class="ct-two">'
      + '<label>Phone or WhatsApp <span class="ct-opt">with country code</span>'
      + '<input name="phone" type="tel" inputmode="tel" placeholder="+1 415 555 0132" value="' + esc(f.phone || "") + '"></label>'
      + '<label>Tags <span class="ct-opt">commas between them</span>'
      + '<input name="tags" placeholder="roof, quoted, repeat" value="' + esc((f.tags || []).join(", ")) + '"></label>'
      + "</div>"
      + "<label>Note<textarea name=\"note\" rows=\"2\" placeholder=\"Anything you want to remember about them.\">" + esc(f.note || "") + "</textarea></label>"
      + '<p class="ct-hint">A name, an email or a number &mdash; any one of the three is enough to save them.</p>'
      + '<div class="ct-go"><button class="btn btn-p" type="submit"' + (ctState.busy ? " disabled" : "") + ">"
      + '<i class="ph ph-check" aria-hidden="true"></i>' + (editing ? "Save changes" : "Add customer") + "</button>"
      + '<button class="btn btn-g" type="button" data-ct-cancel="1">Cancel</button></div>'
      + "</form>";
  }

  function ctImportHTML() {
    if (!ctState.importing) return "";
    var r = ctState.result;
    var out = "";
    if (r) {
      /* Every number in this panel is a number the client has to be able to
         act on. "Imported 260" on its own is the lie that loses 40 customers
         quietly, so the refusals carry their line numbers and the numbers
         that cannot be texted are counted apart from them - two problems,
         two fixes. */
      out = '<div class="ct-res">'
        + "<p><b>" + r.added + (r.added === 1 ? " customer" : " customers") + " added.</b> "
        + "You now have " + r.total + ".</p>";
      if (r.needCountryCode) {
        out += '<p class="ct-res-warn"><i class="ph ph-warning-circle" aria-hidden="true"></i>'
          + r.needCountryCode + (r.needCountryCode === 1 ? " number is" : " numbers are")
          + " saved but cannot be messaged until a country code is added. "
          + "They are marked in the list below.</p>";
      }
      if (r.skippedTotal) {
        out += '<p class="ct-res-bad"><b>' + r.skippedTotal + (r.skippedTotal === 1 ? " row was" : " rows were")
          + " not imported.</b> Fix these in your file and import again &mdash; nothing already added will be duplicated.</p>"
          + '<ul class="ct-skips">' + (r.skipped || []).map(function (s) {
            return "<li><b>Line " + s.line + "</b> &mdash; " + esc(s.why) + (s.name ? ' <span class="ct-skip-what">' + esc(s.name) + "</span>" : "") + "</li>";
          }).join("") + "</ul>";
        if (r.skippedTotal > (r.skipped || []).length) {
          out += '<p class="ct-hint">Showing the first ' + (r.skipped || []).length + ".</p>";
        }
      }
      out += "</div>";
    }
    return '<div class="ct-imp">'
      + "<h3>Import the spreadsheet you already keep</h3>"
      + '<p class="ct-hint">A CSV with a row per customer. A header row helps &mdash; Name, Email, Phone, Tags, Notes &mdash; '
      + "but a file without one is read in that order anyway. Phone numbers need the country code to be messageable; "
      + "ones without are still saved, and flagged.</p>"
      + '<label class="ct-file">Choose a CSV file<input type="file" id="ct-file" accept=".csv,text/csv,text/plain"></label>'
      + '<label>Or paste the rows<textarea id="ct-csv" rows="6" placeholder="Name,Email,Phone,Tags&#10;Dana Okafor,dana@example.com,+1 415 555 0132,vip"></textarea></label>'
      + out
      + '<div class="ct-go"><button class="btn btn-p" type="button" id="ct-imp-go"' + (ctState.busy ? " disabled" : "") + ">"
      + '<i class="ph ph-upload-simple" aria-hidden="true"></i>' + (ctState.busy ? "Importing…" : "Import") + "</button>"
      + '<button class="btn btn-g" type="button" data-ct-impx="1">Close</button></div>'
      + "</div>";
  }

  function contactsView() {
    if (!ctHas()) return "";
    var d = data.contacts;
    var total = d ? d.total : 0;
    var un = d ? d.unreachable : 0;

    var head = '<div class="ct-head"><h2><i class="ph ph-address-book" aria-hidden="true"></i>Your customers</h2>'
      + (d ? '<span class="ct-count">' + total + " of " + d.limit + "</span>" : "") + "</div>"
      + '<p class="ct-sub">Everyone who has ever called, enquired or bought. This is the list your bookings, '
      + "reminders and review requests all work from.</p>";

    var warn = un
      ? '<p class="ct-warn"><i class="ph ph-warning-circle" aria-hidden="true"></i><span><b>'
        + un + (un === 1 ? " number cannot be messaged." : " numbers cannot be messaged.")
        + "</b> They are saved, but they were written in a local format, so there is no way to tell which "
        + "country they belong to. Add the country code and they will work.</span></p>"
      : "";

    var bar = '<div class="ct-bar">'
      + '<label class="ct-search"><i class="ph ph-magnifying-glass" aria-hidden="true"></i>'
      + '<input id="ct-q" type="search" placeholder="Search a name, email, number or tag" aria-label="Search your customers" value="' + esc(ctState.q) + '"></label>'
      + '<button class="btn btn-p btn-sm" type="button" id="ct-add"><i class="ph ph-plus" aria-hidden="true"></i>Add a customer</button>'
      + '<button class="btn btn-g btn-sm" type="button" id="ct-imp-open"><i class="ph ph-table" aria-hidden="true"></i>Import a spreadsheet</button>'
      + "</div>";

    var msg = ctState.msg ? '<p class="ct-msg ' + ctState.msgTone + '">' + esc(ctState.msg) + "</p>" : "";

    return '<section class="card ct-card">' + head + warn + bar
      + ctFormHTML() + ctImportHTML() + msg
      + '<div id="ct-list">' + ctListHTML() + "</div></section>";
  }

  /* Repaint the list alone. Search uses this so that typing cannot wipe the
     add form or the import panel sitting above it. */
  function paintCtList() {
    var el = $("#ct-list");
    if (el) el.innerHTML = ctListHTML();
  }

  /* Read the live boxes back into state before anything repaints over them.
     paintCtList() keeps searching away from the form, but render() repaints
     the whole card too - on login, on a reload, on a project tab - and from
     there a half-written contact would simply vanish. Capturing first means
     every repaint is safe rather than only the one that was thought about. */
  function ctCapture() {
    var host = $("#contacts");
    if (!host) return;
    var form = host.querySelector("#ct-form");
    if (form && ctState.form) {
      var g = function (n) { var el = form.querySelector('[name="' + n + '"]'); return el ? el.value : ""; };
      ctState.form = {
        id: ctState.form.id || "", name: g("name"), email: g("email"),
        phone: g("phone"), note: g("note"),
        tags: String(g("tags")).split(",").map(function (t) { return t.trim(); }).filter(Boolean),
      };
    }
    var box = host.querySelector("#ct-csv");
    if (box) ctState.csv = box.value;
  }

  function paintContacts() {
    var host = $("#contacts");
    if (!host) return;
    if (!ctHas()) { host.innerHTML = ""; return; }
    ctCapture();
    if (!data.contacts && !ctState.loading) {
      ctState.loading = true;
      api("contacts").then(function (r) { data.contacts = r; }).catch(function (e) {
        data.contacts = { contacts: [], total: 0, limit: 0, unreachable: 0 };
        ctState.msg = e.status === 402
          ? "Your plan does not include the customer list yet."
          : (e.message || "Your customers could not be loaded. Refresh and they will be here.");
        ctState.msgTone = "bad";
      }).finally(function () { ctState.loading = false; paintContacts(); });
    }
    host.innerHTML = contactsView();
    contactsWire();
  }

  function ctReload(keepMsg) {
    return api("contacts").then(function (r) {
      data.contacts = r;
      if (!keepMsg) ctState.msg = "";
      paintContacts();
    });
  }

  function ctSay(m, tone) {
    ctState.msg = m; ctState.msgTone = tone || "bad"; ctState.busy = false; paintContacts();
  }

  function contactsWire() {
    var host = $("#contacts");
    if (!host) return;

    /* Assigned, not added: #contacts survives every repaint, so a listener
       added here would stack one deep per repaint and fire a delete twice. */
    host.onclick = function (e) {
      var t = e.target;
      var b = t.closest("[data-ct-edit],[data-ct-ask],[data-ct-kill],[data-ct-keep],[data-ct-cancel],[data-ct-impx],#ct-add,#ct-imp-open,#ct-imp-go");
      if (!b) return;
      if (b.id === "ct-add") {
        ctState.form = { name: "", email: "", phone: "", tags: [], note: "" };
        ctState.importing = false; ctState.msg = "";
        paintContacts();
        var nm = host.querySelector('#ct-form [name="name"]'); if (nm) nm.focus();
        return;
      }
      if (b.id === "ct-imp-open") {
        ctState.importing = true; ctState.form = null; ctState.result = null; ctState.msg = ""; ctState.csv = "";
        paintContacts(); return;
      }
      if (b.dataset.ctImpx) { ctState.importing = false; ctState.result = null; ctState.csv = ""; paintContacts(); return; }
      if (b.id === "ct-imp-go") { ctImport(); return; }
      if (b.dataset.ctCancel) { ctState.form = null; ctState.msg = ""; paintContacts(); return; }
      if (b.dataset.ctEdit) {
        var c = ctAll().find(function (x) { return x.id === b.dataset.ctEdit; });
        if (c) { ctState.form = { id: c.id, name: c.name, email: c.email, phone: c.phone, tags: c.tags, note: c.note }; ctState.importing = false; ctState.msg = ""; paintContacts(); }
        return;
      }
      if (b.dataset.ctAsk) { ctState.killing = b.dataset.ctAsk; paintCtList(); return; }
      if (b.dataset.ctKeep) { ctState.killing = ""; paintCtList(); return; }
      if (b.dataset.ctKill) { ctDelete(b.dataset.ctKill); return; }
    };

    var q = host.querySelector("#ct-q");
    if (q) {
      q.oninput = function () { ctState.q = q.value; ctState.killing = ""; paintCtList(); };
    }
    var form = host.querySelector("#ct-form");
    if (form) form.onsubmit = function (e) { e.preventDefault(); ctSave(form); };
    var box = host.querySelector("#ct-csv");
    if (box && ctState.csv) box.value = ctState.csv;
    var file = host.querySelector("#ct-file");
    if (file) {
      file.onchange = function () {
        var f = file.files && file.files[0];
        if (!f) return;
        var box = host.querySelector("#ct-csv");
        var rd = new FileReader();
        rd.onload = function () { if (box) box.value = String(rd.result || ""); };
        rd.onerror = function () { ctSay("That file could not be read. Try pasting the rows instead."); };
        rd.readAsText(f);
      };
    }
  }

  function ctSave(form) {
    var f = new FormData(form);
    var body = {
      id: (ctState.form && ctState.form.id) || "",
      name: f.get("name") || "", email: f.get("email") || "",
      phone: f.get("phone") || "", note: f.get("note") || "",
      tags: String(f.get("tags") || "").split(","),
    };
    /* Kept so a repaint after a refusal puts their words back in the boxes
       rather than making them type it all again. */
    ctState.form = { id: body.id, name: body.name, email: body.email, phone: body.phone, note: body.note, tags: body.tags.map(function (t) { return String(t).trim(); }).filter(Boolean) };
    ctState.busy = true; ctState.msg = ""; paintContacts();

    api("contacts", body).then(function (r) {
      var c = r.contact || {};
      ctState.form = null; ctState.busy = false;
      var note = c.phone && !c.phoneOk
        ? " Their number is saved but cannot be messaged yet: " + c.phoneWhy + "."
        : "";
      return ctReload(true).then(function () {
        ctSay((body.id ? "Saved." : (c.name || "They") + " is on your list.") + note, note ? "bad" : "good");
      });
    }).catch(function (e) {
      if (e.status === 402) { ctSay("Your plan does not include the customer list."); location.hash = "plan"; return; }
      ctSay(e.message || "That could not be saved. Try again.");
    });
  }

  function ctDelete(id) {
    var c = ctAll().find(function (x) { return x.id === id; }) || {};
    ctState.busy = true; paintContacts();
    api("contacts/delete", { id: id }).then(function () {
      ctState.killing = ""; ctState.busy = false;
      return ctReload(true).then(function () {
        ctSay((c.name || "That contact") + " has been removed.", "good");
      });
    }).catch(function (e) { ctState.killing = ""; ctSay(e.message || "That could not be removed."); });
  }

  function ctImport() {
    var host = $("#contacts");
    var box = host.querySelector("#ct-csv");
    var text = box ? box.value : "";
    if (!String(text).trim()) return ctSay("Choose a file or paste the rows first.");
    ctState.busy = true; ctState.msg = ""; ctState.result = null; paintContacts();
    api("contacts/import", { csv: text }).then(function (r) {
      ctState.busy = false; ctState.result = r;
      return ctReload(true).then(function () {
        ctState.result = r;
        ctState.msg = ""; paintContacts();
      });
    }).catch(function (e) {
      if (e.status === 402) { ctSay("Your plan does not include the customer list."); location.hash = "plan"; return; }
      ctSay(e.message || "That file could not be imported.");
    });
  }


  /* ---------------- the post composer ----------------
   *
   * Posting is a Pro feature, so this paints nothing at all unless the API
   * said "social" is in the client's features. It does not render a locked
   * teaser: the plan panel above already lists Social posting among the
   * things an upgrade switches on, and a second dead control on the same
   * page is just a second thing to click that does nothing.
   *
   * The caption limit and the Instagram picture rule come down WITH the
   * accounts, from the server's own tables. The counting here is a courtesy
   * so a client is not refused after writing 400 words; the refusal that
   * matters is the one in socialPost, because a limit enforced in the
   * browser is not enforced.
   */
  var SOC_ICON = {
    facebook: "ph-facebook-logo", instagram: "ph-instagram-logo", linkedin: "ph-linkedin-logo",
    tiktok: "ph-tiktok-logo", threads: "ph-at", bluesky: "ph-butterfly", pinterest: "ph-pinterest-logo",
    google: "ph-storefront", gmb: "ph-storefront", x: "ph-x-logo", twitter: "ph-x-logo", youtube: "ph-youtube-logo",
  };
  var socState = { picked: {}, when: "now", busy: false, msg: "", msgTone: "" };

  function socAccounts() { return (data.social && data.social.accounts) || []; }
  function socChosen() { return socAccounts().filter(function (a) { return socState.picked[a.id]; }); }

  /* The strictest limit among the accounts actually ticked - the same
     Math.min the server does, over the same numbers the server sent. */
  function socCap() {
    var ch = socChosen();
    if (!ch.length) return 0;
    return ch.reduce(function (m, a) { return Math.min(m, a.cap || 63206); }, Infinity);
  }

  function socialView() {
    var pl = data.plan;
    if (!pl || (pl.features || []).indexOf("social") < 0) return "";
    var d = data.social;
    if (!d) return '<section class="card soc-card"><p class="soc-load"><i class="ph ph-circle-notch" aria-hidden="true"></i> Loading your connected accounts…</p></section>';

    var head = '<div class="soc-head"><h2><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Post to your social accounts</h2></div>';

    if (d.notLinked) {
      return '<section class="card soc-card">' + head +
        '<p class="soc-note">' + esc(d.note || "Your social workspace is not connected yet.") +
        ' <a href="' + WA_US + '?text=' + encodeURIComponent("Hello Vix Assist, please connect my social accounts.") +
        '" target="_blank" rel="noopener"><b>Message us</b></a> and we will set it up.</p></section>';
    }
    if (d.error) {
      return '<section class="card soc-card soc-bad">' + head + '<p class="soc-note">' + esc(d.error) + "</p></section>";
    }
    var accs = d.accounts || [];
    if (!accs.length) {
      return '<section class="card soc-card">' + head +
        '<p class="soc-note">No social accounts are connected to your workspace yet. ' +
        '<a href="' + WA_US + '?text=' + encodeURIComponent("Hello Vix Assist, I would like to connect my social accounts.") +
        '" target="_blank" rel="noopener"><b>Message us</b></a> and we will connect them.</p></section>';
    }

    var chosen = socChosen(), cap = socCap();
    var needy = chosen.filter(function (a) { return a.needsMedia; });

    return '<section class="card soc-card">' + head +
      '<p class="soc-sub">Pick the accounts, write it once, and send it now or schedule it.</p>' +
      '<div class="soc-accs">' + accs.map(function (a) {
        var on = !!socState.picked[a.id];
        return '<label class="soc-acc' + (on ? " on" : "") + '">' +
          '<input type="checkbox" data-acc="' + esc(a.id) + '"' + (on ? " checked" : "") + ">" +
          '<i class="ph ' + (SOC_ICON[a.platform] || "ph-globe") + '" aria-hidden="true"></i>' +
          "<b>" + esc(a.name || a.platform || "Account") + "</b>" +
          '<span class="soc-plat">' + esc(a.platform || "") + "</span>" +
          "</label>";
      }).join("") + "</div>" +
      '<label class="soc-lab" for="soc-text">What do you want to say?</label>' +
      '<textarea id="soc-text" rows="5" placeholder="Write your post…"></textarea>' +
      '<p class="soc-count" id="soc-count">' +
        (cap ? "0 of " + cap + " characters" + (chosen.length > 1 ? " (the shortest limit among the accounts you picked)" : "") : "Pick an account to see its caption limit.") +
      "</p>" +
      '<label class="soc-lab" for="soc-media">Photo or video link <span class="soc-opt">optional</span></label>' +
      '<input id="soc-media" type="url" inputmode="url" placeholder="https://… a JPEG, PNG, GIF, MP4, MOV or WebM">' +
      '<p class="soc-hint' + (needy.length ? " soc-needs" : "") + '" id="soc-mediahint">' +
        (needy.length
          ? "A post to " + esc(needy[0].platform.replace(/^./, function (x) { return x.toUpperCase(); })) + " must include a photo or a video."
          : "Paste a secure link to the picture or clip you want with it.") +
      "</p>" +
      '<div class="soc-when">' +
        '<label class="soc-radio' + (socState.when === "now" ? " on" : "") + '"><input type="radio" name="soc-when" value="now"' + (socState.when === "now" ? " checked" : "") + "> Send now</label>" +
        '<label class="soc-radio' + (socState.when === "later" ? " on" : "") + '"><input type="radio" name="soc-when" value="later"' + (socState.when === "later" ? " checked" : "") + "> Schedule it</label>" +
      "</div>" +
      (socState.when === "later"
        ? '<label class="soc-lab" for="soc-at">When?</label><input id="soc-at" type="datetime-local" min="' + socMin() + '">' +
          '<p class="soc-hint">At least two minutes from now, in your own time zone.</p>'
        : "") +
      (socState.msg ? '<p class="soc-msg ' + socState.msgTone + '">' + esc(socState.msg) + "</p>" : "") +
      '<div class="soc-go">' +
        '<button type="button" class="btn btn-primary" id="soc-send"' + (socState.busy ? " disabled" : "") + ">" +
          (socState.busy ? "Sending…" : socState.when === "later" ? "Schedule post" : "Post now") +
        "</button>" +
        '<button type="button" class="btn btn-ghost" id="soc-draft"' + (socState.busy ? " disabled" : "") + ">Save as draft</button>" +
      "</div>" +
    "</section>";
  }

  /* datetime-local wants local wall-clock, not UTC, and it has no seconds. */
  function socMin() {
    var t = new Date(Date.now() + 150000 - new Date().getTimezoneOffset() * 60000);
    return t.toISOString().slice(0, 16);
  }

  function socialWire() {
    var host = $("#social");
    if (!host) return;
    var text = host.querySelector("#soc-text"), count = host.querySelector("#soc-count");

    /* onchange, not addEventListener: #social itself survives every
       repaint, so a listener ADDED here would stack - ten repaints, ten
       handlers, one tick firing ten times. Assigning replaces. */
    host.onchange = function (e) {
      var a = e.target.closest("[data-acc]");
      if (a) {
        socState.picked[a.dataset.acc] = a.checked;
        socState.msg = "";
        socState.draft = text ? text.value : "";
        paintSocial();
        return;
      }
      if (e.target.name === "soc-when") {
        socState.when = e.target.value;
        socState.draft = text ? text.value : "";
        socState.media = (host.querySelector("#soc-media") || {}).value || "";
        paintSocial();
      }
    };

    if (text) {
      /* Restored across a repaint, because a client who ticks a second
         account after writing four paragraphs should not lose them. */
      if (socState.draft) text.value = socState.draft;
      var tell = function () {
        var cap = socCap(), n = text.value.length;
        if (!count) return;
        if (!cap) { count.textContent = "Pick an account to see its caption limit."; count.className = "soc-count"; return; }
        count.textContent = n + " of " + cap + " characters" + (socChosen().length > 1 ? " (the shortest limit among the accounts you picked)" : "");
        count.className = "soc-count" + (n > cap ? " over" : n > cap * 0.9 ? " near" : "");
      };
      text.addEventListener("input", tell); tell();
    }
    var med = host.querySelector("#soc-media");
    if (med && socState.media) med.value = socState.media;

    var send = host.querySelector("#soc-send"), draft = host.querySelector("#soc-draft");
    if (send) send.addEventListener("click", function () { socSend(false); });
    if (draft) draft.addEventListener("click", function () { socSend(true); });
  }

  /* The extension is the only thing a browser can tell us about a link it
     has never fetched. The server checks the type against its own list, so a
     wrong guess here is refused there rather than posted. */
  function socType(url) {
    var m = String(url).toLowerCase().match(/\.(jpe?g|png|gif|mp4|mov|webm)(?:[?#]|$)/);
    if (!m) return "";
    return { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", gif: "image/gif", mp4: "video/mp4", mov: "video/mov", webm: "video/webm" }[m[1]];
  }

  function socSend(asDraft) {
    var host = $("#social");
    var text = host.querySelector("#soc-text"), med = host.querySelector("#soc-media"), at = host.querySelector("#soc-at");
    var body = { type: "post", accountIds: socChosen().map(function (a) { return a.id; }), summary: text ? text.value : "" };
    socState.draft = body.summary;
    socState.media = med ? med.value.trim() : "";

    var say = function (m, tone) { socState.msg = m; socState.msgTone = tone || "bad"; socState.busy = false; paintSocial(); };

    if (!body.accountIds.length) return say("Pick at least one account to post to.");
    if (socState.media) {
      var ty = socType(socState.media);
      if (!/^https:\/\//.test(socState.media)) return say("The photo or video link has to start with https://");
      if (!ty) return say("We could not tell what kind of file that is. Use a link ending in .jpg, .png, .gif, .mp4, .mov or .webm");
      body.media = [{ url: socState.media, type: ty }];
    }
    if (!body.summary.trim() && !(body.media || []).length) return say("Write something, or add a photo or video.");
    /* Checked here as well as on the server, for the same reason as the
       caption count: a round trip to be told what the page already knew is a
       round trip the client waits through. The server still refuses it. */
    var needy = socChosen().filter(function (a) { return a.needsMedia; });
    if (needy.length && !(body.media || []).length)
      return say("A post to " + needy[0].platform.replace(/^./, function (x) { return x.toUpperCase(); }) + " must include a photo or a video.");
    if (asDraft) body.draft = true;
    else if (socState.when === "later") {
      if (!at || !at.value) return say("Pick the date and time you want it to go out.");
      var t = new Date(at.value).getTime();
      if (!t) return say("That date did not make sense. Please pick the time again.");
      if (t < Date.now() + 120000) return say("Please pick a time at least two minutes from now.");
      body.scheduleDate = new Date(t).toISOString();
    }

    socState.busy = true; socState.msg = ""; paintSocial();
    api("social/post", body).then(function (r) {
      var n = r.accounts || body.accountIds.length;
      var where = n === 1 ? "1 account" : n + " accounts";
      socState.picked = {}; socState.draft = ""; socState.media = ""; socState.when = "now";
      say(r.status === "draft" ? "Saved as a draft on " + where + "."
        : r.scheduledFor ? "Scheduled for " + VX.date(r.scheduledFor, true) + " on " + where + "."
        : "Posted to " + where + ".", "good");
    }).catch(function (e) {
      if (e.status === 401) { showLogin(); return; }
      /* 402 is the gate: the trial ran out mid-session. Send them to the
         plan panel that is already on this page rather than explaining. */
      if (e.status === 402) { say(e.message || "Your plan does not include social posting."); location.hash = "plan"; return; }
      say(e.message || "The post could not be sent. Nothing was published.");
    });
  }

  function paintSocial() {
    var host = $("#social");
    if (!host) return;
    var pl = data.plan;
    if (!pl || (pl.features || []).indexOf("social") < 0) { host.innerHTML = ""; return; }
    /* Fetched once, on the first paint that is entitled to it. A client
       whose connection is broken sees the reason, never an empty list
       dressed up as "you have nothing connected". */
    if (!data.social && !data.socialLoading) {
      data.socialLoading = true;
      api("social/accounts").then(function (r) { data.social = r; }).catch(function (e) {
        data.social = e.status === 402 ? { accounts: [], notLinked: true, note: "Social posting is not part of your plan yet." }
          : { accounts: [], error: e.message || "We could not load your connected accounts." };
      }).finally(function () { data.socialLoading = false; paintSocial(); });
    }
    host.innerHTML = socialView();
    socialWire();
  }

  function view(p) {
    var t = VX.TYPE[p.type] || VX.TYPE.other, last = p.stage >= p.stages.length - 1;
    var C = 2 * Math.PI * 56, off = C * (1 - p.progress / 100);
    var html = '<div class="grid">', bl = p.billing;
    var DUE = { now: "Payment due now", overdue: "Payment overdue", soon: "Payment due soon", "delivery-due": "Your project is delivered: final payment due" };
    function dueDate(x) { return x.due === "delivery" ? "on delivery" : x.due === "now" ? "today" : new Date(x.due).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }
    if (bl && bl.next && DUE[bl.next.state] && !bl.next.claimed) {
      html += '<section class="card c12 paybar ' + bl.next.state + '"><span class="pb-ic"><i class="ph-fill ph-credit-card" aria-hidden="true"></i></span><div><b>' + DUE[bl.next.state] + ": " + VX.money(bl.next.amount, bl.currency) + "</b><span>" +
        (bl.next.state === "overdue" ? "This payment was due " + dueDate(bl.next) + ". " : bl.next.state === "soon" ? "Due " + dueDate(bl.next) + (bl.next.days === 0 ? " (today)" : "") + ". " : "") +
        "Your finished files and live website unlock once you've paid in full.</span></div><a class=\"btn btn-p\" href=\"" + esc(bl.payUrl) + "\">Pay now</a></section>";
    } else if (bl && bl.next && bl.next.claimed) {
      html += '<section class="card c12 paybar claimed"><span class="pb-ic"><i class="ph-fill ph-hourglass-medium" aria-hidden="true"></i></span><div><b>We\'re confirming your bank transfer of ' + VX.money(bl.next.amount, bl.currency) + "</b><span>Thank you! We'll update this as soon as it arrives.</span></div></section>";
    }
    html += '<section class="card c8" id="sec-progress"><div class="overview"><div class="ring"><svg viewBox="0 0 132 132"><circle class="t" cx="66" cy="66" r="56"/><circle class="v" cx="66" cy="66" r="56" stroke-dasharray="' + C + '" stroke-dashoffset="' + C + '" data-off="' + off + '"/></svg><b>' + p.progress + '%<small>complete</small></b></div>' +
      '<div><span class="badge' + (last ? " live" : "") + '"><i class="ph ' + t.icon + '" aria-hidden="true"></i>' + t.label + "</span>" +
      '<h2 class="ov-title">' + esc(p.title) + '</h2><p class="ov-status">' + esc(p.status) + "</p>" +
      '<div class="facts"><span><i class="ph ph-calendar-check" aria-hidden="true"></i>Started ' + VX.date(p.paidAt) + "</span>" +
      (p.eta ? '<span><i class="ph ph-flag-checkered" aria-hidden="true"></i>Expected ' + esc(p.eta) + "</span>" : "") +
      (bl ? '<span><i class="ph ph-receipt" aria-hidden="true"></i>' + (bl.fullyPaid ? "Paid in full" : "Paid " + VX.money(bl.paid, bl.currency) + " of " + VX.money(bl.total, bl.currency)) + "</span>" : p.amount ? '<span><i class="ph ph-receipt" aria-hidden="true"></i>Paid ' + VX.money(p.amount, p.currency) + "</span>" : "") + "</div></div></div>" +
      '<ol class="stages" style="margin-top:22px">' + p.stages.map(function (s, i) { return '<li class="' + (i < p.stage ? "done" : i === p.stage ? "now" : "") + '">' + esc(s) + "</li>"; }).join("") + "</ol></section>";

    // deliveries + links
    var items = "";
    if (p.liveUrl) items += lnk(p.liveUrl, "ph-globe", "Visit your live website", p.liveUrl, false, true);
    if (p.liveLocked) items += lockedItem("ph-globe", "Your live website", bl);
    if (p.previewUrl) items += lnk(p.previewUrl, "ph-eye", "Preview your project", p.previewUrl, false, true);
    (p.deliverables || []).slice().reverse().forEach(function (d) {
      if (d.locked) { items += lockedItem(d.size ? "ph-file-arrow-down" : "ph-link", d.title, bl, d.isNew); return; }
      var href = d.fileId ? "/api/file/" + d.fileId : d.url;
      items += lnk(href, d.fileId ? "ph-download-simple" : "ph-link", d.title, d.fileId ? (d.name || "File") + " · " + VX.size(d.size) + " · " + VX.date(d.at) : VX.date(d.at), d.isNew, !d.fileId);
      items += (p.reviews && p.reviews[d.id]) ? '<div class="rv-act"><span class="done"><i class="ph-fill ph-check-circle" aria-hidden="true"></i>You reviewed this delivery. Thank you!</span></div>'
        : '<div class="rv-act"><button type="button" data-rv-d="' + esc(d.id) + '" data-rv-t="' + esc(d.title) + '"><i class="ph ph-star" aria-hidden="true"></i>Review this delivery</button></div>';
    });
    html += '<section class="card c4" id="sec-deliveries"><h2><i class="ph ph-package" aria-hidden="true"></i>Your deliveries</h2><div class="links">' + (items || '<div class="empty"><i class="ph ph-hourglass-medium" aria-hidden="true"></i>Your files and links will pop up here as soon as they\'re ready.</div>') + "</div></section>";

    // payments
    if (bl && bl.type !== "full") {
      var pct = Math.round(bl.paid / bl.total * 100);
      html += '<section class="card c12" id="sec-payments"><h2><i class="ph ph-wallet" aria-hidden="true"></i>Your payments</h2><div class="pay-sum"><div><span class="muted">' + esc(bl.label) + "</span><b>" + VX.money(bl.paid, bl.currency) + ' <small>of ' + VX.money(bl.total, bl.currency) + " paid</small></b>" +
        '<div class="pay-bar"><i style="width:' + pct + '%"></i></div></div>' + (bl.next && !bl.next.claimed ? '<a class="btn btn-p" href="' + esc(bl.payUrl) + '">Pay ' + VX.money(bl.next.amount, bl.currency) + (bl.next.state === "scheduled" || bl.next.state === "after-delivery" ? " early" : " now") + "</a>" : bl.fullyPaid ? '<span class="badge live">Paid in full ✓</span>' : "") + "</div>" +
        '<ol class="pay-sched">' + bl.items.map(function (x) {
          var st = x.status === "paid" ? "paid" : bl.next && bl.next.i === x.i ? bl.next.state : "upcoming";
          var lab = x.status === "paid" ? "Paid " + VX.date(x.paidAt) : bl.next && bl.next.i === x.i && DUE[bl.next.state] ? DUE[bl.next.state].replace(/:.*/, "") : x.due === "delivery" ? "Due on delivery" : "Due " + dueDate(x);
          return '<li class="' + st + '"><span>Payment ' + (x.i + 1) + "</span><em>" + lab + "</em><b>" + VX.money(x.amount, bl.currency) + "</b></li>";
        }).join("") + "</ol>" +
        (bl.fullyPaid ? "" : '<p class="note" style="margin:12px 0 0"><i class="ph ph-lock-simple" aria-hidden="true"></i> Your finished files and live website are released once you\'ve paid in full.</p>') + "</section>";
    }

    /* Asking to be billed.
       A client who wants to pay for something extra used to have to message
       and wait for somebody to notice. This puts the request straight into
       the admin notifications with the amount and the reason attached, and
       Promise gets a phone alert for it like any other payment event. */
    html += '<section class="card c12" id="sec-ask"><h2><i class="ph ph-hand-coins" aria-hidden="true"></i>Need to pay for something else?</h2>' +
      '<p class="muted" style="margin:4px 0 14px">Extra pages, another service, more hours - tell us what you need and we\'ll send you a secure payment link. Nothing is charged until you get the link and choose to pay it.</p>' +
      '<div style="display:grid;gap:12px">' +
      '<label>What do you need?<input id="ask-what" placeholder="e.g. two extra pages on the website"></label>' +
      '<div class="row"><label>Roughly what budget? (optional)<input id="ask-amt" type="number" min="0" placeholder="Leave blank if unsure"></label>' +
      '<label>Currency<select id="ask-cur"><option value="">—</option><option>NGN</option><option>GBP</option><option>USD</option><option>EUR</option></select></label></div>' +
      '<div class="acts"><button class="btn btn-p" type="button" id="ask-go"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Ask for a payment link</button><span class="note" id="ask-msg"></span></div>' +
      "</div></section>";

    // growth
    if (p.metricKeys.length) {
      html += '<section class="card c12"><h2><i class="ph ph-chart-line-up" aria-hidden="true"></i>Your growth</h2>';
      if ((p.metrics || []).length) {
        if (!metricKey || p.metricKeys.indexOf(metricKey) < 0) metricKey = p.metricKeys[0];
        html += '<div class="kpis">' + p.metricKeys.map(function (k) {
          var rows = p.metrics.filter(function (m) { return m[k] != null; }), lastV = rows.length ? rows[rows.length - 1][k] : 0, prev = rows.length > 1 ? rows[rows.length - 2][k] : null;
          var ch = prev ? Math.round((lastV - prev) / prev * 100) : null;
          return '<button type="button" class="kpi" data-k="' + k + '" aria-pressed="' + (k === metricKey) + '"><span>' + k + "</span><b>" + VX.short(lastV) + "</b>" + (ch != null ? '<small class="' + (ch >= 0 ? "up" : "down") + '">' + (ch >= 0 ? "▲ " : "▼ ") + Math.abs(ch) + "% vs last</small>" : '<small class="muted">Latest</small>') + "</button>";
        }).join("") + "</div>";
        var rows = p.metrics.filter(function (m) { return m[metricKey] != null; }).map(function (m) { return { date: m.date, value: m[metricKey] }; });
        html += '<div id="chart">' + VX.chart(rows, COLORS[metricKey] || "#9db4ff") + "</div>";
      } else html += '<div class="empty"><i class="ph ph-chart-bar" aria-hidden="true"></i>Your growth numbers (' + p.metricKeys.join(", ") + ") will appear here once your " + (p.type === "tiktok" ? "videos start posting" : p.type === "website" ? "website is live" : "system is live") + ".</div>";
      html += "</section>";
    }

    // updates
    html += '<section class="card c6" id="sec-updates"><h2><i class="ph ph-megaphone" aria-hidden="true"></i>Project updates</h2><ul class="feed">' + (p.updates || []).slice().reverse().map(function (u) { return "<li>" + esc(u.text) + "<time>" + VX.date(u.at, true) + "</time></li>"; }).join("") + "</ul></section>";

    // messages
    html += '<section class="card c6" id="sec-messages"><h2><i class="ph ph-chats-circle" aria-hidden="true"></i>Messages</h2><div class="chat" id="chat">' +
      ((p.messages || []).length ? p.messages.map(function (m) { return '<div class="msg ' + (m.from === "client" ? "mine" : "them") + '">' + esc(m.text) + "<time>" + (m.from === "client" ? "You" : "Vix Assist") + " · " + VX.date(m.at, true) + "</time></div>"; }).join("") : '<div class="empty"><i class="ph ph-chat-teardrop-text" aria-hidden="true"></i>Ask a question or request a change. We usually reply within one business day.</div>') +
      '</div><form class="send" id="send"><label class="sr" style="flex:1"><span hidden>Message</span><textarea name="text" rows="2" placeholder="Request a change or ask a question…" required></textarea></label><button class="btn btn-p" type="submit"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i>Send</button></form><p class="err" id="send-err"></p></section>';

    var reviewedProject = p.reviews && p.reviews.project;
    html += '<section class="card c12 help" id="sec-reviews"><div><h2><i class="ph ph-star" aria-hidden="true"></i>How are we doing?</h2><p class="muted">Review each delivery as it arrives, the project as a whole, or how easy our website is to use. Your reviews show a <b>Verified client</b> badge and appear on vixassist.com once approved.</p></div><div class="acts">' +
      (reviewedProject ? '<span class="note ok"><i class="ph-fill ph-check-circle" aria-hidden="true"></i> Project reviewed</span>' : '<button class="btn btn-p" type="button" data-rv-d="" data-rv-t="' + esc(p.title) + '"><i class="ph ph-pencil-simple" aria-hidden="true"></i>Review this project</button>') +
      '<button class="btn btn-g" type="button" data-rv-site><i class="ph ph-browser" aria-hidden="true"></i>Rate our website</button><a class="btn btn-g" href="/reviews.html#all" target="_blank" rel="noopener">Read reviews</a></div></section>';
    // What else we can run for them. Each goes to that service's own page,
    // carrying the account so the enquiry arrives already identified.
    html += '<section class="card c12 help" id="sec-more"><div><h2><i class="ph ph-squares-four" aria-hidden="true"></i>Want us to run more for you?</h2><p class="muted">Add a service to your account. Each one is quoted to your business before anything starts, and nothing changes on what you already have.</p></div><div class="acts">' +
      '<a class="btn btn-p" href="/real-estate.html?from=portal"><i class="ph ph-buildings" aria-hidden="true"></i>Real estate customer management</a>' +
      '<a class="btn btn-g" href="/tiktok.html?from=portal"><i class="ph ph-tiktok-logo" aria-hidden="true"></i>TikTok promotion</a>' +
      '<a class="btn btn-g" href="https://design.vixassist.com/" target="_blank" rel="noopener"><i class="ph ph-browser" aria-hidden="true"></i>A website</a>' +
      '<a class="btn btn-g" href="/va-services.html?from=portal"><i class="ph ph-user-focus" aria-hidden="true"></i>A virtual assistant</a></div></section>';
    html += '<section class="card c12 help" id="sec-help"><div><h2>Need anything?</h2><p class="muted">Message us here, on WhatsApp or by email. A real person replies.</p></div><div class="acts"><a class="btn btn-wa" href="' + WA_US + '" target="_blank" rel="noopener"><i class="ph-fill ph-whatsapp-logo" aria-hidden="true"></i>WhatsApp UK</a><a class="btn btn-g" href="https://wa.me/message/WV3WLO4FC656K" target="_blank" rel="noopener">WhatsApp Nigeria</a><a class="btn btn-g" href="mailto:support@vixassist.com">Email us</a></div></section>';
    return html + "</div>";
  }

  function lockedItem(icon, title, bl, isNew) {
    return '<div class="lnk locked' + (isNew ? " new" : "") + '"><span class="ic"><i class="ph ' + icon + '" aria-hidden="true"></i></span><div><b>' + esc(title) + (isNew ? '<span class="pill-new">Ready</span>' : "") + "</b><span>🔒 Unlocks when you've paid in full" + (bl && bl.next ? " · " + VX.money(bl.balance, bl.currency) + " left" : "") + '</span></div>' + (bl ? '<a class="btn btn-p btn-sm" href="' + esc(bl.payUrl) + '">Pay</a>' : "") + "</div>";
  }
  function lnk(href, icon, title, sub, isNew, ext) {
    return '<a class="lnk' + (isNew ? " new" : "") + '" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : "") + '><span class="ic"><i class="ph ' + icon + '" aria-hidden="true"></i></span><div><b>' + esc(title) + (isNew ? '<span class="pill-new">New</span>' : "") + "</b><span>" + esc(sub) + '</span></div><i class="ph ' + (ext ? "ph-arrow-up-right" : "ph-download-simple") + '" aria-hidden="true"></i></a>';
  }

  function wire(p) {
    var askGo = $("#ask-go");
    if (askGo) askGo.addEventListener("click", function () {
      var what = $("#ask-what").value.trim(), msg = $("#ask-msg");
      if (!what) { msg.innerHTML = '<span class="err">Tell us what you need first.</span>'; return; }
      askGo.disabled = true; msg.textContent = "Sending…";
      api("pay/ask", { what: what, amount: $("#ask-amt").value, currency: $("#ask-cur").value })
        .then(function () {
          msg.innerHTML = '<span class="ok">Sent ✓ We\'ll send your payment link shortly.</span>';
          $("#ask-what").value = ""; $("#ask-amt").value = "";
          askGo.disabled = false;
        })
        .catch(function (x) { msg.innerHTML = '<span class="err">' + esc(x.message) + "</span>"; askGo.disabled = false; });
    });
    requestAnimationFrame(function () { var v = document.querySelector(".ring .v"); if (v) v.style.strokeDashoffset = v.dataset.off; });
    document.querySelectorAll("[data-rv-d]").forEach(function (b) { b.addEventListener("click", function () { reviewBox(p, b.dataset.rvD, b.dataset.rvT); }); });
    document.querySelectorAll("[data-rv-site]").forEach(function (b) { b.addEventListener("click", function () { reviewBox(p, null, "Our website"); }); });
    var chat = $("#chat"); if (chat) chat.scrollTop = chat.scrollHeight;
    document.querySelectorAll(".kpi").forEach(function (b) { b.addEventListener("click", function () { metricKey = b.dataset.k; render(); }); });
    $("#send").addEventListener("submit", function (e) {
      e.preventDefault();
      var ta = e.target.text, btn = e.target.querySelector("button");
      if (!ta.value.trim()) return;
      btn.disabled = true; $("#send-err").textContent = "";
      api("message", { projectId: p.id, text: ta.value }).then(function (d) {
        var i = data.projects.findIndex(function (x) { return x.id === p.id; }); data.projects[i] = d.project; render();
      }).catch(function (er) { $("#send-err").textContent = er.message; btn.disabled = false; });
    });
  }



  /* review a delivery, the whole project, or the website, without leaving the dashboard */
  function reviewBox(p, deliverableId, title) {
    var site = deliverableId === null, m = document.getElementById("rv-modal");
    if (!m) { m = document.createElement("div"); m.id = "rv-modal"; m.className = "rv-modal"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true"); document.body.appendChild(m); }
    var heading = site ? "How easy is our website to use?" : deliverableId ? "How was this delivery?" : "How was your project overall?";
    m.innerHTML = '<form class="rv-box" novalidate><button class="x" type="button" aria-label="Close" data-x><i class="ph ph-x" aria-hidden="true"></i></button>' +
      "<h2>" + heading + '</h2><p class="muted" style="margin:0">' + (site ? "Tell us about the design and ease of use of vixassist.com and this dashboard." : "About: <b>" + esc(title) + "</b>") + "</p>" +
      '<div><b style="font-size:13px">Your rating</b><div class="rv-stars" role="radiogroup" aria-label="Star rating">' + [1, 2, 3, 4, 5].map(function (n) { return '<button type="button" role="radio" aria-checked="false" aria-label="' + n + ' star' + (n > 1 ? "s" : "") + '" data-s="' + n + '">★</button>'; }).join("") + "<span></span></div></div>" +
      '<label>Headline (optional)<input name="title" maxlength="120" placeholder="Sum it up in a few words"></label>' +
      '<label>Your review<textarea name="text" rows="4" maxlength="3000" placeholder="' + (site ? "What was easy, and what was confusing or slow?" : "What did you like, and what could be better?") + '"></textarea></label>' +
      '<p class="err" role="alert" style="margin:0"></p><div class="rv-cta"><button class="btn btn-p" type="submit">Submit review</button><button class="btn btn-g" type="button" data-x>Cancel</button></div>' +
      '<p class="muted" style="margin:0;font-size:12px">Your review is checked before it appears on vixassist.com with a Verified client badge.</p></form>';
    m.hidden = false;
    var f = m.querySelector("form"), rating = 0, stars = f.querySelectorAll("[data-s]");
    var paint = function (n) { stars.forEach(function (b, i) { b.classList.toggle("on", i < n); b.setAttribute("aria-checked", i + 1 === rating); }); };
    f.querySelector(".rv-stars").addEventListener("click", function (e) { var b = e.target.closest("[data-s]"); if (!b) return; rating = +b.dataset.s; paint(rating); f.querySelector(".err").textContent = ""; f.querySelector(".rv-stars span").textContent = ["", "Poor", "Fair", "Good", "Very good", "Excellent"][rating]; });
    var close = function () { m.hidden = true; };
    m.querySelectorAll("[data-x]").forEach(function (b) { b.onclick = close; });
    m.onclick = function (e) { if (e.target === m) close(); };
    f.addEventListener("submit", function (e) {
      e.preventDefault();
      var err = f.querySelector(".err"), btn = f.querySelector("[type=submit]"); err.textContent = "";
      if (!rating) { err.textContent = "Please choose a star rating."; return; }
      btn.disabled = true;
      var body = { rating: rating, title: f.elements.title.value, text: f.elements.text.value };
      if (site) body.experience = "site"; else { body.projectId = p.id; body.deliverableId = deliverableId; if (deliverableId) body.experience = "delivery"; }
      api("reviews", body).then(function () {
        if (!site) { p.reviews = p.reviews || {}; p.reviews[deliverableId || "project"] = "pending"; data.projects.forEach(function (x) { if (x.id === p.id) x.reviews = p.reviews; }); render(); }
        m.hidden = false;
        m.innerHTML = '<div class="rv-box rv-ok"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><b>Thank you for your review!</b><p class="muted">It will appear on vixassist.com once it has been approved, usually within one working day.</p><div class="rv-cta" style="justify-content:center"><a class="btn btn-g" href="/reviews.html#all" target="_blank" rel="noopener">See all reviews</a><button class="btn btn-p" type="button" data-x>Done</button></div></div>';
        m.querySelector("[data-x]").onclick = close;
      }).catch(function (x) { err.textContent = x.message; btn.disabled = false; });
    });
    setTimeout(function () { stars[4].focus(); }, 50);
  }

  /* live chat: check for new messages from Vix every 15 seconds */
  function chatHtml(p) {
    return (p.messages || []).map(function (m) { return '<div class="msg ' + (m.from === "client" ? "mine" : "them") + '">' + esc(m.text) + "<time>" + (m.from === "client" ? "You" : "Vix Assist") + " · " + VX.date(m.at, true) + "</time></div>"; }).join("");
  }
  setInterval(function () {
    if (!data || $("#dash-view").hidden || document.visibilityState !== "visible") return;
    api("me").then(function (d) {
      var oldP = data.projects.find(function (x) { return x.id === current; });
      var newP = d.projects.find(function (x) { return x.id === current; });
      data = d;
      if (!oldP || !newP) return;
      var before = (oldP.messages || []).length, after = (newP.messages || []).length;
      if (after > before) {
        var chat = $("#chat");
        if (chat) { chat.innerHTML = chatHtml(newP); chat.scrollTop = chat.scrollHeight; }
        var last = newP.messages[after - 1];
        if (last && last.from === "vix") {
          $("#toast-t").textContent = "💬 New message from Vix Assist";
          $("#toast-s").textContent = last.text.length > 90 ? last.text.slice(0, 90) + "…" : last.text;
          $("#toast").classList.add("show"); setTimeout(function () { $("#toast").classList.remove("show"); }, 8000);
          api("seen", { projectId: newP.id }).catch(function () {});
        }
      }
    }).catch(function () {});
  }, 15000);

  var announced = {};
  function announce(p) {
    if (announced[p.id]) return; announced[p.id] = true;
    var fresh = (p.deliverables || []).filter(function (d) { return d.isNew; });
    var title, sub, bl = p.billing;
    var DUEPOP = { now: "💳 Payment due now", overdue: "⚠️ Your payment is overdue", soon: "💳 Payment due soon", "delivery-due": "🎉 Your project is ready: final payment due" };
    if (bl && bl.next && DUEPOP[bl.next.state] && !bl.next.claimed) { title = DUEPOP[bl.next.state] + ": " + VX.money(bl.next.amount, bl.currency); sub = (fresh.some(function (d) { return d.locked; }) ? "Your new delivery is ready and unlocks once you've paid in full. " : "") + "Tap Pay now at the top of your dashboard."; }
    else if (fresh.length) { title = fresh.length === 1 ? "🎉 " + fresh[0].title + " is ready!" : "🎉 " + fresh.length + " new deliveries are ready!"; sub = fresh.some(function (d) { return d.locked; }) ? "It unlocks once you've paid in full. See Your payments below." : "Find them under Your deliveries, then tap Review this delivery to tell us how it went."; }
    else if (p.unreadClient) { title = "You have " + p.unreadClient + " new update" + (p.unreadClient > 1 ? "s" : ""); sub = "Your project is moving forward."; }
    else return;
    $("#toast-t").textContent = title; $("#toast-s").textContent = sub;
    setTimeout(function () { $("#toast").classList.add("show"); }, 700);
    setTimeout(function () { $("#toast").classList.remove("show"); }, 9000);
    api("seen", { projectId: p.id }).catch(function () {});
  }

  /* ---------- Dashboard assistant: answers questions about the account, takes the client
     to the right section, sends issues to the team, and suggests a fitting upgrade ---------- */
  var assistant = (function () {
    var box, log, form, input, history = [], aiOff = false, busy = false, greetedFor = null;
    var LINKS = { book_call: "/book/", pricing: "/#pricing", guides: "/#ecosystem", whatsapp: WA_US };
    function cur() { return data && data.projects.find(function (x) { return x.id === current; }); }
    function build() {
      if (box) return;
      var btn = document.createElement("button");
      btn.type = "button"; btn.className = "as-btn"; btn.id = "as-btn"; btn.setAttribute("aria-controls", "as-panel"); btn.setAttribute("aria-expanded", "false");
      btn.innerHTML = '<i class="ph-fill ph-sparkle" aria-hidden="true"></i><span>Ask assistant</span><b class="as-dot" hidden></b>';
      box = document.createElement("section");
      box.className = "as-panel"; box.id = "as-panel"; box.hidden = true; box.setAttribute("aria-label", "Dashboard assistant");
      box.innerHTML = '<header><span class="as-av"><i class="ph-fill ph-sparkle" aria-hidden="true"></i></span><div><b>Your Vix Assist assistant</b><small>Answers about your project · sends issues to the team</small></div><button type="button" class="as-x" aria-label="Close assistant"><i class="ph ph-x" aria-hidden="true"></i></button></header>' +
        '<div class="as-log" aria-live="polite"></div>' +
        '<div class="as-quick"></div>' +
        '<form class="as-form"><label class="sr" style="flex:1"><span hidden>Ask a question</span><input name="q" autocomplete="off" maxlength="1500" placeholder="Ask about your project, payments, anything…"></label><button class="btn btn-p btn-sm" type="submit" aria-label="Send"><i class="ph ph-paper-plane-tilt" aria-hidden="true"></i></button></form>';
      document.body.appendChild(btn); document.body.appendChild(box);
      log = box.querySelector(".as-log"); form = box.querySelector(".as-form"); input = form.elements.q;
      btn.addEventListener("click", function () { toggle(box.hidden); });
      box.querySelector(".as-x").addEventListener("click", function () { toggle(false); });
      form.addEventListener("submit", function (e) { e.preventDefault(); var q = input.value.trim(); if (q) { input.value = ""; ask(q); } });
      box.querySelector(".as-quick").addEventListener("click", function (e) { var b = e.target.closest("[data-q]"); if (b) ask(b.dataset.q); });
      log.addEventListener("click", function (e) { var b = e.target.closest("[data-act]"); if (b) act(b.dataset.act); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !box.hidden) toggle(false); });
    }
    function toggle(open) {
      box.hidden = !open; var b = document.getElementById("as-btn"); b.setAttribute("aria-expanded", String(open)); b.classList.toggle("open", open);
      if (open) { b.querySelector(".as-dot").hidden = true; setTimeout(function () { input.focus(); }, 50); log.scrollTop = log.scrollHeight; }
    }
    function fmt(t) {
      return esc(t).replace(/\b((?:https?:\/\/)?(?:www\.)?vixassist\.com(?:\/[^\s<]*)?)/g, function (u) { var clean = u.replace(/[.,)]+$/, ""), rest = u.slice(clean.length); return '<a href="' + (clean.indexOf("http") === 0 ? clean : "https://" + clean) + '" target="_blank" rel="noopener">' + clean + "</a>" + rest; })
        .replace(/\bsupport@vixassist\.com\b/g, '<a href="mailto:support@vixassist.com">support@vixassist.com</a>').replace(/\n/g, "<br>");
    }
    function add(who, html, actions) {
      var d = document.createElement("div"); d.className = "as-msg " + (who === "me" ? "as-me" : "as-bot"); d.innerHTML = html;
      if (actions && actions.length) d.innerHTML += '<div class="as-acts">' + actions.map(function (a) { return '<button type="button" class="btn btn-g btn-sm" data-act="' + esc(a.type) + '">' + esc(a.label) + "</button>"; }).join("") + "</div>";
      log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
    }
    function act(type) {
      var p = cur();
      var SEC = { progress: "sec-progress", deliveries: "sec-deliveries", payments: "sec-payments", updates: "sec-updates", messages: "sec-messages" };
      if (SEC[type]) {
        var el = document.getElementById(SEC[type]) || (type === "payments" ? document.getElementById("sec-progress") : null);
        if (el) { if (window.innerWidth < 760) toggle(false); el.scrollIntoView({ behavior: "smooth", block: "start" }); el.classList.add("as-flash"); setTimeout(function () { el.classList.remove("as-flash"); }, 1800); if (type === "messages") { var ta = document.querySelector("#send textarea"); if (ta) setTimeout(function () { ta.focus({ preventScroll: true }); }, 500); } }
        return;
      }
      if (type === "pay_now") { if (p && p.billing) location.href = p.billing.payUrl; else act("payments"); return; }
      if (type === "review_project" && p) { reviewBox(p, "", p.title); return; }
      if (type === "rate_website" && p) { reviewBox(p, null, "Our website"); return; }
      if (LINKS[type]) window.open(LINKS[type], "_blank", "noopener");
    }
    function ctx(p) {
      var bl = p.billing, ups = p.updates || [], last = ups[ups.length - 1], fresh = (p.deliverables || []).filter(function (d) { return d.isNew; });
      return { bl: bl, last: last, fresh: fresh, stage: p.stages[p.stage] || "", due: bl && bl.next && !bl.next.claimed && /now|overdue|soon|delivery-due/.test(bl.next.state) };
    }
    /* first message: what's new and what's next, worked out from the account, no AI needed */
    function greet(p) {
      var x = ctx(p), first = (data.client.name || "").split(" ")[0], lines = [], actions = [];
      lines.push("Hi " + esc(first || "there") + "! Here's where <b>" + esc(p.title) + "</b> stands:");
      lines.push("• Stage: <b>" + esc(x.stage) + "</b>, " + p.progress + "% complete" + (p.eta ? " (expected " + esc(VX.date(p.eta)) + ")" : "") + ".");
      if (x.last) lines.push("• Latest update: " + esc(x.last.text.length > 140 ? x.last.text.slice(0, 140) + "…" : x.last.text));
      if (x.fresh.length) { lines.push("• New: " + esc(x.fresh.map(function (d) { return d.title; }).join(", ")) + "."); actions.push({ type: "deliveries", label: "See deliveries" }); }
      if (x.due) { lines.push("• Next payment: <b>" + VX.money(x.bl.next.amount, x.bl.currency) + "</b>" + (x.bl.next.due === "delivery" ? " on delivery" : x.bl.next.due === "now" ? ", due now" : ", due " + esc(VX.date(x.bl.next.due))) + "."); actions.push({ type: "pay_now", label: "Pay now" }); }
      else if (x.bl && x.bl.next && x.bl.next.claimed) lines.push("• We're confirming your bank transfer.");
      if (p.unreadClient) { lines.push("• You have " + p.unreadClient + " unread update" + (p.unreadClient > 1 ? "s" : "") + " from the team."); actions.push({ type: "updates", label: "Read updates" }); }
      lines.push("Ask me anything about your project, or tell me if something's wrong and I'll send it to the team.");
      if (actions.length < 3) actions.push({ type: "messages", label: "Message the team" });
      return { html: lines.join("<br>"), actions: actions.slice(0, 3), alert: !!(x.fresh.length || x.due || p.unreadClient) };
    }
    function quick(p) {
      var x = ctx(p), qs = ["What happens next?", "Show my payments", "Where are my files?", "I have a problem", "How can I get more leads?"];
      if (x.due) qs.splice(1, 1, "When is my next payment?");
      box.querySelector(".as-quick").innerHTML = qs.map(function (q) { return '<button type="button" data-q="' + esc(q) + '">' + esc(q) + "</button>"; }).join("");
    }
    /* backup answers when the AI is off or busy */
    function local(q, p) {
      var t = q.toLowerCase(), x = ctx(p);
      if (/pay|invoice|balance|owe|due|price paid|money/.test(t)) return { reply: x.bl ? "You've paid " + VX.money(x.bl.paid, x.bl.currency) + " of " + VX.money(x.bl.total, x.bl.currency) + "." + (x.bl.next ? " Next payment: " + VX.money(x.bl.next.amount, x.bl.currency) + (x.bl.next.due === "delivery" ? " on delivery." : x.bl.next.due === "now" ? ", due now." : ", due " + VX.date(x.bl.next.due) + ".") : " You're fully paid. Thank you!") : "Your payment details will show under Your payments.", actions: x.due ? [{ type: "pay_now", label: "Pay now" }, { type: "payments", label: "Go to payments" }] : [{ type: "payments", label: "Go to payments" }] };
      if (/file|deliver|download|link|website ready|live/.test(t)) return { reply: (p.deliverables || []).length ? "Your files and links are under Your deliveries." + ((p.deliverables || []).some(function (d) { return d.locked; }) ? " Finished work unlocks once you've paid in full." : "") : "Nothing has been delivered yet. Your files will appear under Your deliveries as soon as they're ready.", actions: [{ type: "deliveries", label: "See deliveries" }] };
      if (/next|status|progress|stage|when|update|eta/.test(t)) return { reply: "Your project is at the " + x.stage + " stage, " + p.progress + "% complete" + (p.eta ? ", expected " + VX.date(p.eta) : "") + "." + (x.last ? " Latest update: " + x.last.text : ""), actions: [{ type: "progress", label: "See progress" }, { type: "updates", label: "All updates" }] };
      if (/problem|issue|wrong|bug|broken|error|not working|change|complain|refund|help/.test(t)) return { reply: "Sorry about that. Please tell the team in Messages exactly what's happening and a real person will reply, usually within one business day. For anything urgent, use WhatsApp.", actions: [{ type: "messages", label: "Message the team" }, { type: "whatsapp", label: "WhatsApp us" }] };
      if (/lead|grow|more|upgrade|plan|follow|crm|system|automation/.test(t)) return { reply: "Our monthly plans keep your system improving: Front Desk ($300/month) answers every message in seconds, Customer Bridge ($500/month) adds nurture, win-backs, reviews and referrals, and Company-wide ($670/month) covers several teams, branches or locations. Book a free call and we'll recommend the right fit.", actions: [{ type: "book_call", label: "Book a free call" }, { type: "pricing", label: "See plans" }] };
      if (/review|rate|feedback/.test(t)) return { reply: "Thank you! You can review the project or rate our website here.", actions: [{ type: "review_project", label: "Review this project" }, { type: "rate_website", label: "Rate our website" }] };
      return { reply: "I can help with your progress, deliveries, payments and messages. For anything else, the team will answer you in Messages.", actions: [{ type: "messages", label: "Message the team" }] };
    }
    function ask(q) {
      var p = cur(); if (!p || busy) return;
      add("me", esc(q)); history.push({ role: "user", content: q });
      var typing = add("bot", '<span class="as-typing"><i></i><i></i><i></i></span>');
      var done = function (r) {
        typing.remove(); busy = false; form.querySelector("button").disabled = false;
        var extra = r.escalated ? '<div class="as-note"><i class="ph-fill ph-paper-plane-tilt" aria-hidden="true"></i> Sent to the Vix Assist team. Their reply will appear in Messages.</div>' : "";
        add("bot", fmt(r.reply) + extra, r.actions); history.push({ role: "assistant", content: r.reply });
        history = history.slice(-12);
        if (r.escalated) load();
      };
      busy = true; form.querySelector("button").disabled = true;
      if (aiOff) return setTimeout(function () { done(local(q, p)); }, 350);
      api("assistant", { projectId: p.id, messages: history }).then(done).catch(function (e) {
        if (e.status === 503) aiOff = true;
        if (e.status === 401) { showLogin(); return; }
        done(local(q, p));
      });
    }
    return {
      refresh: function (p) {
        build(); quick(p);
        if (greetedFor === p.id) return; greetedFor = p.id; history = [];
        var g = greet(p); log.innerHTML = ""; add("bot", g.html, g.actions);
        var b = document.getElementById("as-btn"); if (g.alert && box.hidden) b.querySelector(".as-dot").hidden = false;
      },
    };
  })();

  load();
})();
