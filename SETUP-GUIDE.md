# Setup guide — what to do, in order

Promise, this is the whole list, in the order that makes each step testable by
the one before it. Tick them off as you go.

**The rule throughout: don't send me any key.** You paste them into Cloudflare
and Flutterwave yourself. If I ever need one, I'll say "don't send me the key"
and tell you where it goes.

Two words you'll see in Cloudflare that mean different things:
- **Variable** — visible to you afterwards. Fine for an email address.
- **Secret** — hidden after you save it. Use this for every key below.

---

## PART 1 — Today. 30 minutes. Nothing here depends on me.

### Step 1 — Stop design.vixassist.com publishing its own source

> **Still not done, measured 18 December 2026.** `design.vixassist.com/CLAUDE.md`
> answers 200 with the real file, which names the supplier twice, and so do
> `/SECURITY-POLICY.md` and `/README.md`. A path that does not exist correctly
> 404s, so those are genuine. No commit can fix it; it is the build setting below.

This is the only thing currently, actively wrong. Right now that site serves
`CLAUDE.md`, `SECURITY-POLICY.md` and 91KB of builder Python at guessable
addresses. `CLAUDE.md` names your supplier twice.

1. Cloudflare dashboard → **Workers & Pages**
2. Open the **privix** project
3. **Settings** → **Build** (older accounts: "Builds & deployments")
4. Set **Build command** to: `node tools/publish.mjs`
5. Set **Build output directory** to: `dist`
6. Save, then **Deployments** → **Retry deployment** on the latest one

**Done when:** `https://design.vixassist.com/CLAUDE.md` returns a 404 page
instead of the file. Check it in your browser.

A rule in `_redirects` already tried to block these and never worked, because
Cloudflare Pages matches a real file before it reads `_redirects`. A file is
hidden by not being published, never by a rule.

### Step 2 — Two-factor on two accounts

After everything closed this month, your password is now a bigger hole than
your code. The remaining realistic way into this business is you, not the site.

1. **Cloudflare** → My Profile → Authentication → Two-Factor Authentication
2. **The support mailbox** → whatever its provider calls 2-step verification

**Done when:** both ask you for a code at next login.

Five minutes, and worth more than anything else on this page.

---

## PART 2 — The keys. In this order, because each makes the next testable.

All of these go in **one** place:

> Cloudflare → Workers & Pages → the **vix** project → **Settings** →
> **Variables and secrets** → **Add**

Add them to **Production**. After adding them all, **Deployments → Retry
deployment**, or they won't be live.

### Step 3 — Email first, or you're flying blind

Do this before payments. Without `RESEND_API_KEY` the code doesn't error — it
just silently doesn't send. A client signs up and nobody is told. You'd only
notice if your phone push happens to be registered.

| Name | Type | Value |
|---|---|---|
| `RESEND_API_KEY` | Secret | from resend.com → API Keys |
| `EMAIL_FROM` | Variable | `Vix Assist <hello@vixassist.com>` |
| `NOTIFY_EMAIL` | Variable | where your alerts should land |

`EMAIL_FROM` has to be a domain you verified in Resend, or they reject the
send. If you skip it, mail goes out from a Resend test address, which lands in
spam.

**Done when:** control room → **Test email** sends and it arrives.

### Step 4 — Flutterwave, in TEST mode

> **Out of date since 16 December 2026 — read this before doing Step 4 or 9.**
> On 14 December Flutterwave told you in writing that cards from outside
> Nigeria would keep failing until the business is registered. On 16 December
> **Bachs approved international card payments** for the VixAssist account
> (`acct_h3JOSy9HM2ogYe1l`). The worker already supports Bachs — but
> `payProvider()` checks `FLW_SECRET_KEY` **first**, so while that key is in
> Cloudflare every foreign customer still goes to Flutterwave and still fails.
>
> **Switching to Bachs is removing `FLW_SECRET_KEY`, not adding anything.**
> `BACHS_API_KEY` is the only key Bachs needs. Everything downstream — the
> fulfilment path, the receipts, the control room — works the same either way,
> and the pay page now asks the API which processor is live rather than naming
> one, so no page has to change.
>
> The Flutterwave steps below still work if you choose to stay on it. They are
> left as they are rather than rewritten, because which processor you want is
> your decision, not a documentation change.


