# Security review — 12 December 2026

Promise, you asked four things: check for vulnerabilities, say how easy it
would be to hack the sites, raise the bar to 99.9% of customer information
secured, and get backup, backup monitoring and security testing working.

Three of those are done. The second one I want to answer honestly rather
than with a number.

## On "99.9% secured"

There is no way to measure that, and anybody who gives you a percentage for
it is selling you something. Security is not a dial. What can be done is:
find the holes, close them, and give you controls you can point at in
writing when a client asks — which is what a serious client is actually
testing for.

So that is what this is. Two real holes found and closed, a list of what was
checked and found sound, and the five things left that only you can do.

## Hole 1 — the sites had no security headers at all

**What was wrong.** The publish allowlist named a file called `_headers`.
That file did not exist. It never had. So the entry looked like protection
and was nothing: every page on vixassist.com shipped with no Content
Security Policy, no clickjacking protection, no MIME-sniffing protection and
no HSTS. This is the dangerous kind of gap, because the repository looked as
though it was handled.

**What it meant in practice.** If anyone ever got one line of script onto a
page — through a comment field, a review, a third-party script, a bad
dependency — the browser would have run it with full access to the page,
including anything a logged-in client was looking at. There was nothing
telling the browser what it was and was not allowed to load.

**What it does now.** `tools/publish.mjs` writes `dist/_headers` on every
publish, and the policy is generated from what actually ships rather than
typed by hand. Scripts may only come from our own domain. Styles and fonts
only from our domain plus the two font hosts we use. The site may only talk
to our own API and one exchange-rate endpoint. The page may not be put in a
frame by anyone. The browser is told never to guess a file's type, and told
to use HTTPS for a year. The client portal, the payment pages and the API
additionally say "never cache this" and "never index this".

The reason the policy is generated and not written down is that it lists a
hash of every inline script on the site. Hand-maintained, it would be wrong
within a week — and a wrong policy breaks the page, so the pressure would be
to loosen it until it stopped complaining, which is how these end up
meaningless.

**Proof.** `tools/test/security.cjs`, 50 checks. It loads seven real pages in
a real browser with the real headers applied and asserts nothing is blocked —
because a policy that breaks the site is a policy you will switch off. It
also proves the policy does block a cross-origin request, so it is not just
decoration. Deleting the headers file fails 21 of those checks. Loosening the
API rule to "anywhere" fails 2.

It found one genuine break while being written: the pricing page fetches live
exchange rates from `open.er-api.com`. That one host is now named in the
policy. Worth knowing it falls back to a built-in rate table, so if it had
been blocked, prices would have quietly gone stale rather than erroring.

## Hole 2 — there was no backup of anything

**What was wrong.** Every client, project, invoice, message, booking and
review lives in one Cloudflare KV namespace. There was no copy of it
anywhere. One wrong key, one unbound namespace, one account problem and the
customer list is gone with no way back.

This is a bigger risk to the business than any attacker, and nobody has to
attack you for it to happen.

**What it does now.** Three separate pieces:

- a snapshot that gathers the durable data from the index keys the app keeps
- a backup that puts a copy somewhere that is **not** that KV namespace
- a status that says when that last happened

The third is the one everybody skips, and it is why "we have backups" is so
often untrue. The record is written even when the backup **failed**, because
the record is not the backup — it is the evidence that one happened. Without
it, a silent stop looks exactly like success. A failure also pushes to your
phone, and the control room shows it in red.

**Where it goes.** An R2 bucket if one is bound (the right answer: keeps every
day, costs almost nothing), otherwise emailed to you through Resend as a JSON
attachment. A copy written back into the same KV would be no use at all, so
it is not offered. Over 24MB it refuses to email and tells you to bind R2,
rather than sending a truncated file that looks like a backup and is not.

**What is deliberately left out.** The Google calendar credential and the
push keys. This file travels by email, and a working credential sitting in an
old inbox is a way in. Losing them costs one calendar reconnect and one phone
re-subscribe; neither is client data. Sessions, rate limits and caches are
left out too — they regenerate, and restoring a session token would restore
somebody's logged-in browser from last week. What was excluded is listed
inside the file itself.

**Restore.** A backup you cannot restore is a file. So restore exists, and it
is the most dangerous endpoint here, so: admin only; does nothing without
typing RESTORE; and it is a **dry run** unless you explicitly apply it,
reporting what it would add and overwrite first. The answer to "is this the
right file" has to come before anything is touched. It never deletes — removing
whatever is missing from a backup would turn a partial backup into data loss,
which is the exact situation you would be restoring from. A client who signed
up after the backup survives it.

**How it runs.** Off ordinary traffic, like the invite sweep, so there is no
external scheduler that can quietly stop — throttled by the same record that
proves it ran, so the throttle and the evidence cannot disagree.

**Proof.** `tools/test/backup.cjs`, 47 checks, including the full round trip:
populate, snapshot, wipe, restore, compare field for field. Plus that
credentials are absent, that a failure is recorded and alerted rather than
silent, that an 80-hour-old backup reads stale and a 2-hour-old one does not,
and that a restore never deletes newer data.

That test earned its place on its first run. An earlier draft of mine read a
settings key that does not exist. The bank accounts and the booking setup
would have been **missing from every backup, and every backup would have
reported success.**

## What was checked and found sound

Not changed, because it was already right:

- **One admin gate.** Every admin route goes through a single check, and the
  check runs before the route is read. There is no second door.
- **Password storage.** PBKDF2, 100,000 rounds, and the comparison is
  constant-time, so an attacker cannot learn the password one character at a
  time from how long the answer takes.
- **Cookies.** HttpOnly, Secure, SameSite — a script cannot read the session,
  and another site cannot use it.
- **Reviews arrive unpublished.** Nothing a stranger types appears on the site
  until you approve it.
- **The public chatbot is rate limited**, 40 questions an hour per address, so
  nobody can run up your AI bill.
- **The portal assistant requires a logged-in session** — it is not reachable
  from outside.
- **Output escaping** is used consistently in the control room, so a client's
  own name or message cannot become code on your screen.

## How easy would it be

Honest answer, after all of this: not easy, and the remaining realistic ways
in are not technical.

The site is static pages plus one API. There is no database to inject into,
no file uploads, no WordPress, no plugins — which removes most of what is
actually used against small business sites. The API has one admin door with a
slow hash behind it.

What is left is you: your password, your email, and your Cloudflare login.
Those are now the whole attack surface worth anyone's time. If you want one
more thing done this month, it is two-factor on the Cloudflare account and on
the support mailbox. That is worth more than anything else on this list.

The one thing I cannot test is a third party. The payment processor and the
AI provider both hold data about your clients. Nothing I write here changes
their security; the sub-processor lists in `privacy.html` and `security.html`
name them, which is what the law requires and what a careful client checks.

## Left for you — five things

1. **`BACHS_API_KEY`** in Cloudflare. Start with the sandbox key
   (`sk_sandbox_...`). Don't send me the key.
2. **`BACHS_WEBHOOK_SECRET`** in Cloudflare. This is the per-endpoint signing
   secret from the webhook page, **not** the API key — Bachs is different from
   Paystack here, and using the API key would mean every payment
   confirmation silently failed its signature check. Don't send me the key.
3. **Create the webhook endpoint** in Bachs at
   `https://vixassist.com/api/bachs/webhook`, subscribed to
   `checkout.completed` and `collection.succeeded`.
4. **Optionally bind an R2 bucket as `BACKUPS`.** Until you do, backups come
   to you by email, which works but keeps a copy in your inbox. R2 is pennies
   and better.
5. **design.vixassist.com is still publishing its own source.** Set the
   Cloudflare Pages build command to `node tools/publish.mjs` and the output
   directory to `dist`. Until that is done, `CLAUDE.md` (which names the
   supplier twice), `SECURITY-POLICY.md` and 91KB of builder Python are
   public at guessable addresses on that domain.

Number 5 is the one I would do first. It is a two-field change in Cloudflare
and it is the only live leak on this list.

## Running the tests

    node tools/test/security.cjs    50 checks — headers, policy, escaping, real pages
    node tools/test/backup.cjs      47 checks — snapshot, restore round trip, monitoring
    node tools/test/bachs.cjs       37 checks — payment signatures, money conversion
    node tools/test/admin.cjs       13 views  — every control-room screen, measured
    node tools/test/whatsapp.cjs    14 checks — phone numbers in four markets

All passing as of this review. Every guard above was also tested the other
way round: I broke it on purpose and confirmed the test caught it. A guard
that has never failed has never been proven.