Before this: decide whether Vix Assist is the **same business** as your other
site or a **separate** one.

- **Separate business** → Flutterwave dashboard → business menu → *Your
  businesses* → *See all businesses* → create one for Vix Assist. It needs its
  own KYC before it can take live money, so start that now because it takes
  days. Use its own keys below.
- **Same business** → reuse the keys you already have. This is safe: I've
  built it so any event that isn't ours is ignored, so your other site's
  payments pass straight through untouched.

Then:

1. Flutterwave dashboard → **Settings** → **API Keys** → copy the **test**
   secret key. It starts `FLWSECK_TEST-`.
2. Cloudflare: add `FLW_SECRET_KEY` as a **Secret** with that value.
3. Flutterwave → **Settings** → **Webhooks**
4. URL: `https://vixassist.com/api/flw/webhook`
5. **Secret hash**: make up a long random string. Paste the same string into
   Cloudflare as `FLW_WEBHOOK_HASH` (Secret).
6. Turn **retries** on.

| Name | Type | Value |
|---|---|---|
| `FLW_SECRET_KEY` | Secret | the `FLWSECK_TEST-...` key |
| `FLW_WEBHOOK_HASH` | Secret | the random string you set on the webhook page |

**Two things worth knowing.**

The secret hash is **not a signature**. It's a static password, identical on
every request, and it does not cover the message body. Anyone who learns it
can send you "this invoice is paid" for any invoice at any amount. I've built
the code to never believe a webhook — it always re-checks with Flutterwave
using your key — so this is close to harmless. But treat that hash like a
password: long, random, and not reused anywhere.

If you use **one business for both sites**, both sites share that one hash and
that one webhook URL. If the other site is ever compromised, whoever did it
can forge paid-invoice webhooks at this one. That's the real argument for a
separate business, not the plumbing.

**Done when:** nothing visible yet. Step 8 tests it.

### Step 5 — Social posting

1. In the platform you already pay for: create a **Private Integration Token**
   with the **`socialplanner/post.write`** scope.
2. Cloudflare: add `SOCIAL_TOKEN` as a **Secret**.

| Name | Type | Value |
|---|---|---|
| `SOCIAL_TOKEN` | Secret | the private integration token |

**Done when:** nothing visible yet — a client also needs their workspace
linked, which is step 7.

**Be straight with yourself about this one:** that module has never spoken to
the live API. I wrote it from their published reference, and their accounts
page wouldn't even load, so one response shape is a best guess. It fails
loudly rather than silently, but expect to adjust it on the first real call.

### Step 6 — Confirm what should already be set

Check these exist on the vix project. If any is missing, that feature is
quietly dead:

- [ ] `ADMIN_PASSWORD` — without it you cannot log into the control room
- [ ] `ANTHROPIC_API_KEY` — without it the chatbot and the client assistant
      stop answering
- [ ] **KV binding** named `PORTAL` — without it *nothing* works; this holds
      every client, project, invoice and message
- [ ] Optional: an **R2 bucket** bound as `BACKUPS`. Without it your backups
      come to you by email, which works but leaves a copy of your whole
      customer list sitting in your inbox. R2 costs pennies and is better.

---

## PART 3 — Me, then you, then live.

### Step 7 — I build the portal pages — DONE (13 December)

All four pieces are built, measured and pushed:

* **`/portal/signup/`** — a client starts their own 3-day trial. The WhatsApp
  field asks for a country code, because a field with no example invites the
  local format and your clients are in Boston and Perth.
* **The plan panel** on their dashboard — what they are on, what runs out
  when, and the Starter/Pro picker with 1, 3 and 12 month terms. The feature
  ticks are painted from what the server actually granted, never from the
  page's own idea of a plan, so a tick can never be something the server then
  refuses. A client you built a website for is not shown it at all.
* **The post composer** — pick the accounts, write it once, send now,
  schedule, or save as a draft. The caption counter takes the strictest limit
  among the accounts actually ticked, and those limits come down from the
  server so the page keeps no copy of them to drift.
* **The control room field** — open a client and there is now a *Software
  plan* panel: their plan, months to add, extra trial days, and the social
  workspace id. Paste the id, check it against the business name, Save.

Three things worth knowing about that panel, because they are the ones that
could have cost you:

* The workspace id decides **whose social accounts a client's posts land in**.
  If you paste one that already belongs to another client, it is refused and
  names who has it. If you paste something too long, it is refused outright
  rather than quietly cut to the first 40 characters — which would turn a
  wrong id into a different, perfectly valid-looking one.
* **Months default to 0.** The plan dropdown opens on whatever the client is
  already on, so if Save had sent it every time, opening the panel to paste a
  workspace id would have added a free month to a paying client's plan — silent
  until the renewal date. It now only touches the plan when you change it.
* Months are **added** to whatever is left, and extra trial days only ever
  extend a trial, never shorten one.

Nothing for you to do here. Step 8 is where you try it.

### Step 8 — You test the whole thing as if you were a client

**This is the step that matters most.** It's the first time the whole chain
runs for real.

1. Sign up at `vixassist.com` with a personal email, not your work one
2. Check the trial says **3 days left**
3. Check the "free trial started" email reaches you
4. Pick a plan and pay with a Flutterwave **test card**
5. Check your plan activates and the receipt arrives
6. Link your own social workspace in the control room and post something to a
   test account

**Done when:** all six work. Tell me what broke and I'll fix it.

Expect something to break here. That's what this step is for — better it
breaks for you than for a paying client.

### Step 9 — Switch to live

Only after step 8 passes end to end. **Read the note at Step 4 first** — if you
are going live on Bachs rather than Flutterwave, the key to set is
`BACHS_API_KEY` and the one to REMOVE is `FLW_SECRET_KEY`.

1. Flutterwave → **API Keys** → copy the **live** secret key (`FLWSECK-`)
2. Cloudflare: replace `FLW_SECRET_KEY` with it
3. Flutterwave → **Settings** → **Webhooks** → set the **live** webhook to the
   same URL and the same hash (test and live are configured separately)
4. Retry the deployment
5. Make one real payment to yourself for a small amount, and refund it

**Done when:** that real payment appears in your control room and your bank.

### Step 10 — Then the rest of the features

Booking, reviews and the CRM are still **single-tenant** — they're yours, not
your clients'. `booking:index` is one global list. Making them per-client is
the real engineering and it's what stands between this and the four features
you picked. That's the next build after step 8.

---

## Hold back on one thing

**Don't announce or sell this until step 8 passes.**

A trial that breaks on signup costs you the lead twice over: once for the
broken signup, once for the message where you ask them to try again.

And if a trial user spams through your app before you've watched it work, it's
**your** app that gets banned by the platforms, which takes down every client
you have — not just the one who abused it. A 3-day trial with no card is
farmable, and no amount of code changes that.

---

## Your current numbers

- Starter **$49/mo**, Pro **$99/mo**. Social posting is Pro only.
- Flutterwave's fees are not the same as the old processor's — check your
  actual rate in their dashboard before you treat $49 as $49.
- The 12-month option is the one that helps: one charge instead of twelve, and
  a fixed fee is charged once rather than a dozen times.

## If something goes wrong

- **Payments:** control room shows every payment request and its state
- **Backups:** control room → Backup card shows when the last one ran, in red
  if it's stale
- **Social:** a failure emails you with the real detail; the client only sees
  a plain "nothing was posted"
- **Everything:** `node tools/test/<name>.cjs` — flutterwave, plan, social,
  security, backup, admin, supplier
