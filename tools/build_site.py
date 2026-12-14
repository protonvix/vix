#!/usr/bin/env python3
"""Builds every inner page of the Vix Assist site from one shared shell,
so all pages share the same header, footer, fonts, colours and motion.

Run from the repo root:  python3 tools/build_site.py
Policy text is read from tools/content/*.html (the body of each policy).
Edit page content below, then re-run.
"""
import os, re, html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONTENT = os.path.join(ROOT, "tools", "content")
SITE = "https://vixassist.com"
V = "55"  # bump to bust caches for assist.css / site.js
LINKEDIN = "https://www.linkedin.com/in/promise-felix-a491a7233/"
DESIGN = "https://design.vixassist.com"  # websites studio
WA = "447723149573"

# Old pages kept online for existing links, but kept out of Google so the site reads as a
# real estate growth service for clients worldwide rather than a local design studio.
NOINDEX = {"tiktok.html", "free-design.html", "va-services.html", "web-design.html"}
ORG_LD = """<script type="application/ld+json">{"@context":"https://schema.org","@type":"ProfessionalService","name":"Vix Assist","url":"https://vixassist.com/","logo":"https://vixassist.com/brand/vix-icon-1024.png","image":"https://vixassist.com/brand/og-image.jpg","description":"Customer support and management systems: every call and message answered in seconds, online booking with reminders, customer accounts with loyalty points, newsletters and win-back campaigns.","email":"support@vixassist.com","priceRange":"$$","currenciesAccepted":"USD, GBP, EUR, CAD, AUD","areaServed":{"@type":"Place","name":"Worldwide"},"availableLanguage":"English","knowsAbout":["Customer support systems","Customer management","Appointment booking and reminders","Customer loyalty and retention","Email marketing","Website design"],"sameAs":["https://www.linkedin.com/in/promise-felix-a491a7233/"]}</script>"""

EXTRA_LD = {}

def head(title, desc, path, extra_css=""):
    robots = '\n<meta name="robots" content="noindex, follow">' if path in NOINDEX else ""
    # Translation happens in the page, not at another URL, so every language
    # shares this one canonical. x-default says so explicitly rather than
    # leaving a crawler to guess which of several URLs is the real one -
    # there is only ever one.
    alts = f'\n<link rel="alternate" hreflang="x-default" href="{SITE}/{"" if path == "index.html" else (path[:-5] if path.endswith(".html") else path)}">' 
    ld = ("\n" + ORG_LD if path == "index.html" else "") + EXTRA_LD.get(path, "")
    return f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)}</title>
<meta name="description" content="{html.escape(desc)}">{robots}
<meta name="theme-color" content="#F6F5F1">
<meta name="color-scheme" content="light">
<link rel="canonical" href="{SITE}/{'' if path == 'index.html' else (path[:-5] if path.endswith('.html') else path)}">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_US">
<meta property="og:site_name" content="Vix Assist">
<meta property="og:title" content="{html.escape(title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:image" content="{SITE}/brand/og-image.jpg">
<meta name="twitter:card" content="summary_large_image">{ld}{alts}
<link rel="icon" href="brand/favicon.svg" type="image/svg+xml">
<link rel="icon" href="brand/favicon-32.png" sizes="32x32">
<link rel="apple-touch-icon" href="brand/apple-touch-icon.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/regular/style.css">
<link rel="stylesheet" href="https://unpkg.com/@phosphor-icons/web@2.1.1/src/fill/style.css">
<link rel="stylesheet" href="assist.css?v={V}">
<link rel="stylesheet" href="chat.css?v={V}">
<link rel="stylesheet" href="apple.css?v={V}">{extra_css}
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
'''

# The menu carries the links that belong to the page you are ON, and nothing
# else. Real estate is a side door, not a main service, so it is not in either
# menu at all - it lives in the footer, where somebody looking for it will
# look. And ON the real estate page the reverse applies: a broker reading
# about showings and portal leads does not want "Getting found" and "Your
# website" in the menu above it. Those drop to the footer, which every page
# already carries, so nothing becomes unreachable - it just stops competing
# for attention with the thing the page is actually about.
RE_LINKS = [("#lost", "Where deals are lost"), ("#journey", "A lead's journey"),
            ("#build", "What we build"), ("#re-pricing", "Pricing")]
MAIN_LINKS = [("/#marketing", "Getting found"), ("/#websites", "Your website"),
              ("/#system", "Keeping customers"), ("/#work", "See the work")]

def nav(cur=""):
    def c(name): return ' aria-current="page"' if cur == name else ""
    re_page = cur == "re"
    links = RE_LINKS if re_page else MAIN_LINKS
    desk = "".join(f'    <a href="{h}">{t}</a>\n' for h, t in links)
    if not re_page:
        desk += f'    <a href="pricing.html"{c("pricing")}>Pricing</a>\n'
    panel = "".join(f'  <a href="{h}">{t}</a>\n' for h, t in links)
    if re_page:
        panel += '  <a href="#enquire">Free account audit</a>\n  <a class="sub" href="/">Everything else we do</a>\n'
    else:
        panel += '  <a href="/#leak">What it is costing you</a>\n  <a href="pricing.html">Pricing</a>\n'
    return f'''<header class="nav" id="nav">
  <a class="logo" href="/" aria-label="Vix Assist home"><img id="logo-anim" src="brand/vix-icon-animated.svg" alt="" width="30" height="30"><span>Vix <b>Assist</b></span></a>
  <nav class="nav-links" aria-label="Main">
{desk}  </nav>
  <a class="nav-acct" href="portal/"><i class="ph ph-sign-in" aria-hidden="true"></i>Log in</a>
  <a class="btn btn-g btn-sm nav-talk" href="book.html">Book a call</a>
  <a class="btn btn-p btn-sm nav-cta" href="{TRY_HREF}">{TRY_LABEL}</a>
  <button class="menu-btn" type="button" aria-label="Open menu" aria-expanded="false" aria-controls="mpanel"><span></span><span></span><span></span></button>
</header>
<div class="mpanel" id="mpanel" aria-hidden="true">
  <a href="/">Home</a>
{panel}  <a href="about.html">About</a>
  <a href="reviews.html">Reviews</a>
  <a class="sub" href="reviews.html?experience=site#write">Rate this website</a>
  <a class="sub" href="{DESIGN}/" target="_blank" rel="noopener">Websites</a>
  <a class="sub" href="portal/">Log in to your account</a>
  <a class="btn btn-p" href="{TRY_HREF}">{TRY_LABEL}</a>
  <a class="btn btn-g" href="book.html">Book my free 15 minutes</a>
</div>
'''

# ---------------------------------------------------------------- the two CTAs
#
# One direct call to action, worded the SAME WAY everywhere, plus one
# transitional one for the person who will not get on a call with a stranger
# yet. Repetition is what makes a call to action register; variety is what
# makes a visitor assume each button goes somewhere different and read none
# of them.
#
# Measured before this existed: 16 main-path pages carried 30 different
# primary button labels pointing at 19 destinations. The worst of it was on
# every single page at once - the nav said "Find my lost sales" and the
# footer said "Book my free 15 minutes", both pointing at book.html. Same
# destination, two promises, and a visitor with no way to know they were the
# same thing. Five more labels ("Show me where it's leaking", "Show me which
# one is costing me", "Show me where I am losing customers", "Show me where I
# am losing money", "Find my lost sales first") all pointed at the free audit.
#
# The two offers were also colliding on the words "15 minutes": the written
# audit was headed "Free 15 minute look" while the call button said "Book my
# free 15 minutes". Those are two different things and now they read as two
# different things.
#
# Both stay in the VISITOR's voice - "my", not "your". See CLAUDE.md: the
# supplier speaks as "we" and the customer speaks as "I", and rewriting the
# buttons into brand voice produces nonsense.
#
# GO   the direct one: the call. Named in minutes, because "book a call" is
#      an open-ended commitment and fifteen minutes is not.
# GO2  the transitional one: the free written audit. It gives before it asks.
ARROW = ' <i class="ph ph-arrow-right" aria-hidden="true"></i>'
GO_LABEL = "Book my free 15 minutes"
GO2_LABEL = "Get my free leak report"
GO = f'<a class="btn btn-p" href="book.html">{GO_LABEL}{ARROW}</a>'
GO2 = f'<a class="btn btn-g" href="/#audit">{GO2_LABEL}</a>'

# The trial length is the worker's TRIAL_DAYS and is promised in prose on the
# signup and portal pages; tools/test/plan.cjs makes the three agree. Nothing
# here states a number, so nothing here can drift away from it.
TRY_HREF = "portal/signup/"
TRY_LABEL = "Start my free trial"
TRY = f'<a class="btn btn-p" href="{TRY_HREF}">{TRY_LABEL}{ARROW}</a>'
# The call, as the SECOND button on a software page. Same destination and the
# same words as the primary on the pages that sell done-for-you work.
TALK = f'<a class="btn btn-g" href="book.html">{GO_LABEL}</a>'

def footer(cta_h="Stop losing customers <em>you already have.</em>", cta2=(GO2_LABEL, "/#audit")):
    return f'''<footer>
  <div class="wrap">
    <div class="fcta"><h2>{cta_h}</h2><div class="talk-row">{TRY}<a class="btn btn-g" href="{cta2[1]}">{cta2[0]}</a></div></div>
    <div class="fgrid">
      <div><a class="logo" href="/"><img src="brand/vix-icon.svg" alt="" width="30" height="30"><span>Vix <b>Assist</b></span></a><p style="margin-top:14px;max-width:320px">We help businesses stop losing the customers they have already paid for: found online, answered in seconds, chased until they book, and remembered long after. Led by Promise Felix Onome, inside your own account.</p></div>
      <div><h4>What we do</h4><a href="/#marketing">Getting found</a><a href="/#websites">Your website</a><a href="/#system">Keeping customers</a><a href="/#ecosystem">Everything included</a><a href="/#leak">What it is costing you</a><a href="/#work">See the work</a><a href="real-estate.html">Real estate</a><a href="tiktok.html">TikTok marketing</a><a href="va-services.html">Virtual assistants</a><a href="pricing.html">Pricing</a><a href="about.html">About</a><a href="reviews.html">Client reviews</a></div>
      <div><h4>Websites</h4><a href="{DESIGN}/real-estate/" target="_blank" rel="noopener">Real estate websites</a><a href="{DESIGN}/ecommerce/" target="_blank" rel="noopener">E-commerce websites</a><a href="{DESIGN}/home-services/" target="_blank" rel="noopener">Home service websites</a></div>
      <div><h4>Support</h4><a href="portal/signup/"><b class="f-strong">Start free</b></a><a href="portal/">Log in</a><a href="contact.html">Contact us</a><a href="mailto:support@vixassist.com">Contact support</a><a href="reviews.html?experience=site#write">Rate this website</a><a href="book.html">Book a call</a><a href="{LINKEDIN}" target="_blank" rel="noopener">LinkedIn</a><a href="https://wa.me/{WA}" target="_blank" rel="noopener">WhatsApp +44 7723 149573</a></div>
    </div>
    <div class="fbot" data-lang-switch><span>© 2026 Vix Assist. Customer support and management systems, led by Promise Felix Onome.</span><span><a href="about.html">About</a> · <a href="reviews.html">Reviews</a> · <a href="contact.html">Contact</a> · <a href="terms.html">Terms</a> · <a href="security.html">Security</a> · <a href="privacy.html">Privacy</a> · <a href="payment.html">Payments</a> · <a href="delivery.html">Delivery</a> · <a href="refund.html">Refunds</a></span></div>
  </div>
</footer>
'''

def scripts(extra=""):
    return f'''<script src="site.js?v={V}"></script>\n<script src="i18n.js?v={V}" defer></script>{extra}
<script src="chatbot.js?v=17" defer></script>
<script src="/picker.js?v=5" defer></script>
<script src="/book-widget.js?v=4" defer></script>
</body>
</html>
'''

def page(path, title, desc, cur, main, extra_css="", extra_js="", foot=None):
    out = head(title, desc, path, extra_css) + nav(cur) + '\n<main id="main">\n' + main.strip() + "\n</main>\n\n" + (foot or footer()) + "\n" + scripts(extra_js)
    with open(os.path.join(ROOT, path), "w", encoding="utf-8") as f:
        f.write(out)
    print("built", path)

def hero(eyebrow, h1, lead, ctas="", meta=""):
    return f'''<section class="page-hero">
  <div class="wrap">
    <span class="eyebrow">{eyebrow}</span>
    <h1 class="page-h1">{h1}</h1>
    <p class="lead">{lead}</p>
    {f'<div class="cta">{ctas}</div>' if ctas else ""}
    {f'<p class="meta">{meta}</p>' if meta else ""}
  </div>
</section>'''

def sec(inner, sid="", style=""):
    a = f' id="{sid}"' if sid else ""
    st = f' style="{style}"' if style else ""
    return f'<section{a}{st}>\n  <div class="wrap">\n{inner}\n  </div>\n</section>'

def head2(eyebrow, h2, lead="", center=False):
    return f'<div class="head{" c" if center else ""}"><span class="eyebrow">{eyebrow}</span><h2 class="h2">{h2}</h2>{f"<p class=lead>{lead}</p>" if lead else ""}</div>'

def boxes(items, cols=3):
    def cell(it):
        i, t, p = it[:3]; href = it[3] if len(it) > 3 else ""
        more = f'<a class="ec-more" href="{href}">Learn more <i class="ph ph-arrow-right" aria-hidden="true"></i></a>' if href else ""
        return f'<article class="ec rv"><span class="ic"><i class="ph {i}" aria-hidden="true"></i></span><h3>{t}</h3><p>{p}</p>{more}</article>'
    cells = "".join(cell(it) for it in items)
    return f'<div class="eco">{cells}</div>'

def steps(items):
    return '<div class="steps">' + "".join(f'<div class="st rv"><span class="n">{n:02d}</span><h3>{t}</h3><p>{p}</p></div>' for n, (t, p) in enumerate(items, 1)) + "</div>"

def faq(items):
    return '<div class="faq">' + "".join(f'<details class="rv"><summary>{q}<i class="ph ph-plus" aria-hidden="true"></i></summary><p>{a}</p></details>' for q, a in items) + "</div>"

def quote_plans(plans, link="#enquire"):
    cards = []
    for name, sub, items, hot in plans:
        lis = "".join(f'<li><i class="ph-fill ph-check-circle"></i>{x}</li>' for x in items)
        cards.append(f'<div class="plan{" hot" if hot else ""} rv"><span class="tg">{name}</span><h3>{sub}</h3><div class="price" style="font-size:40px;line-height:44px">Custom quote</div><ul>{lis}</ul><a class="btn {"btn-p" if hot else "btn-g"}" href="{link}" data-pick="{html.escape(name)}">Get my fixed price</a></div>')
    return '<div class="plans">' + "".join(cards) + "</div>"

def brief_form(source, subject, options, heading, sub):
    opts = "".join(f"<option>{o}</option>" for o in options)
    return f'''<div class="audit rv" id="enquire">
  <div>
    <span class="eyebrow">Get a quote</span>
    <h2 class="h2">{heading}</h2>
    <p class="lead" style="margin-top:16px">{sub}</p>
    <div class="talk"><p>Rather talk it through live?</p><div class="talk-row"><a class="btn btn-g btn-sm" href="book.html"><i class="ph ph-video-camera" aria-hidden="true"></i>Book my free 15 minutes</a><a class="btn btn-g btn-sm" href="https://wa.me/{WA}" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i>WhatsApp</a></div></div>
  </div>
  <div>
    <form class="f" data-brief="{html.escape(source)}" data-subject="{html.escape(subject)}" novalidate>
      <div class="two"><label>Your name<input name="name" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label></div>
      <div class="two"><label>Business name<input name="business" autocomplete="organization"></label><label>WhatsApp <span class="opt">optional, with country code</span><input name="whatsapp" type="tel" autocomplete="tel" placeholder="+1 415 555 0132" inputmode="tel"></label></div>
      <label>What do you need?<select name="service">{opts}</select></label>
      <label>Tell us a little about it<textarea name="message" rows="4" required></textarea></label>
      <input class="hp" name="vx_trap" tabindex="-1" autocomplete="off" data-lpignore="true" data-1p-ignore aria-hidden="true">
      <button class="btn btn-p" type="submit">Get my price <i class="ph ph-arrow-right" aria-hidden="true"></i></button>
      <p class="err" role="alert"></p>
      <p class="note">We reply within one working day with a fixed quote. Your details are only used to answer you.</p>
    </form>
    <div class="done" role="status"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><b>Request received.</b><p class="muted">We'll reply within one working day.</p></div>
  </div>
</div>'''

def cta_band(h, sub="", btns=None):
    btns = btns or GO
    return f'<div class="cta-band rv"><div><h2>{h}</h2>{f"<p style=margin-top:12px>{sub}</p>" if sub else ""}</div><div class="talk-row">{btns}</div></div>'

BOOK = GO

# ---------------------------------------------------------------- VA services
page("va-services.html", "Virtual Assistant Services · Vix Assist",
 "One assistant for your customer system and the work around it: inbox, calendar, support, data, research, admin, content and more, on the same monthly hours.",
 "va", "\n".join([
  hero("Virtual assistance", "One assistant for the system <em>and the work around it.</em>",
       "Your monthly hours are not limited to the system. Hand over the admin, support and marketing tasks that eat your week, and keep one person accountable for all of it.",
       BOOK + '<a class="btn btn-g" href="pricing.html">See monthly plans</a>'),
  sec(boxes([
    ("ph-envelope-open", "Inbox management", "Sorting, labelling, drafting replies and chasing follow ups so nothing important waits."),
    ("ph-calendar", "Calendar and scheduling", "Booking meetings across time zones, sending reminders and handling reschedules."),
    ("ph-headset", "Customer support", "Answering live chat, DMs and enquiries in your tone, with your answers."),
    ("ph-table", "Data entry and CRM updates", "Spreadsheets, contact records and order details, kept clean and consistent."),
    ("ph-magnifying-glass", "Research and lead lists", "Prospects, suppliers or competitors, turned into a tidy list you can act on."),
    ("ph-files", "Admin and documents", "Proposals, invoices, reports and templates, formatted and ready to send."),
    ("ph-receipt", "Invoice follow ups", "Polite payment reminders and a clear record of who has paid."),
    ("ph-film-strip", "Content and video editing", "Short videos, captions and carousels for your social channels."),
    ("ph-browser", "Website updates", "Page edits, new sections and fixes on your existing website."),
  ]), style="padding-top:0;border-top:0"),
  sec(head2("How it works", "Same plan, same assistant, <em>no extra contracts.</em>") + steps([
    ("Tell us the tasks", "Share what takes your time each week. We suggest what to hand over first."),
    ("Pick your hours", "Choose 10, 20 or 35 hours a month. System work and general tasks come from the same hours."),
    ("Track everything", "Every task and hour shows in your client dashboard, with a short report each Friday."),
  ])),
  sec(cta_band("Ready to hand something over?", "Book a free call and bring your task list.")),
 ]))

# ---------------------------------------------------------------- TikTok
page("tiktok.html", "TikTok Marketing · Vix Assist",
 "TikTok content, posting and account management that brings customers, not just views. Planned for your niche, with every lead sent into your customer system.",
 "tiktok", "\n".join([
  hero("TikTok marketing", "TikTok content that brings <em>customers, not just views.</em>",
       "Four planned videos a week, posted and managed for you, with every enquiry routed into your pipeline so views turn into bookings.",
       '<a class="btn btn-p" href="#enquire">Get videos that bring me customers <i class="ph ph-arrow-right" aria-hidden="true"></i></a><a class="btn btn-g" href="book.html">Book my free 15 minutes</a>'),
  sec(boxes([
    ("ph-lightbulb", "Niche and trend research", "What your buyers watch, which hooks work in your market, and a calendar built from it."),
    ("ph-video-camera", "Scripts and editing", "Hooks, captions, B roll and sounds. You film, or we plan the shoot for you."),
    ("ph-upload-simple", "Four uploads a week", "Posted at the right times, with covers and captions that fit your brand."),
    ("ph-chats-circle", "Comments and DMs", "Daily replies so interested viewers become conversations."),
    ("ph-funnel", "Leads into the system", "Enquiries land in your pipeline with an instant reply and a booking link."),
    ("ph-chart-line-up", "Monthly report", "Views, followers, enquiries and bookings, and what changes next month."),
  ]), style="padding-top:0;border-top:0"),
  sec(head2("Packages", "Pick the level of help <em>you need.</em>", "Every package is quoted to your niche and goals before anything starts.", True) + quote_plans([
    ("Editing only", "You film, we edit and polish", ["Up to 4 edited videos a week", "Captions, hooks and B roll", "Trending sounds and covers", "Fast turnaround"], False),
    ("Growth management", "Done for you TikTok growth", ["4 videos planned, edited and posted weekly", "Niche research and content calendar", "Daily comment and DM replies", "Profile and link in bio set up", "Monthly report"], True),
    ("Growth and ads", "Organic growth plus paid reach", ["Everything in Growth management", "Spark Ads campaigns", "Reels and Shorts repurposing", "Leads routed into your pipeline"], False),
  ]) + '<p class="guarantee rv"><i class="ph-fill ph-shield-check" aria-hidden="true"></i>No bots, no bought followers, no fake engagement. Real content for real buyers.</p>'),
  sec(head2("Questions", "Good to <em>know.</em>", center=True) + faq([
    ("Do I have to appear on camera?", "No. Many accounts grow with product shots, screen recordings or voiceovers. We plan the format around what you're comfortable with."),
    ("How soon will I see results?", "Most accounts need four to eight weeks of consistent posting before reach settles. The monthly report shows exactly what is working."),
    ("Can you post on Instagram and YouTube too?", "Yes. The same videos can be repurposed to Reels and Shorts on the Growth and ads package."),
    ("How do TikTok leads reach me?", "Enquiries go into your pipeline with an instant reply, so no message sits unanswered."),
  ])),
  sec(brief_form("TikTok page", "TikTok marketing enquiry", ["Growth management", "Editing only", "Growth and ads", "Not sure yet"], "Tell us about <em>your account.</em>", "Share your niche and goals. We'll come back with a plan and a fixed monthly quote.")),
 ]), foot=footer("Turn your views into <em>booked customers.</em>"))

# ---------------------------------------------------------------- Web design
page("web-design.html", "Website Design · Vix Assist",
 "Fast, modern websites that make your business look established and turn visitors into enquiries. New sites, redesigns, fixes and landing pages.",
 "web", "\n".join([
  hero("Website design", "Websites that make your business <em>look established.</em>",
       "New websites, redesigns and fixes, built fast and mobile first, and connected to your customer system so every enquiry gets an answer.",
       '<a class="btn btn-p" href="#enquire">Get a site that brings me customers <i class="ph ph-arrow-right" aria-hidden="true"></i></a><a class="btn btn-g" href="free-design.html">Free design offer</a>'),
  sec(boxes([
    ("ph-paint-brush", "New website or redesign", "A custom design around your brand, with copy written to turn visitors into enquiries."),
    ("ph-wrench", "Fixes and speed", "Broken pages, forms and layouts fixed on custom code, WordPress, Shopify, Wix or Webflow."),
    ("ph-lightning", "Landing pages and funnels", "Single-purpose pages built to capture one thing and wired straight into your pipeline."),
  ]), style="padding-top:0;border-top:0"),
  sec(head2("Concept work", "The standard every site <em>is built to.</em>", "Concept designs created to show the quality and approach. The businesses shown are fictional.") +
      '<div class="work-grid">' + "".join(f'<figure class="work rv" style="margin:0"><div class="shot"><img src="portfolio/{img}" alt="{alt}" loading="lazy"></div><small>Concept</small><h3>{t}</h3><p>{p}</p></figure>' for img, alt, t, p in [
        ("concept-car.jpg", "Car dealer website concept", "Kestrel Motors", "Showroom with live stock, finance calculator and test drive booking."),
        ("concept-restaurant.jpg", "Restaurant website concept", "Ember and Salt", "Menu, reservations and private dining enquiries in one flow."),
      ]) + "</div>"),
  sec(head2("Packages", "Three packages, <em>each quoted to you.</em>", "Fixed price agreed in writing before work starts.", True) + quote_plans([
    ("Starter website", "For new brands getting online", ["Up to 5 pages", "Mobile first custom design", "Contact form and WhatsApp button", "Google and basic SEO set up", "1 round of revisions"], False),
    ("Business growth", "For brands ready to convert", ["Up to 12 pages", "Conversion copywriting", "Online booking and chatbot", "Forms into your customer system", "Speed, SEO and analytics", "3 rounds of revisions"], True),
    ("Brand and ecommerce", "For established brands and stores", ["Unlimited pages", "Brand refresh and logo", "Online store and payments", "Multi currency and language", "Priority support after launch"], False),
  ])),
  sec(head2("Process", "From idea to live in <em>four steps.</em>") + '<div class="steps" style="grid-template-columns:repeat(4,1fr)">' + "".join(f'<div class="st rv"><span class="n">{n:02d}</span><h3>{t}</h3><p>{p}</p></div>' for n, (t, p) in enumerate([
    ("Discovery and quote", "A short call or form, then a fixed quote."), ("Design", "You review the homepage design before anything is built."),
    ("Build and test", "Built, tested on every screen size, and connected to your tools."), ("Launch and support", "Domain connected, live, and supported after launch.")], 1)) + "</div>"),
  sec(brief_form("Web design page", "Website enquiry", ["Starter website", "Business growth", "Brand and ecommerce", "Website redesign", "Website fix", "A landing page or funnel", "Not sure yet"], "Tell us about <em>your website.</em>", "Share what you need and a link to your current site if you have one. We'll reply with a fixed quote.")),
 ]), foot=footer("A website your brand is <em>proud of.</em>"))

# ---------------------------------------------------------------- Pricing
PKG = []
for key, name, sub, usd, items, hot in [
    ("quickstart", "Quick start", "For businesses with no system yet", 499, ["Sub account set up and branding", "One customer list, set up for your trade", "1 funnel or landing page", "5 core automations", "Calendar and phone set up", "Recorded training"], False),
    ("growth", "Growth system", "A complete lead to client system", 689, ["Everything in Quick start", "Customer journey mapping", "Up to 3 funnels or a website", "20+ automations, including the long follow-up", "Conversation AI", "Reputation and reporting", "30 days of support"], True),
    ("agency", "Agency and SaaS", "For agencies scaling with white label", 876, ["Agency account architecture", "SaaS mode and Stripe rebilling", "Custom niche snapshot", "Client onboarding automation", "Custom domain and app branding", "60 days of priority support"], False)]:
    lis = "".join(f'<li><i class="ph-fill ph-check-circle"></i>{x}</li>' for x in items)
    PKG.append(f'''<div class="plan{" hot" if hot else ""} rv"><span class="tg">{name}</span><h3>{sub}</h3>
<div class="price-block" data-usd="{usd}"><span class="price-old" data-old></span><div class="price"><span class="price-now" data-now>${usd}</span></div><span class="price-save" data-save></span></div>
<ul>{lis}</ul><a class="btn {"btn-p" if hot else "btn-g"}" href="pay/?p={key}">Pay and start</a><a class="tlink" style="align-self:center;font-size:14px" href="book.html">or book a free call first</a></div>''')

MONTHLY = '''<div class="plans">
<div class="plan rv"><span class="tg">Front Desk</span><h3>For companies that just need every message answered</h3><div class="price">$300<small> / month</small></div><p class="hrs">Built, managed and improved every month</p><ul><li><i class="ph-fill ph-check-circle"></i>One inbox for calls, texts, WhatsApp and DMs</li><li><i class="ph-fill ph-check-circle"></i>Missed call text back, in seconds</li><li><i class="ph-fill ph-check-circle"></i>Online booking with reminders both ways</li><li><i class="ph-fill ph-check-circle"></i>Monthly results report</li></ul><a class="btn btn-g" href="/#audit" data-plan="Front Desk">Get my free leak report</a></div>
<div class="plan hot rv"><span class="tg">Most chosen · Customer Bridge</span><h3>Answered <em>and</em> remembered: the full system</h3><div class="price">$500<small> / month</small></div><p class="hrs">Everything in Front Desk, plus</p><ul><li><i class="ph-fill ph-check-circle"></i>Quotes and enquiries chased until they answer</li><li><i class="ph-fill ph-check-circle"></i>Customer accounts with points toward a free service</li><li><i class="ph-fill ph-check-circle"></i>Newsletters, campaigns and win-backs</li><li><i class="ph-fill ph-check-circle"></i>Review and referral engine, and after-hours AI</li><li><i class="ph-fill ph-check-circle"></i>Weekly results report</li></ul><a class="btn btn-p" href="/#audit" data-plan="Customer Bridge">Get my free leak report</a></div>
<div class="plan rv"><span class="tg">Company-wide</span><h3>For several teams, branches or locations</h3><div class="price">$670<small> / month</small></div><p class="hrs">Everything in Customer Bridge, plus</p><ul><li><i class="ph-fill ph-check-circle"></i>Rolled out across every team member and location</li><li><i class="ph-fill ph-check-circle"></i>New staff onboarding, and memberships and gift cards</li><li><i class="ph-fill ph-check-circle"></i>Shared calendars and routing across branches</li><li><i class="ph-fill ph-check-circle"></i>Reporting across every location</li><li><i class="ph-fill ph-check-circle"></i>Priority same day support</li></ul><a class="btn btn-g" href="/#audit" data-plan="Company-wide">Get my free leak report</a></div>
</div>'''

page("pricing.html", "Pricing · Vix Assist",
 "Clear prices for real estate customer systems: monthly plans, fixed price builds, and quotes for websites.",
 "pricing", "\n".join([
  hero("Pricing", "Clear prices. <em>No surprises.</em>",
       "Monthly growth systems for agents, teams and brokerages, fixed price builds, and quotes for websites. Every price is agreed before any work starts.",
       '<a class="btn btn-p" href="#monthly">Monthly plans</a><a class="btn btn-g" href="#builds">One off builds</a>'),
  sec(head2("Monthly", "Systems that win and keep clients, <em>run for you every month.</em>", "Every plan starts with a free look at where your customers are being lost. Prices in USD. Cancel any month.") + MONTHLY +
      '<p class="guarantee rv"><i class="ph-fill ph-shield-check" aria-hidden="true"></i>No long contract. Everything built stays in your account.</p>', "monthly", "padding-top:0;border-top:0"),
  sec(head2("One off builds", "The whole system built <em>at a fixed price.</em>", "Pay online and your project and client dashboard start straight away.") +
      '''<div class="pctl rv"><div class="discount-banner" data-discount-banner hidden><span class="discount-pill" data-discount-percent></span><span data-discount-label></span></div><label class="currency-picker">Show prices in<select id="currency-select" aria-describedby="currency-note"></select></label></div>''' +
      '<div class="plans">' + "".join(PKG) + '</div><p class="guarantee rv" id="currency-note" data-currency-note>Prices are set in US dollars (USD).</p><p class="guarantee rv"><i class="ph-fill ph-lock-key" aria-hidden="true"></i>Pay by card, or by bank transfer to our accounts in the US, UK or Europe. Card payments are handled securely by Flutterwave, so we never see your card details. <a class="tlink" href="security.html">How we handle your data</a></p>', "builds"),
  sec(head2("Websites", "A website that matches <em>the system behind it.</em>") + '<div class="extras">' +
      f'<a class="ex rv" href="{DESIGN}/real-estate/" target="_blank" rel="noopener"><span><b>Real estate websites</b><span>Listings, valuations and lead capture wired into your system</span></span><span class="p">Quote <i class="ph ph-arrow-up-right" style="font-size:18px"></i></span></a>' +
      f'<a class="ex rv" href="{DESIGN}/" target="_blank" rel="noopener"><span><b>E-commerce and home service websites</b><span>30 templates to start from</span></span><span class="p">Quote <i class="ph ph-arrow-up-right" style="font-size:18px"></i></span></a></div>'),
  sec(head2("Questions", "Good to <em>know.</em>", center=True) + faq([
    ("Is the software subscription included?", "No. The platform account is in your name and you pay the provider directly, so you always own it, and you keep every workflow and contact if we ever stop. Our prices cover building, running and improving the system on top of it."),
    ("Which currency will I pay in?", "Prices are set in US dollars. Other currencies are shown as an estimate, and your invoice shows the exact amount before you pay."),
    ("How can I pay?", "By card, or by bank transfer to accounts in the US, UK or Europe. Card payments are handled securely by Flutterwave and charged in US dollars, so your bank converts at its own rate if your account is in another currency. Clients in Nigeria can also pay by card or bank transfer in naira."),
    ("What does fixed price mean?", "The scope is agreed in writing before work starts, and that is the price. Anything extra is quoted first and only added with your approval."),
    ("Monthly plan or one off build?", "If your account needs building from scratch, start with a one off build. If you want the system run and improved every month, choose a monthly plan. The free look tells you which."),
  ])),
 ]), extra_js='\n<script src="pricing.js?v=2"></script>')

# ---------------------------------------------------------------- About
# The four sentences below are the ones clients actually say on a first
# call, in their own words. They lead the page on purpose: an About page
# that opens by explaining itself is a page about the wrong people.
#
# This page speaks as the Vix Assist team, with Promise Felix Onome named
# as the person accountable for the work. It makes NO claim about how long
# the company has existed, how many clients it has, or what results it has
# produced for them, because a buyer who checks and finds a number invented
# is a buyer lost twice over - and the same rule that bans fake reviews
# bans a fake founding year. Authority on this page comes from showing we
# know exactly where the money leaks and exactly how the system is built,
# and from the standards we are willing to put in writing. That is what a
# serious buyer is actually testing for, and it survives being checked.
HEARD = [
  ("ph-snowflake", "&ldquo;Leads go cold on me.&rdquo;",
   "They enquired at nine at night. You replied the next morning. By then they had already booked the one who answered in four minutes. There was nothing wrong with the lead."),
  ("ph-coins", "&ldquo;I am paying for ads that go nowhere.&rdquo;",
   "The ads are usually working. The enquiries are arriving and then dying in an inbox nobody is watching. More budget buys more of exactly the same."),
  ("ph-clock-user", "&ldquo;I am too busy to follow up.&rdquo;",
   "You should be busy. You are meant to be doing the work people pay you for. Chasing is the part that should happen without you in the room."),
  ("ph-ghost", "&ldquo;They ghost me after the quote.&rdquo;",
   "They never said no. They went quiet. Most of them buy from whoever is still politely in touch three weeks later, and that is almost never the person who sent the quote and waited."),
]

STANDARDS = [
  ("ph-seal-check", "You know the price before we start",
   "Scope and price agreed in writing before any work begins, and that is the price. Anything outside it is quoted first and starts only when you say so."),
  ("ph-key", "Everything is yours, in your name",
   "The account, the data, the workflows and the campaigns are built in your own name from the first day. Leave whenever you like and all of it stays with you, still running."),
  ("ph-user-circle-check", "We never message your customers on our own",
   "Every message goes out as you, approved by you first. Your list is not a channel we use for anything else, and it is never shared, sold or borrowed."),
  ("ph-shield-check", "Your data is handled properly",
   "Least access, no shared logins, no customer data sitting in a spreadsheet on somebody&rsquo;s laptop. We are added as a team member on your account, so nothing depends on you handing over a password."),
  ("ph-video", "Written down and recorded",
   "Walkthrough videos and plain-English notes for everything we build, so the system is documented rather than living in one person&rsquo;s head. If you bring it in-house later, it hands over cleanly."),
  ("ph-chart-line-up", "Measured in customers, not activity",
   "One report a month, in plain numbers: how fast enquiries get answered, how many got an answer at all, how many customers came back, and what that was worth. No impressions, no reach."),
]

page("about.html", "About &middot; Vix Assist",
 "Software that answers every enquiry, chases every quote and keeps every customer, with a trained team of assistants running it on your account. Led by Chief Executive Promise Felix Onome, for any business tired of losing the customers it has already paid for.",
 "about", "\n".join([
  hero("About", "We fix the reason <em>your leads go cold.</em>",
       "Most businesses that come to us are not short of enquiries. They are short of the time and the machinery to chase them. The call at 7:40pm, the quote they said they would think about, the customer from March who never heard from you again \u2014 Vix Assist is two things at once: software that answers all three the moment they happen, at any hour, and a trained team that runs it on your account instead of handing you a login and wishing you luck.",
       BOOK + f'<a class="btn btn-g" href="{LINKEDIN}" target="_blank" rel="noopener"><i class="ph-fill ph-linkedin-logo" aria-hidden="true"></i>LinkedIn</a>',
       "Any business &middot; Your own account &middot; Month to month"),

  sec(head2("What we hear", "You have probably said <em>one of these.</em>",
      "These four come up on nearly every first call, whatever the business and whatever the size. They are the same problem wearing different clothes: somebody was interested, and nothing happened fast enough.", True)
    + boxes([(i, t, b) for i, t, b in HEARD], 2)
    + '<p class="guarantee rv" style="margin-top:28px"><i class="ph-fill ph-info" aria-hidden="true"></i>'
      'None of these is a selling problem, and none of them is your fault. They are all the same gap between somebody raising their hand and somebody answering. That gap is a system, and a system can be built, measured and improved.</p>',
    "heard", style="padding-top:0;border-top:0"),

  sec('<div class="grid2"><div class="prose rv"><h2>Who you are working with</h2>'
      '<p>Vix Assist is a team, and what it runs is software. We do three things and nothing else: get a business found, turn the people who find it into booked customers, and make sure none of those customers is ever forgotten. Marketing, websites and the customer system behind both, built as one thing rather than bought from three suppliers who never speak to each other.</p>'
      '<p>Which means there are two halves to what you are buying, and it is worth being plain about which is which. The <b>system</b> answers your customers at any hour \u2014 in seconds, on whatever they messaged you on, Sunday night included \u2014 because that part is software and software does not sleep. The <b>people</b> are what sits behind it: a trained assistant on your account who knows your business, picks up the work the system hands over, and answers you on WhatsApp, email or a call during working hours. We put more of them on an account as it grows. We will not tell you a human is reading your inbox at three in the morning, because that is the one claim on a website like this one that a buyer can test and catch us out on.</p>'
      '<p><b>Promise Felix Onome</b> is our Chief Executive and leads the work. He is on your first call, he signs off what gets built, and he stays accountable for it after launch \u2014 not a sales contact who disappears once the scope is agreed. You will always know which named person owns your account, and you will always be able to reach them.</p>'
      '<p>What we will not do is guess. Before anything is quoted we look at how your enquiries are answered, booked and remembered today, end to end. If the real problem sits somewhere we are not the right people to fix, we will tell you that plainly instead of selling you a plan.</p>'
      '<p>We build in your account, on your domain, in your name, and we document it. This website, the client portal behind it and the system running underneath are all our own work, start to finish \u2014 which is the part of our portfolio you can inspect yourself, right now, instead of taking on trust.</p></div>'
      '<div class="tlist rv">'
      '<div class="ti"><i class="ph-fill ph-crown-simple" aria-hidden="true"></i><span><b>Promise Felix Onome</b>Chief Executive. Leads the build, signs off the work, stays on the account.</span></div>'
      '<div class="ti"><i class="ph-fill ph-users-three" aria-hidden="true"></i><span><b>One team, three disciplines</b>Marketing, web and customer systems in the same room, not three suppliers blaming each other.</span></div>'
      '<div class="ti"><i class="ph-fill ph-headset" aria-hidden="true"></i><span><b>An assistant on your account</b>Trained on the same system, working inside your own account with the permissions you give, answering you in working hours.</span></div>'
      '<div class="ti"><i class="ph-fill ph-lightning" aria-hidden="true"></i><span><b>The system answers at any hour</b>Your customers get a reply in seconds whatever the time. That half is software, so it keeps going when nobody is at a desk.</span></div>'
      '<div class="ti"><i class="ph-fill ph-translate" aria-hidden="true"></i><span><b>Built for four markets</b>The United States, the United Kingdom, Canada and Australia, in eleven languages, across time zones.</span></div>'
      '<div class="ti"><i class="ph-fill ph-chat-circle-text" aria-hidden="true"></i><span><b>You talk to the people building it</b>WhatsApp, email or video call. No ticket queue, no account manager in between.</span></div>'
      '</div></div>', style="padding-top:0;border-top:0"),

  sec(head2("How we work", "The standards we will <em>put in writing.</em>",
      "Ask any supplier how they work and you get adjectives. These are the six commitments we are willing to sign, and the ones we expect to be held to.", True)
    + boxes([(i, t, b) for i, t, b in STANDARDS], 3), "standards"),

  sec('<div class="prose rv"><h2>Bigger budgets, properly governed</h2>'
      '<p>The larger the spend, the less it is about creative and the more it is about control. Multiple locations, several brands under one owner, a sales team that needs to see the same pipeline, a monthly budget big enough that nobody wants to find out at the end of the quarter where it went. That work is run differently, and it should be.</p>'
      '<p>On engagements like those you get a written scope with the deliverables and the dates, a named owner on our side, a staging environment so nothing is tested on your live site, approval before anything goes out under your name, and a monthly figure you can hold us to rather than a report full of activity. Budget is reviewed against what a customer is actually worth to you, and it is pushed only as far as it stays under that number.</p>'
      '<p>Everything sits in your own account throughout, so the thing you are buying is an asset on your balance sheet rather than a dependency on ours. If you ever want it run in-house, it is documented well enough to hand over \u2014 and a supplier willing to say that out loud is the one worth giving the bigger budget to.</p></div>'),

  sec('<div class="prose rv"><h2>Tell us where it is leaking</h2>'
      '<p>Fifteen minutes, free, and nothing is owed afterwards. We look at how an enquiry gets answered, booked and remembered in your business today, and send back the three fixes that will keep the most customers soonest. If what you actually need is more enquiries rather than better follow-up, we will say that too.</p>'
      '<p>Email <a href="mailto:support@vixassist.com">support@vixassist.com</a>, message us on <a href="https://wa.me/447723149573" target="_blank" rel="noopener">WhatsApp</a>, or <a href="book.html">book the call</a>. We work remotely, across time zones, in English, with businesses anywhere.</p>'
      '</div>'
      f'<div class="cta rv" style="margin-top:8px">{BOOK}'
      '<a class="btn btn-g" href="https://wa.me/447723149573" target="_blank" rel="noopener"><i class="ph ph-whatsapp-logo" aria-hidden="true"></i>WhatsApp</a></div>'),
 ]))

# ---------------------------------------------------------------- Reviews
REVIEW_OPTS = "".join(f'<option value="{k}">{v}</option>' for k, v in [('call', 'Strategy call'), ('system', 'System setup'), ('automation', 'Follow-up automation'), ('website', 'Website design'), ('support', 'Ongoing support'), ('onboarding', 'Onboarding and payments'), ('site', 'This website (design and ease of use)'), ('other', 'Other')])
page("reviews.html", "Client Reviews · Vix Assist",
 "Honest reviews and comments from Vix Assist clients about strategy calls, system builds, follow-up automation and websites. Every review comes from a real client.",
 "reviews", "\n".join([
  hero("Client reviews", "What working with Vix Assist <em>is really like.</em>",
       "Every review here is written by a real person about a real experience: a strategy call, a system build, a website or ongoing support. Nothing is edited, and anyone can join the conversation in the comments.",
       '<a class="btn btn-p" href="#write">Write a review <i class="ph ph-pencil-simple" aria-hidden="true"></i></a><a class="btn btn-g" href="#all">Read reviews</a>'),
  sec('<div class="rvw-top"><div><div class="rvw-sum rv" id="rvw-sum"><p class="rvw-sumtxt">Loading reviews…</p></div>'
      '<ul class="checks rv" style="margin-top:24px"><li><i class="ph-fill ph-check-circle"></i><span><b>Real clients only.</b> Reviews are checked before they go live, so spam and fake reviews never appear.</span></li><li><i class="ph-fill ph-check-circle"></i><span><b>Verified badges</b> show reviews written by clients logged in to their Vix Assist dashboard.</span></li><li><i class="ph-fill ph-check-circle"></i><span><b>Never edited.</b> Good or bad, reviews are published as written. We reply to every one.</span></li></ul>'
      '<div class="rvw-site rv"><i class="ph ph-browser" aria-hidden="true"></i><div><b>How is this website to use?</b><p>Tell us what was easy, what was confusing, or what you would change about the design. Website feedback is published too, once approved.</p><button class="btn btn-g btn-sm" type="button" data-rate-site>Rate this website</button></div></div></div>'
      '<div id="write"><form class="f rvw-write rv" id="rvw-form" novalidate>'
      '<div><span class="eyebrow">Share your experience</span><h2 class="h2" style="margin-top:10px">Write a <em>review.</em></h2></div>'
      '<p class="rvw-vnote" hidden></p>'
      '<div><span style="font-size:13px;font-weight:600;color:var(--ink)">Your rating</span><div class="rvw-pickrow"><div class="rvw-pick" role="radiogroup" aria-label="Star rating"></div><span class="rvw-rlabel"></span></div></div>'
      '<label>Which experience is this about?<select name="experience">' + REVIEW_OPTS + '</select></label>'
      '<label>Headline (optional)<input name="title" maxlength="120" placeholder="Sum it up in a few words"></label>'
      '<label>Your review<textarea name="text" rows="5" required maxlength="3000" placeholder="What did you need, what happened, and what changed for you?"></textarea></label>'
      '<div class="two"><label>Your name<input name="name" autocomplete="name" required maxlength="80"></label><label>Business (optional)<input name="business" autocomplete="organization" maxlength="120"></label></div>'
      '<label class="rvw-email">Email (never shown publicly)<input name="email" type="email" autocomplete="email" required></label>'
      '<input class="hp" name="vx_trap" tabindex="-1" autocomplete="off" data-lpignore="true" data-1p-ignore aria-hidden="true">'
      '<button class="btn btn-p" type="submit">Submit my review <i class="ph ph-arrow-right" aria-hidden="true"></i></button>'
      '<p class="err" role="alert"></p><p class="note">Your review appears once approved, usually within one working day. Your email is only used to confirm the review is genuine.</p></form>'
      '<div class="rvw-write rvw-done" id="rvw-done" hidden role="status"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><b>Thank you for your review.</b><p class="muted">It will appear on this page once approved, usually within one working day.</p><a class="btn btn-g btn-sm" href="#all" style="justify-self:center">Read other reviews</a></div></div></div>', "reviews", "padding-top:0;border-top:0"),
  sec(head2("All reviews", "In their <em>own words.</em>") + '<div class="rvw-filter" id="rvw-filter" hidden></div><div class="rvw-list" id="rvw-list"><p class="muted">Loading reviews…</p></div>', "all"),
 ]), extra_js='\n<script src="reviews.js?v=3" defer></script>')

# ---------------------------------------------------------------- GoHighLevel guides (SEO)
import json as _json, sys as _sys
_sys.path.insert(0, os.path.join(ROOT, "tools", "content"))
from guides import GUIDES
GBY = {g["slug"]: g for g in GUIDES}
def _ld(obj): return '\n<script type="application/ld+json">' + _json.dumps(obj, ensure_ascii=False) + "</script>"
def _strip(h): return re.sub(r"<[^>]+>", "", h)
for g in GUIDES:
    path = g["slug"] + ".html"
    url = f"{SITE}/{g['slug']}"
    EXTRA_LD[path] = _ld({"@context": "https://schema.org", "@graph": [
        {"@type": "Article", "headline": _strip(g["h1"]), "description": g["desc"], "url": url, "inLanguage": "en",
         "author": {"@type": "Person", "name": "Promise Felix Onome", "url": f"{SITE}/about"},
         "publisher": {"@type": "Organization", "name": "Vix Assist", "logo": {"@type": "ImageObject", "url": f"{SITE}/brand/vix-icon-1024.png"}},
         "datePublished": "2026-11-15", "dateModified": "2026-11-15", "about": ["GoHighLevel", "HighLevel"]},
        {"@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": q, "acceptedAnswer": {"@type": "Answer", "text": a}} for q, a in g["faq"]]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "Home", "item": f"{SITE}/"},
            {"@type": "ListItem", "position": 2, "name": "GoHighLevel guides", "item": f"{SITE}/gohighlevel-guides"},
            {"@type": "ListItem", "position": 3, "name": g["eyebrow"], "item": url}]},
    ]})
    rel = "".join(f'<a class="ex rv" href="{r}"><span><b>{GBY[r]["eyebrow"]}</b><span>{_strip(GBY[r]["h1"])}</span></span><span class="p"><i class="ph ph-arrow-right" style="font-size:18px"></i></span></a>' for r in g["related"])
    crumbs = f'<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span>/</span> <a href="gohighlevel-guides">GoHighLevel guides</a> <span>/</span> <span>{g["eyebrow"]}</span></nav>'
    page(path, g["title"], g["desc"], "guides", "\n".join([
      hero(g["eyebrow"], g["h1"], g["lead"], GO + GO2).replace('<span class="eyebrow">', crumbs + '<span class="eyebrow">', 1),
      sec('<div class="prose rv">' + g["body"] + '<p class="note-ind">Vix Assist is an independent service and is not affiliated with HighLevel. GoHighLevel and HighLevel are trademarks of HighLevel Inc. Updated November 2026.</p></div>', style="padding-top:0;border-top:0"),
      sec(head2("Questions", "Quick <em>answers.</em>", center=True) + faq(g["faq"]), "faq"),
      sec(head2("Keep reading", "Related <em>guides.</em>") + '<div class="extras">' + rel + "</div>"),
      sec(cta_band("Want this set up <em>in your account?</em>", "Fixed price first, tested end to end, and you own everything. Clients in the US, UK and worldwide.")),
    ]))

page("gohighlevel-guides.html", "GoHighLevel Guides: Setup, Pipelines, Workflows, AI and Real Estate · Vix Assist",
 "Practical GoHighLevel (HighLevel, GHL) guides: hiring an expert, virtual assistant support, pipelines, workflows, AI Employee, speed to lead, A2P 10DLC, UK setup and pricing.",
 "guides", "\n".join([
  hero("GoHighLevel guides", "GoHighLevel, <em>explained plainly.</em>",
       "Straight answers on setting up and running GoHighLevel (HighLevel) for real estate teams and service businesses in the US, UK and worldwide. Written by the Vix Assist team, who build these systems every week.",
       BOOK),
  sec('<div class="extras">' + "".join(f'<a class="ex rv" href="{g["slug"]}"><span><b>{g["eyebrow"]}</b><span>{g["desc"]}</span></span><span class="p"><i class="ph ph-arrow-right" style="font-size:18px"></i></span></a>' for g in GUIDES) + "</div>", style="padding-top:0;border-top:0"),
 ]))

# --------------------------------------------------- the registered business
#
# A card processor that takes international payments has to be able to check
# that the business exists, and it checks the WEBSITE against the details on
# the payment account. Flutterwave's list is specific: a contact page with a
# named support email, a customer service phone number and the physical
# registered or operating address, and the contact details on the website
# MUST MATCH the ones on the payment profile.
#
# So they live here, once, and nothing anywhere invents them. Empty means
# "Promise has not supplied this yet": the contact page renders without that
# line rather than with a plausible-looking guess, and
# tools/test/compliance.cjs fails while it is empty. A made-up address on a
# page a processor is reading is worse than a missing one - it is the thing
# that gets an account declined rather than queried.
BIZ_LEGAL_NAME = ""     # exactly as registered, e.g. on the CAC certificate
BIZ_PHONE      = ""     # in full international form, e.g. +234 801 234 5678
BIZ_PHONE_TEL  = ""     # the same number as digits for a tel: link
BIZ_ADDRESS    = ""     # the registered / operating address, one line

# ---------------------------------------------------------------- Policies
POL = [
 ("security", "Security and your data", "Who owns the account, how we get access, which outside services are involved, and what happens when you leave.", "3 December 2026"),
 ("privacy", "Privacy policy", "What personal information Vix Assist collects, why, and the choices you have.", "3 December 2026"),
 ("payment", "Payment policy", "How quotes, invoices, payment plans and payment methods work."),
 ("delivery", "Delivery policy", "How and when work is delivered, and what happens at handover."),
 ("refund", "Refund policy", "When refunds apply, how to ask for one, and how long it takes."),
 ("terms", "Terms of service", "The terms the work is done under: what we agree to, what you agree to, money, stopping, and where our responsibility ends.", "14 December 2026"),
]
tabs = lambda cur: '<div class="talk-row rv" style="margin-bottom:48px">' + "".join(f'<a class="btn {"btn-p" if k == cur else "btn-g"} btn-sm" href="{k}.html">{t.replace(" policy", "").replace("Security and your data", "Security")}</a>' for k, t, *_ in POL) + "</div>"
for key, title, desc, *rest in POL:
    updated = rest[0] if rest else "4 November 2026"
    body = open(os.path.join(CONTENT, key + ".html"), encoding="utf-8").read()
    page(f"{key}.html", f"{title} · Vix Assist", desc, key, "\n".join([
      hero("Policies", title, desc, meta=f"Last reviewed {updated}"),
      sec(tabs(key) + f'<div class="prose rv">{body}</div>', style="padding-top:0;border-top:0"),
    ]), foot=footer("Questions before <em>you start?</em>"))

# ---------------------------------------------------------------- Not found
#
# Cloudflare Pages has a behaviour that is easy to miss and expensive to
# leave: a deployment with NO 404.html falls back to index.html for every
# unmatched path, and serves it with status 200. So vixassist.com/anything
# answered 200 with 75KB of homepage. Nothing looked broken - that is the
# problem. A visitor who mistyped got the homepage and thought the link was
# fine, and a search engine offered unlimited distinct URLs that all return
# the same page indexes them as duplicates and splits the ranking of the
# real one between them.
#
# Shipping this file IS the fix. There is no rule to add and no setting to
# change: the moment a 404.html exists in the deployment, Pages serves it
# with a real 404 and stops handing out the homepage.
#
# It is a full page, not a bare message: same nav, same footer, both calls
# to action. Somebody who lands here followed a link that was wrong, which
# is our fault, not theirs - so the page apologises in one line and then
# gets out of the way with the places they were probably trying to reach.
#
# tools/test/notfound.cjs checks it is in dist/, because publish.mjs is an
# allowlist and a page silently left out of it would restore the old
# behaviour with nothing to show for it.
page("404.html", "Page not found &middot; Vix Assist",
 "That page is not here. The main pages of vixassist.com, and the quickest ways to reach a person.",
 "404", "\n".join([
  hero("404", "That page <em>is not here.</em>",
       "Either we moved it or the link was wrong. Both are our fault, not yours. Here is everything you were probably looking for.",
       GO + GO2),
  sec('<div class="extras">' + "".join(
      f'<a class="ex rv" href="{h}"><span><b>{t}</b><span>{d}</span></span><span class="p"><i class="ph ph-arrow-right" style="font-size:18px"></i></span></a>'
      for h, t, d in [
        ("/", "Home", "What we do, what it is costing you, and how we start"),
        ("pricing.html", "Pricing", "Every plan and every fixed price build, in figures"),
        ("real-estate.html", "Real estate", "Lead systems for agents, teams, brokerages and investors"),
        ("about.html", "About", "Who we are and the standards we work to"),
        ("contact.html", "Contact us", "Support email, WhatsApp and where to find us"),
        ("portal/", "Client login", "Your dashboard, if you are already working with us"),
      ]) + "</div>", style="padding-top:0;border-top:0"),
 ]), foot=footer("Still cannot find it? <em>Ask us.</em>", ("Email us", "mailto:support@vixassist.com")))

# ---------------------------------------------------------------- Contact
#
# A dedicated page, not a mailto in the footer. Two reasons, and the second
# is the one that pays: a buyer deciding whether to send money to a company
# they found online looks for an address and a phone number, and a card
# processor enabling international payments requires the same three things
# in one place - a named support email, a customer service phone number and
# the physical registered or operating address - and checks them against the
# payment account profile. The lines come from the constants at the top of
# this file and are simply absent until those are filled in, because a
# plausible-looking address on the page a processor is reading is how an
# account gets declined rather than queried.
def _crow(icon, label, value, href=""):
    if not value:
        return ""
    inner = f'<a href="{href}">{value}</a>' if href else value
    return f'<div class="ci rv"><i class="ph-fill {icon}" aria-hidden="true"></i><span><b>{label}</b>{inner}</span></div>'

CONTACT_ROWS = "".join([
  _crow("ph-envelope-simple", "Customer support email", "support@vixassist.com", "mailto:support@vixassist.com"),
  _crow("ph-user-circle", "Who you will be dealing with", "Promise Felix Onome, Chief Executive"),
  _crow("ph-phone", "Customer service phone", BIZ_PHONE, f"tel:{BIZ_PHONE_TEL}" if BIZ_PHONE_TEL else ""),
  _crow("ph-whatsapp-logo", "WhatsApp", f"+44 7723 149573", f"https://wa.me/{WA}"),
  _crow("ph-map-pin", "Registered business address", BIZ_ADDRESS),
  _crow("ph-buildings", "Registered business name", BIZ_LEGAL_NAME),
])

page("contact.html", "Contact Vix Assist · Support, Phone and Business Address",
 "How to reach Vix Assist: customer support email, phone number, WhatsApp and our registered business address. A person replies, not a ticket queue.",
 "contact", "\n".join([
  hero("Contact us", "Talk to <em>a person.</em>",
       "Every message here reaches Promise and the team directly. We reply on working days, usually the same day, and always within two.", GO + GO2),
  sec('<div class="contact-grid">' + CONTACT_ROWS + "</div>" +
      '<p class="qloss-note">Support questions, refunds and anything to do with an invoice go to <a class="tlink" href="mailto:support@vixassist.com">support@vixassist.com</a>. '
      'If you want to talk about working together instead, the quickest route is the free fifteen minutes.</p>',
      "details", style="padding-top:0;border-top:0"),
  sec(head2("Policies", "Everything in writing, <em>before you pay.</em>", "The terms the work is done under, what we do with your data, how delivery works and when refunds apply.") +
      '<div class="extras">' + "".join(
        f'<a class="ex rv" href="{k}.html"><span><b>{t}</b><span>{d}</span></span><span class="p"><i class="ph ph-arrow-right" style="font-size:18px"></i></span></a>'
        for k, t, d, *_ in POL) + "</div>"),
 ]), foot=footer("Questions before <em>you start?</em>"))

# ---------------------------------------------------------------- Free design offer
CHIPS = "".join(f'<button type="button" class="chip" aria-pressed="{"true" if n == "Home" else "false"}">{n}</button>' for n in ["Home", "About", "Services", "Products / Listings", "Gallery", "Booking", "Contact", "Blog"])
page("free-design.html", "Free Website Design Offer · Vix Assist",
 "For a limited time, get a professional homepage and key page design for your business at no cost. Ends 4 December 2026.",
 "free", "\n".join([
  f'''<section class="page-hero">
  <div class="wrap">
    <p class="o-tag"><span class="o-live"><i></i>Limited time offer</span><span id="o-ends">Ends 4 December 2026</span></p>
    <h1 class="page-h1 o-h1">Your new website, <em>designed free.</em></h1>
    <p class="lead o-sub">Pick a style you love, tell us about your business, and get a professional design for your homepage and key pages in 5 to 7 business days. No card, no commitment.</p>
    <div class="count" id="count" role="timer" aria-live="off" aria-label="Time left in the offer"><div><b data-u="d">30</b><span>Days</span></div><div><b data-u="h">00</b><span>Hours</span></div><div><b data-u="m">00</b><span>Minutes</span></div><div><b data-u="s">00</b><span>Seconds</span></div></div>
    <div class="cta" data-live><a class="btn btn-p" href="#claim">Claim my free design <i class="ph ph-arrow-right" aria-hidden="true"></i></a><a class="btn btn-g" href="#styles">See the styles</a></div>
  </div>
</section>
<section id="ended" hidden><div class="wrap">{cta_band("This offer has ended.", "You can still get a website designed with a fixed quote.", '<a class="btn btn-p" href="web-design.html">Get a site that brings me customers</a>')}</div></section>''',
  '<div data-live>',
  sec(boxes([
    ("ph-devices", "Homepage and up to 3 pages", "Designed for desktop and mobile, around your business and customers."),
    ("ph-palette", "Your colours, fonts and logo", "Matched to your brand, or a fresh look if you don't have one yet."),
    ("ph-pencil-simple-line", "Words that sell", "Headlines and page text written to turn visitors into enquiries."),
    ("ph-arrows-clockwise", "One round of changes", "Tell us what to adjust and we refine it until it feels right."),
    ("ph-link", "A live preview link", "Click through your design on your own phone and share it."),
    ("ph-hand-coins", "Launch only if you love it", "Building and launching is a separate fixed quote. If you don't go ahead, you owe nothing."),
  ]), style="padding-top:0;border-top:0"),
  sec(head2("Claim your free design", "Pick a style <em>you love.</em>", "Tap a style to choose it, or skip this and describe what you want. Any style can be adapted to your brand.") +
      '<span id="styles"></span><div class="picker rv" id="picker" role="radiogroup" aria-label="Website styles"></div>' +
      f'''<form class="f claim rv" id="claim-form" novalidate>
  <div class="claim-head"><div><h3>Tell us about your brand</h3><p class="muted">We'll email your free design. Your details stay private.</p></div><div class="chosen" id="chosen"><span>Style</span><b>Not chosen yet</b></div></div>
  <div class="two"><label>Your name<input name="name" autocomplete="name" required></label><label>Email<input name="email" type="email" autocomplete="email" required></label></div>
  <div class="two"><label>Business or brand name<input name="business" autocomplete="organization" required></label><label>WhatsApp number <span class="opt">with country code</span><input name="whatsapp" type="tel" autocomplete="tel" placeholder="+1 415 555 0132" inputmode="tel"></label></div>
  <div class="two"><label>Industry<select name="industry" required><option value="">Choose one…</option><option>Car dealer or car rental</option><option>Real estate</option><option>Restaurant, café or food</option><option>Hotel or shortlet</option><option>Beauty, salon or spa</option><option>Health, clinic or dental</option><option>Fashion or retail</option><option>Events or weddings</option><option>Education or church</option><option>Professional services</option><option>Tech or startup</option><option>Other</option></select></label><label>Current website (if any)<input name="current" type="url" placeholder="https://"></label></div>
  <fieldset class="chips-f"><legend>Pages you'd like designed (up to 4)</legend><div class="chips-row" data-max="4" data-name="pages">{CHIPS}</div></fieldset>
  <label>Brand colours (optional)<input name="colours" placeholder="e.g. Black and gold, or use my logo colours"></label>
  <label>What should the website do?<textarea name="notes" rows="4" placeholder="e.g. We are a plumbing company in Leeds. People should see our prices and be able to book a call-out without phoning."></textarea></label>
  <input class="hp" name="vx_trap" tabindex="-1" autocomplete="off" data-lpignore="true" data-1p-ignore aria-hidden="true">
  <label class="agree"><input type="checkbox" name="agree" required> I understand the design is free, and building and launching the website is a separate, optional paid service.</label>
  <button class="btn btn-p" type="submit">Claim my free design <i class="ph ph-arrow-right" aria-hidden="true"></i></button>
  <p class="form-status" role="status" aria-live="polite"></p>
</form>
<div class="claimed box" id="claimed" hidden><div class="burst" aria-hidden="true"></div><i class="ph-fill ph-check-circle" aria-hidden="true" style="font-size:40px;color:var(--brand)"></i><h3 style="margin-top:12px">You're in.</h3><p id="claimed-text">Your request is in. We'll email you within one business day to confirm, and your free design will be ready in 5 to 7 business days.</p><a class="btn btn-g" href="/" style="margin-top:16px">Back to the website</a></div>''', "claim"),
  sec(head2("Questions", "Offer <em>questions.</em>", center=True) + faq([
    ("Is the design really free?", "Yes. Your homepage and up to 3 key pages, for desktop and mobile, at no cost. No card and no commitment."),
    ("What do I pay for?", "Only if you decide to go live. Building the working website, connecting your domain and hosting is a separate fixed quote you approve first."),
    ("When does the offer end?", 'On <span data-enddate>4 December 2026</span>. Requests sent before then are all honoured.'),
    ("Who owns the design?", 'You can keep and share your preview. Full rights transfer when you launch the website with us. See the <a href="payment.html">payment</a> and <a href="refund.html">refund</a> policies.'),
  ])),
  '</div>',
 ]), extra_js='\n<script src="offer.js?v=4" defer></script>', foot=footer("Don't miss your <em>free design.</em>", ("Claim my free design", "#claim")))

# ---------------------------------------------------------------- Real estate
RE_CONSOLE = '''<div class="c3d"><div class="console" id="console" aria-label="Example real estate pipeline being managed" role="img">
  <div class="c-top"><span class="dots"><i></i><i></i><i></i></span><span class="url">app.yourcrm.com / buyer and seller pipeline</span><span class="live">Live demo</span></div>
  <div class="c-body">
    <div class="c-side" aria-hidden="true"><span><i class="ph ph-squares-four"></i>Dashboard</span><span><i class="ph ph-chats-circle"></i>Conversations</span><span><i class="ph ph-calendar-check"></i>Showings</span><span><i class="ph ph-address-book"></i>Contacts</span><span class="on"><i class="ph ph-funnel-simple"></i>Pipeline</span><span><i class="ph ph-tree-structure"></i>Automation</span><span><i class="ph ph-house-line"></i>Listings</span><span><i class="ph ph-star"></i>Reviews</span><span><i class="ph ph-chart-line-up"></i>Lead sources</span></div>
    <div class="c-main" aria-hidden="true">
      <div class="c-kpis"><div class="kp"><small>Speed to lead</small><b id="k-reply">0:09</b></div><div class="kp"><small>Showings booked</small><b><span id="k-booked">17</span><em>+3</em></b></div><div class="kp"><small>Leads followed up</small><b>100%</b></div></div>
      <div class="board" id="board"><div class="col" data-col="0"><h4>New lead <span>3</span></h4></div><div class="col" data-col="1"><h4>Contacted <span>2</span></h4></div><div class="col" data-col="2"><h4>Showing <span>2</span></h4></div><div class="col" data-col="3"><h4>Under contract <span>1</span></h4></div></div>
      <div class="feed" id="feed"></div>
    </div>
  </div>
  <div class="toast" id="toast" aria-hidden="true"><i class="ph-fill ph-check-circle"></i><span><b id="toast-t">Lead revival campaign live</b><small id="toast-s">1,240 old leads re-engaged</small></span></div>
</div></div>'''

RE_DATA = '''
<script>
window.VX_CONSOLE = {
  people: ["Jessica Moreno", "David Chen", "Amanda Brooks", "Kevin Walsh", "Maria Santos", "Tyler Reed", "Rachel Kim", "Brandon Lee", "Olivia Grant", "Marcus Hall", "Emily Turner", "Jordan Price"],
  sources: ["Zillow lead", "Realtor.com", "Open house", "Sign call", "Facebook ad", "Seller valuation"],
  replied: "Texted in 9s · pre approved",
  booked: "Showing Sat 11:00 · confirmed",
  won: "Offer accepted · review asked",
  evs: [["ph-paper-plane-tilt", "Instant text sent to", "in 9s"], ["ph-house-line", "Showing booked for", "now"], ["ph-bell-ringing", "Showing reminder sent to", "1h before"], ["ph-chats-circle", "AI asked budget and timeline from", "2m"], ["ph-star", "Review and referral request to", "after closing"]],
  toasts: [["Lead revival campaign live", "1,240 old leads re-engaged"], ["Open house sign ins synced", "48 contacts tagged and nurtured"], ["A2P 10DLC approved", "US texting is live"], ["Agent round robin on", "Leads shared across 6 agents"], ["Just listed campaign sent", "Past clients and sphere notified"]]
};
</script>
<script src="assist.js?v=11"></script>'''

JOURNEY = [
  ("0:00", "ph-lightning", "A Zillow lead comes in at 9:47pm", "The lead lands in the system, tagged by source and assigned to the right agent."),
  ("0:09", "ph-chat-text", "They get a text in nine seconds", "A friendly, personal text goes out before they call the next agent on the list."),
  ("2:00", "ph-robot", "The AI qualifies them", "Budget, area, timeline and pre approval, asked politely and saved to the contact."),
  ("4:00", "ph-calendar-check", "A showing is booked", "Straight into the agent's calendar, with the address and notes attached."),
  ("Day before", "ph-bell-ringing", "Reminders cut no shows", "A text 24 hours and 1 hour before, with a one tap reschedule link."),
  ("Months later", "ph-arrows-clockwise", "Nobody goes cold", "Buyers who are not ready yet get a long nurture, so they come back to you, not a stranger."),
  ("After closing", "ph-star", "Reviews and referrals", "A review request and a referral ask go out at the right moment, every time."),
]

page("real-estate.html", "Customer and Lead Systems for Real Estate Teams, Brokerages and Investors · Vix Assist",
 "A dedicated virtual assistant for real estate: every buyer and seller lead answered in seconds, showings booked, old leads revived and reviews collected after closing.",
 "re", "\n".join([
  f'''<section class="hero" aria-labelledby="h1">
  <div class="wrap hero-grid">
    <div>
      <span class="presence"><span class="av"><img src="brand/vix-icon-animated.svg" alt=""></span><span><b>Promise</b> · Customer systems for real estate</span></span>
      <h1 id="h1">Every buyer and seller lead answered in seconds. <em>Booked for a showing.</em></h1>
      <p class="sub">We build and run the system behind your team: instant replies to Zillow and portal leads, booked showings, follow up that never stops, and reviews after every closing. You and your agents just show up and sell.</p>
      <div class="cta"><a class="btn btn-p" href="book.html?service=real-estate">Book my free 15 minutes <i class="ph ph-arrow-right" aria-hidden="true"></i></a><a class="btn btn-g" href="#journey">See a lead's journey</a></div>
      <div class="proofline"><span><i class="ph-fill ph-lock-key" aria-hidden="true"></i>Team access, never your password</span><span><i class="ph-fill ph-file-lock" aria-hidden="true"></i>NDA on request</span><span><i class="ph-fill ph-clock" aria-hidden="true"></i>US, Canada and Australia hours</span></div>
    </div>
    {RE_CONSOLE}
  </div>
</section>''',
  sec(head2("Where deals are lost", "Most deals are not lost to other agents. <em>They are lost to slow follow up.</em>", "The first agent to reply usually wins the client, and most buyers are months away from buying when they first enquire.") + '''<div class="pain">
<div class="pc rv"><p class="was">Portal leads wait hours for a call back.</p><p class="now">Every lead answered in seconds</p><p>Zillow, Realtor.com, Facebook and website leads get a personal text and email instantly, day or night.</p></div>
<div class="pc rv"><p class="was">Buyers who are not ready yet get forgotten.</p><p class="now">Follow up that never stops</p><p>Long nurture for buyers and sellers who are 3, 6 or 12 months out, so they come back to you.</p></div>
<div class="pc rv"><p class="was">Thousands of old leads sit untouched in the CRM.</p><p class="now">Your database turned into deals</p><p>Revival campaigns that start conversations with old leads, past clients and your sphere.</p></div>
</div>''', "lost", style="border-top:0"),
  sec(head2("A lead's journey", "From portal lead to showing, <em>without anyone lifting a finger.</em>", "This is the system we build for your team. You see every step of it in your own account.", True) +
      '<ol class="journey">' + "".join(f'<li class="rv"><span class="jt">{t}</span><span class="ji"><i class="ph {ic}" aria-hidden="true"></i></span><div><h3>{h}</h3><p>{p}</p></div></li>' for t, ic, h, p in JOURNEY) + '</ol>', "journey"),
  sec(head2("What we build and run", "Everything a real estate team needs, <em>in one place.</em>") + boxes([
    ("ph-lightning", "Speed to lead", "Instant text, email and missed call text back for every portal, ad and website lead."),
    ("ph-robot", "Lead qualifying AI", "Conversation AI that asks budget, area, timeline and pre approval, then books the showing."),
    ("ph-calendar-check", "Showings and appointments", "Booking links, agent calendars, confirmations and reminders that cut no shows."),
    ("ph-users-three", "Agent routing", "Round robin, territory or lead source routing, with alerts so no lead sits unclaimed."),
    ("ph-arrows-clockwise", "Buyer and seller nurture", "Long term follow up for leads who are not ready yet, written to sound like you."),
    ("ph-database", "Database revival", "Campaigns that re engage old leads, past clients and your sphere of influence."),
    ("ph-sign-in", "Open house sign ins", "Sign in forms that drop visitors into the CRM with follow up already running."),
    ("ph-megaphone", "Just listed and just sold", "Campaigns to past clients and the neighbourhood every time you list or close."),
    ("ph-star", "Reviews and referrals", "Automatic review requests and referral asks after every closing."),
    ("ph-funnel-simple", "Clean pipelines", "Buyer, seller and investor pipelines with stages your agents actually use."),
    ("ph-shield-check", "A2P 10DLC and compliance", "US texting registration, opt out handling and quiet hours on every campaign."),
    ("ph-chart-line-up", "Lead source reporting", "See which source brings showings and closings, so you spend where it works."),
  ]), "build"),
  sec('<div class="grid2"><div>' + head2("Investors and wholesalers", "Built for <em>seller leads</em> too.", "If you buy property, your pipeline runs on follow up. We set up and manage the system that keeps motivated sellers talking to you.") + '</div><ul class="checks rv" style="margin-top:0">' + "".join(f'<li><i class="ph-fill ph-check-circle"></i><span>{x}</span></li>' for x in [
      "Seller lead pipelines from first contact to closing", "Texting campaigns with A2P registration and opt out handling", "Instant follow up on PPC, PPL and direct mail responses",
      "Offer follow up sequences that run for months", "Missed call text back and voicemail drops", "Dispositions lists for your buyers"]) + "</ul></div>"),
  sec(head2("Who we work with", "Real estate teams of <em>every size.</em>") + '<div class="va">' + "".join(f'<div class="vi rv"><i class="ph {ic}" aria-hidden="true"></i><span><b>{t}</b><span>{d}</span></span></div>' for ic, t, d in [
      ("ph-user", "Solo agents", "One system that never forgets a lead"), ("ph-users-three", "Teams", "Routing, accountability and reporting"),
      ("ph-buildings", "Brokerages", "Snapshots and support across agents"), ("ph-house-line", "Investors and wholesalers", "Seller pipelines and texting"),
      ("ph-bank", "Mortgage brokers", "Long nurture and rate watch follow up"), ("ph-key", "Property managers", "Tenant enquiries, reminders and reviews"),
      ("ph-bed", "Short let hosts", "Guest messages, reminders and reviews"), ("ph-handshake", "New construction sales", "Site visit bookings and nurture")]) + "</div>"),
  sec('<div class="trust"><div>' + head2("Your business stays yours", "Your customers, your data, <em>your name on all of it.</em>") + '''<div class="tlist">
<div class="ti rv"><i class="ph-fill ph-lock-key" aria-hidden="true"></i><span><b>Team user access only</b>You add us as a staff user with the permissions you choose, and remove us in one click.</span></div>
<div class="ti rv"><i class="ph-fill ph-file-lock" aria-hidden="true"></i><span><b>NDA before we start</b>For companies and teams, we sign your NDA before touching any customer data.</span></div>
<div class="ti rv"><i class="ph-fill ph-user-circle-check" aria-hidden="true"></i><span><b>We never contact your clients on our own</b>Every campaign and message is approved by you before it goes live, in your brand and your voice.</span></div>
<div class="ti rv"><i class="ph-fill ph-database" aria-hidden="true"></i><span><b>Everything stays in your account</b>Workflows, contacts and data live in an account in your own name. If we stop working together, you keep all of it.</span></div>
<div class="ti rv"><i class="ph-fill ph-chart-bar" aria-hidden="true"></i><span><b>Weekly report and live dashboard</b>Every task and hour in your client dashboard, with a short report every Friday.</span></div>
</div></div>''' + '''<div class="report static rv" aria-label="Example weekly report for a real estate team"><header><span><b>Weekly report</b><small>Illustrative, 6 person team</small></span><span class="pill">On track</span></header>
<div class="rrow"><i class="ph ph-lightning" aria-hidden="true"></i><span>Connected Zillow and Realtor.com leads to instant text and email</span><b>2h</b></div>
<div class="rrow"><i class="ph ph-users-three" aria-hidden="true"></i><span>Set up round robin across 6 agents with claim alerts</span><b>1.5h</b></div>
<div class="rrow"><i class="ph ph-arrows-clockwise" aria-hidden="true"></i><span>Launched old lead revival to 1,240 contacts</span><b>2h</b></div>
<div class="rrow"><i class="ph ph-calendar-check" aria-hidden="true"></i><span>Added showing reminders 24h and 1h before</span><b>0.5h</b></div>
<div class="rrow"><i class="ph ph-star" aria-hidden="true"></i><span>Review and referral request after closing</span><b>1h</b></div>
<p class="rnote">Example report. Hours used this month: 7 of 20 · Next week: open house sign in flow and just listed campaign.</p></div></div>'''),
  sec(head2("Pricing", "Plans for agents, teams <em>and brokerages.</em>", "Every plan starts with a free account audit. Prices in USD. Cancel any month.", True) + MONTHLY.replace(">For one location getting set up properly<", ">For solo agents getting set up properly<").replace(">Growth VA for busy businesses<", ">For busy teams with steady lead flow<").replace(">For agencies and multi location teams<", ">For brokerages, investors and multi office teams<").replace('href="/#audit"', 'href="#enquire"').replace(">" + GO2_LABEL + "</a>", ">Get my fixed price</a>") +
      '<p class="guarantee rv"><i class="ph-fill ph-shield-check" aria-hidden="true"></i>One off full builds from $499. See <a class="tlink" href="pricing.html#builds">fixed price builds</a>.</p>', "re-pricing"),
  sec(head2("Questions", "Real estate <em>questions.</em>", center=True) + faq([
    ("I use Follow Up Boss, kvCORE or another CRM. Can you still help?", "Yes. We can move your leads and follow up into the new system, or leave your CRM where it is and connect your lead sources so the speed to lead and the nurture run alongside it while your agents keep the tools they know. The free audit maps the best option."),
    ("Can you connect Zillow, Realtor.com and my Facebook ads?", "Yes. Portal and ad leads are routed into the system, tagged by source and answered instantly. Exact steps depend on how each portal sends leads, which we check during the audit."),
    ("Is texting my leads in the US compliant?", "We register your A2P 10DLC brand and campaign, add opt out handling and quiet hours to every campaign, and only text people who have enquired or opted in. Your compliance rules always come first."),
    ("Will you talk to my clients?", "Only if you want us to. By default we build and manage the system and every message goes out in your name, approved by you. We never contact your clients on our own."),
    ("Do you make cold calls?", "No. We focus on the systems that make sure no lead you already paid for is wasted: instant replies, follow up, booked showings and revival."),
    ("How fast can this be live?", "Speed to lead and showing reminders are usually live within the first week. Nurture, revival and reporting follow in the first month."),
  ])),
  sec(brief_form("Real estate page", "Real estate account audit request", ["Solo agent", "Real estate team", "Brokerage", "Investor or wholesaler", "Mortgage broker", "Property manager", "Other"], "Get a free real estate <em>account audit.</em>", "Tell us about your team and lead sources. We'll review how leads are handled today and send a written plan with the first fixes that will bring in more showings.")),
 ]), extra_js=RE_DATA, foot=footer("Never lose another lead <em>to a faster agent.</em>"))

# ---------------------------------------------------------------- Homepage (real estate growth)
WORK = open(os.path.join(ROOT, "tools", "content", "work_section.html"), encoding="utf-8").read()
SEL = lambda name, opts: f'<select name="{name}">' + "".join(f'<option value="{v}"{" selected" if sel else ""}>{t}</option>' for v, t, sel in opts) + "</select>"
LEAK = f'''<div class="leak rv" id="leak-box">
  <form class="leak-in" id="leak-form">
    <div class="two"><label>Calls and enquiries a month<input name="leads" type="number" min="0" value="60" inputmode="numeric"></label><label>What one customer is worth to you ($)<input name="commission" type="number" min="0" step="50" value="400" inputmode="numeric"></label></div>
    <label>How many become paying customers today (%)<input name="rate" type="number" min="0" max="100" step="0.1" value="1.5" inputmode="decimal"></label>
    <label>How fast does a new enquiry get a real reply?{SEL("speed", [("1", "Under 5 minutes, day and night", False), ("0.75", "Within an hour", True), ("0.55", "Same day", False), ("0.4", "Next day or later", False)])}</label>
    <label>How long do you chase a quote before giving up?{SEL("follow", [("1", "Until they answer, automatically", False), ("0.75", "A few days", True), ("0.55", "Once or twice, then I let it go cold", False)])}</label>
    <label>How often do past customers hear from you?{SEL("past", [("1", "Regularly, with referral asks", False), ("0.6", "Now and then", True), ("0.2", "Rarely after the job", False)])}</label>
  </form>
  <div class="leak-out" aria-live="polite">
    <span class="eyebrow" style="color:rgba(255,255,255,.6)">Walking past you every year</span>
    <b class="leak-total" id="leak-total">$0</b>
    <p class="leak-sub">per year · about <b id="leak-month">$0</b> a month · <b id="leak-deals">0 customers</b></p>
    <div class="leak-meter"><i id="leak-bar"></i></div>
    <p class="leak-note" id="leak-note"></p>
    {TRY}
    <p class="leak-fine">An estimate, not a promise. It assumes faster replies and steady follow-up let you keep more of the enquiries you already attract, and that past customers you stay in touch with come back and refer.</p>
  </div>
</div>'''

HOME_AUDIT = '''<div class="audit rv" id="contact">
  <div>
    <span class="eyebrow">Free written audit</span>
    <h2 class="h2" id="h-audit">Find out where your customers are <em>slipping through.</em></h2>
    <ul class="alist">
      <li><i class="ph-fill ph-check-circle" aria-hidden="true"></i>A written review of how your customers are answered, booked and kept</li>
      <li><i class="ph-fill ph-check-circle" aria-hidden="true"></i>The three fixes that will keep the most customers, fastest</li>
      <li><i class="ph-fill ph-check-circle" aria-hidden="true"></i>A clear plan and price, with no obligation</li>
    </ul>
    <div class="talk"><p>Rather talk it through live?</p><div class="talk-row"><a class="btn btn-g btn-sm" href="book.html"><i class="ph ph-video-camera" aria-hidden="true"></i>Book my free 15 minutes</a><a class="btn btn-g btn-sm" href="''' + LINKEDIN + '''" target="_blank" rel="noopener"><i class="ph-fill ph-linkedin-logo" aria-hidden="true"></i>Message us on LinkedIn</a></div></div>
  </div>
  <div>
    <form class="f" id="audit-form" novalidate>
      <div class="two"><label>Your name<input name="name" autocomplete="name" required></label><label>Work email<input name="email" type="email" autocomplete="email" required></label></div>
      <div class="two"><label>Business name<input name="business" autocomplete="organization"></label><label>WhatsApp <span class="opt">optional, with country code</span><input name="whatsapp" type="tel" autocomplete="tel" placeholder="+1 415 555 0132" inputmode="tel"></label></div>
      <div class="two">
        <label>You are<select name="setup"><option>Running it on my own</option><option>A small team</option><option>Several staff or vans</option><option>More than one branch or location</option><option>Other</option></select></label>
        <label>Plan you are considering<select name="plan"><option>Not sure yet</option><option>Front Desk</option><option>Customer Bridge</option><option>Company-wide</option><option>One off build or rescue</option></select></label>
      </div>
      <label>What should we look at first?<textarea name="message" rows="4" placeholder="For example: calls go to voicemail after 5pm, quotes never get chased, nobody has heard from last year's customers" required></textarea></label>
      <input class="hp" name="vx_trap" tabindex="-1" autocomplete="off" data-lpignore="true" data-1p-ignore aria-hidden="true">
      <button class="btn btn-p" type="submit">Get my free leak report <i class="ph ph-arrow-right" aria-hidden="true"></i></button>
      <p class="err" id="audit-err" role="alert"></p>
      <p class="note">We reply within one working day. Your details are only used to answer your request.</p>
    </form>
    <div class="done" id="audit-done" role="status"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><b>Request received.</b><p class="muted">We'll email you within one working day with how to give us team access for the audit.</p></div>
  </div>
</div>'''

MODULES = ["Missed call text back", "One inbox", "WhatsApp", "Instagram DMs", "Web chat", "Booking confirmations", "Reminders", "On-my-way texts", "Quote chasing", "Review requests", "Referral asks", "Win-back campaigns", "Service reminders", "After-hours AI", "Call routing", "Reporting"]
mq = "".join(f"<span><i class=\"ph ph-check-circle\"></i>{m}</span>" for m in MODULES)



FEATURE_GROUPS = [
 ("Bringing them in", "The part that fills the diary. Nobody keeps customers they never got.", [
   ("ph-magnifying-glass", "Found where they search", "Your business showing up when somebody nearby searches for what you do, with the listing filled in properly and the reviews behind it."),
   ("ph-video", "Content that pulls", "Short video planned, filmed and posted for you, and every comment or message it earns routed straight into the inbox instead of dying in an app."),
   ("ph-door-open", "They looked and left", "Someone opens your site, fills in nothing and goes. A day later they get one useful email, not a hard sell, and a reason to come back. Most businesses never send it."),
   ("ph-target", "Paid ads, only where they pay", "Run when the numbers justify it and stopped when they do not, with the spend and what it returned on the same report."),
 ]),
 ("The website itself", "Built, or rebuilt, to hold on to the people marketing brings.", [
   ("ph-browser", "Built around keeping them", "Not a brochure. A site designed to turn a visit into a booking, a booking into a customer, and a customer into one who comes back."),
   ("ph-calendar-plus", "Booking on the page", "They book from the page they are already on. No phone call, no form that goes to an inbox nobody reads."),
   ("ph-chat-circle-dots", "Answered while they are still there", "Chat on the site that replies straight away and keeps the conversation when they leave, so it carries on by text."),
   ("ph-gauge", "Fast on a phone", "Most of your visitors are on a phone on a bad connection. The site is built for that first."),
 ]),
 ("The front door", "Nobody waits, and nothing lands where no one is looking.", [
   ("ph-tray", "One inbox for every channel", "Calls, texts, WhatsApp, Instagram, Facebook, web chat and forms in a single thread per customer."),
   ("ph-phone-incoming", "Missed call text back", "Miss a call and they get a reply in seconds asking if they would like to be booked in."),
   ("ph-robot", "After-hours answering", "Answers the common questions at 11pm, books the easy ones, and flags the rest for you."),
   ("ph-chats-circle", "Two-way texting", "Real conversations from one place, so nothing lives on someone's personal phone."),
 ]),
 ("Booking", "They book themselves in, and nobody forgets.", [
   ("ph-calendar-check", "Online booking", "A booking page and a widget on your site. They pick a slot that is genuinely free and it lands in your calendar."),
   ("ph-bell-ringing", "Reminders both ways", "The customer gets a confirmation, a reminder and an on-my-way text. You and your team get the day's list."),
   ("ph-users-three", "Team calendars and routing", "Right person, right slot, right skill, with round robin so nobody is double booked."),
   ("ph-arrow-counter-clockwise", "No-shows and waitlists", "A no-show gets a rebooking offer. A cancellation gets offered to the waitlist before the slot goes cold."),
   ("ph-credit-card", "Deposits and payment links", "Take a deposit at booking, or get paid on the day without chasing an invoice."),
 ]),
 ("Their own account", "A reason to come back to you rather than search again.", [
   ("ph-user-circle", "Customer self-service portal", "They log in to see past jobs, invoices, upcoming bookings and rebook in two taps, without phoning you."),
   ("ph-medal", "Points that earn free service", "Every visit, referral or review adds points. At a threshold they earn something real from you. Built to your rules."),
   ("ph-ticket", "Coupons, bonuses and free extras", "A coupon after a first visit, a bonus at a milestone, something free when it will matter most. Your rules, redeemed properly, and measured so you see what it brought back rather than what it cost."),
   ("ph-repeat", "Memberships and plans", "Turn one-off customers into a monthly plan, with the billing and the reminders running themselves."),
   ("ph-gift", "Gift cards and vouchers", "Sell a voucher, send a goodwill credit after a problem, and have it redeem properly."),
   ("ph-share-network", "Referral programme", "They refer a friend, both get something, and you can see exactly who sent whom."),
 ]),
 ("Staying in touch", "The part almost every business skips.", [
   ("ph-chart-donut", "What they actually buy", "What each customer buys, how often, what they spend and when they go quiet. That is what decides who gets which newsletter and which offer, instead of sending everyone the same thing."),
   ("ph-newspaper", "Newsletters", "A regular email your customers actually open, written in your voice, sent without you remembering."),
   ("ph-megaphone", "The right offer to the right people", "Send the right offer to the right group: first-timers, the ones who stopped coming, big spenders, one service, one area."),
   ("ph-lightbulb", "Telling them what they are missing", "Every business does things its customers never find out about: the guarantee, the service nobody mentions, the thing you do better than anyone nearby. Those reach them, at the moment they matter."),
   ("ph-wrench", "Service and renewal reminders", "Due for a service, a check-up, a refill or a renewal, and they hear from you before they think to look elsewhere."),
   ("ph-cake", "Birthdays and anniversaries", "A message on the day they became a customer, or on their birthday, with something small attached."),
   ("ph-arrows-clockwise", "Win-back campaigns", "Quiet for six months? A campaign that restarts the conversation without sounding desperate."),
   ("ph-star", "Reviews and feedback", "Review asks at the right moment, and a private feedback question first so an unhappy customer reaches you, not Google."),
 ]),
 ("Under the bonnet", "The unglamorous parts that make the rest work.", [
   ("ph-identification-card", "One customer record", "Every job, message, invoice, review and visit on one timeline, so whoever picks up knows the history."),
   ("ph-chart-line-up", "Reporting that means something", "Reply time, messages answered, repeat rate, customers brought back, and revenue per customer."),
   ("ph-shield-check", "Texting compliance", "Opt-outs, quiet hours and the registration texting needs, handled properly in the US and the UK."),
   ("ph-flow-arrow", "Automations built around you", "The sequences above, wired to the way your business actually runs."),
   ("ph-headset", "Someone who keeps it running", "A specialist who watches it every month, fixes what breaks and improves what is working."),
 ]),
]
GROUPS = "".join(
  f'<h3 class="grp"><span>{name}</span><em>{blurb}</em></h3>' + boxes(items)
  for name, blurb, items in FEATURE_GROUPS
) + '<p style="margin-top:28px"><a class="btn btn-g" href="book.html">Book my free 15 minutes <i class="ph ph-arrow-right" aria-hidden="true"></i></a></p>'


FLIP_HERO = f'''<section class="fh2" aria-labelledby="h1">
  <div class="wrap">
    <div class="fh-card" data-hover="off" data-steps="Call missed|0:03 &hellip;|0:06 &hellip;|0:09 &hellip;|Replied &#10003;">
      <div class="fh-in">

        <div class="fh-face fh-front">
          <div class="fh2-copy">
            <span class="eyebrow">Software with a trained team behind it</span>
            <h1 id="h1">Stop losing customers <em>you already have.</em></h1>
            <p class="sub">The call you missed at 7:40pm. The quote that went quiet. The customer from March who never heard from you again. Vix Assist answers all three the moment they happen &mdash; a system that runs on its own, with a trained assistant on your account, so you are never left working it out alone.</p>
            <div class="cta">{TRY}{TALK}</div>
            <p class="fh2-meta">Answered in seconds, any hour &middot; A real person in working hours &middot; Your own account &middot; Month to month</p>
            <div class="fh2-row"><button class="fh2-turn" type="button" data-flip>See how we fix it <i class="ph ph-arrow-u-up-right" aria-hidden="true"></i></button><button class="fh2-turn" type="button" data-promo-open><i class="ph-fill ph-list-numbers" aria-hidden="true"></i> See it in 40 seconds</button><a class="fh2-turn" href="#leak"><i class="ph ph-calculator" aria-hidden="true"></i> What it is costing me</a><button class="fh2-turn fh2-tour" type="button" data-tour hidden><i class="ph-fill ph-play-circle" aria-hidden="true"></i> Watch the tour</button></div>
          </div>
          <div class="fh2-live" role="img" aria-label="An illustration of one enquiry: a customer messaging at 2:14am is answered by the system in nine seconds and booked, and at 9:12am an assistant confirms it and reports two more bookings overnight."><div class="fhl-top"><span class="fhl-dot" aria-hidden="true"></span>Your account<em>Illustration</em></div><div class="fhl-feed"><p class="fhl-when">2:14am &middot; Tuesday</p><p class="fhl-them">Do you cover Hadley? Need someone out this week.</p><p class="fhl-sys"><i class="ph-fill ph-lightning" aria-hidden="true"></i><span><b>Answered in 9 seconds.</b>Booked in for Thursday, 10:30. You were asleep.</span></p><p class="fhl-when">9:12am &middot; your assistant</p><p class="fhl-us"><i class="ph-fill ph-user-circle" aria-hidden="true"></i><span>Thursday is confirmed, and two more came in overnight &mdash; both booked. Nothing needs you today.</span></p></div><p class="fhl-foot">The system does not sleep. A person picks it up in the morning.</p></div>
        </div>

        <div class="fh-face fh-back" aria-hidden="true">
          <div class="fh2-copy">
            <span class="eyebrow" style="color:var(--brand)">Here is the fix</span>
            <h1>Every message answered <em>in nine seconds.</em></h1>
            <p class="sub">Day or night, whoever they message you on. Then chased until they reply, booked into your calendar, and reminded months later so they come back.</p>
            <div class="fh2-proof"><div class="fh-step" data-step></div><div class="fh-bar"><i data-bar></i></div></div>
            <div class="cta">{TRY}{TALK}</div>
            <div class="fh2-row"><button class="fh2-turn" type="button" data-flip><i class="ph ph-arrow-u-up-left" aria-hidden="true"></i> Back to the problem</button><button class="fh2-turn" type="button" data-promo-open><i class="ph-fill ph-list-numbers" aria-hidden="true"></i> See it in 40 seconds</button><a class="fh2-turn" href="#leak"><i class="ph ph-calculator" aria-hidden="true"></i> What it is costing me</a></div>
          </div>
          <div class="fh2-stack"><div class="fh2-chan"><b>All in one inbox</b><span>Calls</span><span>WhatsApp</span><span>Instagram</span><span>Facebook</span><span>Web chat</span><span>Forms</span></div></div>
        </div>

      </div>
    </div>
    <p class="fh-hint">Tap the panel, or the link above it, to see the fix</p>
  </div>
</section>
<div class="modules" aria-label="What the system handles"><div class="mq">{mq}{mq.replace("<span>", chr(60) + "span aria-hidden=" + chr(34) + "true" + chr(34) + chr(62))}</div></div>'''

# The whiteboard film had no version query either, so a returning visitor kept
# the old voiceover from cache after a re-cut. Bump it whenever
# film-src/audio/remux.sh writes a new track.
FILM_V = "2"

def film(vid, autoplay=False):
    """The whiteboard film. autoplay=True is the one in the page, which starts
       itself when it is scrolled to; the modal copy waits to be asked."""
    extra = ' data-film-auto muted preload="metadata"' if autoplay else ' preload="none"'
    return ('<div class="film' + (' film-auto' if autoplay else '') + '" id="' + vid + '-box">'
      '<video id="' + vid + '" controls playsinline width="1920" height="1080"' + extra + ' '
      'poster="assets/video/how-it-works-poster.jpg?v=' + FILM_V + '" aria-label="How Vix Assist works, a forty second whiteboard film">'
      '<source src="assets/video/how-it-works.mp4?v=' + FILM_V + '" type="video/mp4">'
      'Your browser cannot play this video. <a href="assets/video/how-it-works.mp4?v=' + FILM_V + '">Download it instead</a>.'
      '</video>'
      + ('<button class="film-sound" type="button" data-film-sound aria-pressed="false">'
         '<i class="ph-fill ph-speaker-simple-x" aria-hidden="true"></i>'
         '<span>Tap for sound</span></button>' if autoplay else '')
      + '</div>')

FILM = film("film-video")

# The film in the page itself. Browsers will not start a video with sound
# without a click, so it starts muted and says plainly how to turn the sound
# on. The whiteboard carries its own words on screen, so it still reads with
# the sound off.
FILM_SECTION = sec(head2("How it works",
    "Forty seconds. <em>Then you will get it.</em>",
    "Where businesses lose customers they already have, and what we put in place to stop it.", True)
  + film("film-inline", True), "how-it-works")

PROMO = ('<div class="promo" id="promo" role="dialog" aria-modal="true" aria-labelledby="promo-h" hidden><div class="promo-box">'
  '<div class="promo-head"><div><h2 id="promo-h">How it works</h2>'
  '<p>Where businesses lose customers they already have, and what we put in place to stop it. Forty seconds.</p></div>'
  '<button class="promo-x" type="button" data-promo-close aria-label="Close">&times;</button></div>'
  + FILM +
  '<div class="promo-foot"><a class="btn btn-p" href="book.html">' + GO_LABEL + ARROW + '</a>'
  '<button class="promo-skip" type="button" data-promo-close>Close</button></div>'
  '</div></div>')

FUNNEL = '''<div class="fnl rv" id="funnel"><div class="fnl-top"><span class="eyebrow">The simplest way we can put it</span><h2>Your business is a shop <em>on a busy street.</em></h2><p class="lead">There are five places a customer can walk away, and most businesses are only watching one of them. Here is the same street twice. Watch one customer walk it.</p><div class="fnl-tabs" role="tablist" aria-label="Which street"><button class="fnl-tab on" type="button" data-fnl="leak" role="tab" aria-selected="true">Without a system</button><button class="fnl-tab" type="button" data-fnl="seal" role="tab" aria-selected="false">With one</button></div></div><div class="fnl-track"><div class="fnl-stages"><article class="fnl-st"><span class="fnl-dock"><i class="ph ph-person-simple-walk" aria-hidden="true"></i></span><span class="fnl-n">01</span><h3>They walk past</h3><p class="fnl-an">Thousands go by your shop every week without ever knowing it is there.</p><p class="fnl-say fnl-leak"><i class="ph-fill ph-warning-circle" aria-hidden="true"></i><span>They never find you. You are not in the search, not in the feed, not on the street they walk down.</span></p><p class="fnl-say fnl-seal"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>Found where they search, and in the short video they are already watching.</span></p></article><article class="fnl-st"><span class="fnl-dock"><i class="ph ph-storefront" aria-hidden="true"></i></span><span class="fnl-n">02</span><h3>They stop at the window</h3><p class="fnl-an">Something catches their eye and they look in. This is the moment you either earn the next step or lose it.</p><p class="fnl-say fnl-leak"><i class="ph-fill ph-warning-circle" aria-hidden="true"></i><span>The window is dusty. Slow, confusing, nothing to do next, so they keep walking.</span></p><p class="fnl-say fnl-seal"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>A page built for one thing: the next step taken while they are still interested.</span></p></article><article class="fnl-st"><span class="fnl-dock"><i class="ph ph-hand-waving" aria-hidden="true"></i></span><span class="fnl-n">03</span><h3>They come in</h3><p class="fnl-an">They call, they message, they fill in the form. They are as close to buying as they will ever be.</p><p class="fnl-say fnl-leak"><i class="ph-fill ph-warning-circle" aria-hidden="true"></i><span>Nobody looks up. The call is missed, the message sits until tomorrow, and by then they have booked elsewhere.</span></p><p class="fnl-say fnl-seal"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>Answered in seconds, day or night, on whatever they messaged you on.</span></p></article><article class="fnl-st"><span class="fnl-dock"><i class="ph ph-calendar-check" aria-hidden="true"></i></span><span class="fnl-n">04</span><h3>They get seated</h3><p class="fnl-an">A time in the diary. Nothing is real until this bit happens.</p><p class="fnl-say fnl-leak"><i class="ph-fill ph-warning-circle" aria-hidden="true"></i><span>The quote goes out and nobody chases it. They did not say no. They just went quiet.</span></p><p class="fnl-say fnl-seal"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>Booked from the page, chased until they answer, reminded so they turn up.</span></p></article><article class="fnl-st"><span class="fnl-dock"><i class="ph ph-heart" aria-hidden="true"></i></span><span class="fnl-n">05</span><h3>The waiter remembers</h3><p class="fnl-an">They come back, and they bring someone. This is the only customer you do not have to pay to find twice.</p><p class="fnl-say fnl-leak"><i class="ph-fill ph-warning-circle" aria-hidden="true"></i><span>Never heard from again. In eight months they will search for what you do and find somebody else.</span></p><p class="fnl-say fnl-seal"><i class="ph-fill ph-check-circle" aria-hidden="true"></i><span>Remembered: the right offer, the service reminder, the coupon that fits, the review asked at the right moment.</span></p></article></div><span class="fnl-dot" aria-hidden="true"><i class="ph-fill ph-user" aria-hidden="true"></i></span></div><p class="fnl-note">An illustration of the journey, not a claim about your numbers. Which of the five is costing you most is exactly what the free audit is for.</p><div class="fnl-cta">''' + TRY + GO2 + '''</div></div>'''

FLIP_BANNER = '''<section aria-label="Free look"><div class="wrap">''' + FUNNEL + '''
<div class="fb"><div class="fb-in">
<div class="fb-face fb-front">
<div class="fb-copy"><span class="eyebrow">Free written audit</span><h2>Find out what you are missing.</h2>
<p>We follow one real enquiry through your business the way a customer does &mdash; your phone, your website, your inbox &mdash; and send back, in writing, the places people are walking away and what each one is worth.</p>
<a class="btn btn-p" href="#audit">Get my free leak report <i class="ph ph-arrow-right" aria-hidden="true"></i></a>
<p class="note">No charge. Nothing to install. You keep the findings either way.</p></div>
<figure class="fb-pic" style="margin:0"><img src="brand/promise.jpg" alt="Promise Felix Onome" width="780" height="980" loading="lazy"><figcaption>Promise Felix Onome &middot; Chief Executive, Vix Assist</figcaption></figure>
</div>
</div></div>
</div></section>'''

# The objection block. An owner who reads the calculator above and recognises
# the number still does not act, and it is never because the problem was
# unclear - it is one of these four. They are the sentences said on the call
# right before "let me think about it", so they are answered on the page in
# the same words rather than left for the call that may not happen.
BEHIND = sec(head2("Who is behind it",
    "A system that never sleeps, <em>and people who answer.</em>",
    "Those are two different promises and we keep them apart on purpose. Anybody claiming a human picks up at three in the morning is a business that will not pick up at three in the morning. Here is exactly which part is which.", True) + boxes([
  ("ph-lightning", "The system answers your customers at any hour",
   "Calls, texts, WhatsApp, Instagram, Facebook, web chat and forms all arrive in one place, and every one of them gets an answer in seconds \u2014 two in the afternoon or two in the morning, Sunday included. That part is software. It does not get tired, go quiet on a bank holiday or forget to chase the quote it sent on Friday."),
  ("ph-user-circle", "A trained assistant is on your account",
   "Not a ticket queue and not a chat window pretending to be a person. Somebody who knows your business, picks up the work the system hands over, and answers you on WhatsApp, email or a call during working hours. You are told which hours those are before you start, so nothing on this website promises something your account cannot keep."),
  ("ph-users-three", "Led, and trained to the same standard",
   "Promise Felix Onome, our Chief Executive, is on your first call, signs off what gets built and stays on the account. The assistants working it are trained on the same system and held to the same six standards we put in writing, and we put more of them on an account as it grows. You will always know the name of the person who owns yours."),
  ("ph-shield-check", "Nothing goes out in your name without your word",
   "Every message, campaign and automation is approved by you before it sends. The assistants work inside your own account as staff users with the permissions you choose, and you remove that access in one click \u2014 which is a thing worth checking that a supplier will say out loud before you give anybody your customer list."),
], 2)
  + '<p class="guarantee rv" style="margin-top:28px"><i class="ph-fill ph-info" aria-hidden="true"></i><span>'
    'In short: the software answers your customers around the clock. A real person answers <b>you</b> in working hours. '
    'If what you need is somebody to take the inbox, the diary and the chasing off your hands as well, '
    '<a href="va-services.html">that is what an assistant does day to day</a> \u2014 by the hour, from ten hours a month.</span></p>',
  "behind")

PRODUCT = sec(head2("The software",
    "This is the screen. <em>Not a drawing of one.</em>",
    "A photograph of the dashboard your customers live in, taken from the real thing. Your list, your numbers, your account \u2014 on your laptop and on your phone.", True)
  + '<figure class="prod rv">'
    '<div class="prod-bar" aria-hidden="true"><span class="prod-dots"><i></i><i></i><i></i></span>'
    '<span class="prod-url">vixassist.com/portal &nbsp;/&nbsp; your customers</span>'
    '<span class="prod-tag">Example account</span></div>'
    '<img src="brand/product/contacts.png" alt="The customer list in the Vix Assist dashboard: five customers with their numbers, a WhatsApp button beside each one, a search box, and a warning that one number was written without a country code and cannot be messaged until it is added." width="1148" height="634" loading="lazy" decoding="async">'
    '<figcaption>An example account. The names and numbers are invented; the screen is not.</figcaption>'
    '</figure>'
  + boxes([
  ("ph-address-book", "Every customer in one list",
   "Everyone who has ever called, enquired or bought, with what they wanted and when you last spoke. Import the spreadsheet you already have and it reads the columns itself."),
  ("ph-whatsapp-logo", "Message any of them in one tap",
   "A WhatsApp button on every row, with their name already in the message. A number written in a local format is flagged with the reason rather than guessed at and sent to a stranger."),
  ("ph-cloud-arrow-up", "Nothing is ever silently dropped",
   "Import a thousand rows and anything it cannot read comes back with the line number in your own file, so you fix the row that is wrong instead of hunting for it."),
  ("ph-lock-simple", "It is your account, not ours",
   "Your own login, your own data, exported whenever you want it. Stop paying and you keep the list."),
], 2)
  + f'''<div class="cta rv" style="margin-top:28px">{TRY}<a class="btn btn-g" href="portal/">I already have an account</a></div>''', "software")

HESITATE = sec(head2("Why it does not get fixed",
    "Four reasons to put this off, <em>and what we say to each.</em>",
    "None of these is a bad reason. Three of them are the reason the number above keeps running.", True) + boxes([
  ("ph-clock-countdown", "&ldquo;I have not got time to put a new system in.&rdquo;",
   "You are not putting it in. We are, inside your own account, and week one is a single change: nothing goes unanswered. Your part is a fifteen-minute call and approving the wording before anything sends. If it needed a week of your time it would never get done, which is exactly why it has not been."),
  ("ph-file-x", "&ldquo;I paid an agency once and got a report.&rdquo;",
   "Fair, and common. It is why the monthly report is five numbers that decide whether you got paid: how fast enquiries were answered, how many got an answer at all, how many reviews came in, how many customers came back, and what those were worth. No impressions, no reach. If those numbers do not move, you are not getting value and you should stop paying us."),
  ("ph-hourglass-high", "&ldquo;I will sort it myself when things calm down.&rdquo;",
   "Things do not calm down, and the figure above is what the wait costs while you are busy. The cheapest fix is also the first one, and it is usually live within a week: a text back on every missed call. Most owners who say this have been saying it for over a year."),
  ("ph-door-open", "&ldquo;What if it does not work out?&rdquo;",
   "Everything is built in your own account from day one, month to month, no minimum term. If you stop, you keep every workflow, every contact and every campaign, and it keeps running. The worst case is that you are left with a working system and no longer paying anybody to run it."),
], 2), "hesitate")

PILLARS = sec(head2("Three places it leaks",
    "Get found. Get them to act. <em>Then never lose them.</em>",
    "Three jobs, in that order. Most businesses only ever buy the first one, then wonder why they are paying more every year to stand still. If the enquiries you already get are going cold, buying more of them is the expensive way to fix nothing.", True)
  + '''<div class="eco">
<article class="ec rv"><span class="ic"><i class="ph ph-megaphone" aria-hidden="true"></i></span><h3>1 &middot; Nobody knows you are there</h3><p class="pill-moment">Somebody three streets away typed exactly what you do into a search on Sunday night. You were not on the page they got.</p><p>Being there when somebody searches for what you do, in the short videos they already watch, and in ads judged on customers won rather than people reached. Plus a quiet follow-up to everyone who looked at your website and left without getting in touch.</p><a class="ec-more" href="#marketing">The channel mix <i class="ph ph-arrow-right" aria-hidden="true"></i></a></article>
<article class="ec rv"><span class="ic"><i class="ph ph-browser" aria-hidden="true"></i></span><h3>2 &middot; They look, and they leave</h3><p class="pill-moment">They found you, opened your site one-handed in a car park, and could not see anywhere to book. So they put the phone back in their pocket.</p><p>Getting people to your website is pointless if they leave again. Yours is built or rebuilt so there is one obvious thing to do on every page, with booking and live chat right there on it instead of a contact form nobody checks.</p><a class="ec-more" href="#websites">How we lift conversion <i class="ph ph-arrow-right" aria-hidden="true"></i></a></article>
<article class="ec rv"><span class="ic"><i class="ph ph-heart" aria-hidden="true"></i></span><h3>3 &middot; They go quiet, and nobody notices</h3><p class="pill-moment">The customer from two springs ago who would book again tomorrow, if anybody asked them to.</p><p>Your own customer list, finally worked: every enquiry answered, every appointment reminded, every customer who has gone quiet brought back. These people already know you and already paid once. It is the cheapest money in your business and almost nobody goes after it.</p><a class="ec-more" href="#system">The retention engine <i class="ph ph-arrow-right" aria-hidden="true"></i></a></article>
</div>''', "what-we-do")

QL_CARDS = '''<article class="ql rv"><span class="ql-ic"><i class="ph ph-phone-slash" aria-hidden="true"></i></span><h3>The call nobody answered</h3><p class="ql-was ql-solo">You were up a ladder, under a sink or sat in front of another customer. You rang back at six. They had already sorted it out.</p><p class="ql-was ql-team">It rang while the one person who answers the phone was on another call. Nothing was written down, because nobody knew it had happened.</p><p class="ql-fix"><b>A text goes back in about ten seconds</b> &mdash; sorry we missed you, what do you need &mdash; and the conversation carries on in writing while you finish what you are doing.</p></article><article class="ql rv"><span class="ql-ic"><i class="ph ph-file-dashed" aria-hidden="true"></i></span><h3>The quote that went quiet</h3><p class="ql-was ql-solo">You wrote it at ten at night. Chasing it meant a third evening of admin, so you told yourself they would ring if they wanted it.</p><p class="ql-was ql-team">Two people each thought the other was chasing it. A quote nobody owns is a quote nobody chases.</p><p class="ql-fix"><b>Every quote is chased on a schedule</b> until they book or say no, in your words, so nothing sits in a sent folder deciding itself.</p></article><article class="ql rv"><span class="ql-ic"><i class="ph ph-moon-stars" aria-hidden="true"></i></span><h3>The message that came in after hours</h3><p class="ql-was ql-solo">It arrived at nine at night. You saw it, you were shattered, and you answered it properly in the morning. By then they had moved on.</p><p class="ql-was ql-team">It came in on a Saturday, to an inbox nobody opens until Monday, or to a page one person's phone happens to be logged into.</p><p class="ql-fix"><b>They get a real reply at the hour they wrote</b>, any day, which is usually all it takes to still be the one they are talking to in the morning.</p></article><article class="ql rv"><span class="ql-ic"><i class="ph ph-notebook" aria-hidden="true"></i></span><h3>The booking that only existed in somebody's head</h3><p class="ql-was ql-solo">A diary in the van, a note on your phone and a WhatsApp thread. You turned up at the wrong hour once and have been careful ever since.</p><p class="ql-was ql-team">Your diary, her notebook and his phone. Two people booked into the same slot, or an afternoon nobody filled because the enquiry never reached the diary.</p><p class="ql-fix"><b>One calendar everybody can see</b>, booked straight from your website and your messages, so a time is only ever offered once.</p></article><article class="ql rv"><span class="ql-ic"><i class="ph ph-calendar-x" aria-hidden="true"></i></span><h3>The one who meant to come and did not</h3><p class="ql-was ql-solo">An empty hour you had already turned other work down for. They were not messing you about &mdash; nothing reminded them.</p><p class="ql-was ql-team">Nobody rang the day before, because ringing the day before is nobody's actual job.</p><p class="ql-fix"><b>A confirmation, a reminder the day before and one an hour before</b>, each with one tap to move it. A rebooked appointment is a customer. An empty hour is not.</p></article><article class="ql rv"><span class="ql-ic"><i class="ph ph-user-minus" aria-hidden="true"></i></span><h3>The customer who finished happy and never heard from you again</h3><p class="ql-was ql-solo">You meant to ask for the review. You meant to drop them a line when it was due again. You were on the next job by then.</p><p class="ql-was ql-team">Everyone assumed somebody had. Nobody had. And there was nowhere it would have shown up if they had not.</p><p class="ql-fix"><b>A check-in after the job, a reminder when it is due again, and the review asked at the moment they are most pleased with you</b> &mdash; plus a quiet flag when somebody good has been gone too long.</p></article>'''

# ---------------------------------------------------------------------------
# The quiet losses.
#
# The site used to say, in several places, that customers go to competitors.
# That is the one version of this a business owner has already heard, has
# already decided is somebody else's fault, and can do nothing about. It is
# also mostly not what happens. What happens is quieter, and - this is the
# part the first draft missed - it happens in TWO COMPLETELY DIFFERENT WAYS
# depending on who is reading.
#
# If you work on your own, the loss happens BECAUSE YOU WERE DOING THE WORK.
# Hands full, up a ladder, with a customer, driving. There is no second
# person; the phone rings and it cannot be answered, the quote gets written
# at ten at night and chasing it is a third evening of admin. It is physical,
# it is personal, and the owner usually feels guilty about it.
#
# If you have people, the loss happens IN THE GAPS BETWEEN THEM. Two people
# each assume the other handled it. The callback is written in somebody's
# notebook. Follow-up depends on one busy person's memory - and memory fails
# exactly when business is best, because volume and interruptions arrive
# together. Nobody owns the lead, so nobody is seen to drop it, and nothing
# reports it upwards. The owner is the last to know.
#
# One set of facts, two readings, so the section asks which one you are and
# swaps the middle line of every card. The question is in the VISITOR's voice
# ("I work on my own"), per CLAUDE.md, and the fix underneath is identical in
# both - because it is.
#
# Done with a radio group and sibling selectors, no JavaScript: the page
# works with scripts off, the focus ring is the browser's own, and there is
# no ?v= to forget. The inputs are hidden by CLIPPING AT THEIR OWN PLACE in
# the flow, never a one-sided offset - see the .hp honeypot in CLAUDE.md,
# which was invisible in English and a 9,982-pixel sideways scroll in Arabic.
#
# tools/test/quiet.cjs measures the rendered page, because this is the exact
# shape of bug the repo has been bitten by twice: a class that hides the
# wrong half looks perfect in the build, in the HTML and in a screenshot.
#
# No statistic appears anywhere in it. The "21x", the "78% buy from whoever
# replies first" and the missed-call cost figures all trace back to vendor
# blogs, a paywalled 2011 article and a 2007 study that said something
# narrower; several of the sources admit outright that no survey specific to
# this audience exists and that their numbers are illustrative. A buyer who
# checks one borrowed number stops believing the honest parts too. The one
# claim the section does make - that it is worst in your best weeks - is not
# a statistic. It is something the reader can check against their own year.
QUIET = sec(head2("The quiet ones",
    "Nobody rings to tell you <em>they gave up on you.</em>",
    "Almost none of this is somebody choosing a competitor. It is a customer who wanted to give you money and could not get through, or who finished with you happy and never heard from you again. It happens one way when you are on your own and a different way when you have people. Pick the one that is you.", True)
  + '''<input class="ql-radio" type="radio" name="qlwho" id="ql-pick-solo" checked>
<input class="ql-radio" type="radio" name="qlwho" id="ql-pick-team">
<div class="qloss-pick"><label for="ql-pick-solo">I work on my own</label><label for="ql-pick-team">I have people working with me</label></div>
<div class="qloss">CARDS</div>
<p class="qloss-worst"><b>And it is worst in your best weeks.</b> Every one of these happens more when you are busy, because being busy is what causes them. The month you finally have too much work is the month you quietly lose the most of it, and nothing anywhere tells you that it happened.</p>'''.replace("CARDS", QL_CARDS)
  + f'''<p class="qloss-note rv">You have already paid for every one of them &mdash; in the advert, in the lead fee, or in the Saturday you spent writing the quote. Which one is costing you most is the whole point of the free report: we follow one real enquiry of your own all the way through and write down what happened to it.</p><div class="qloss-cta">{TRY}{GO2}</div>''', "quiet")

# ---------------------------------------------------------------------------
# The six explainers. Below the three pillars, one service at a time, each one
# led by the PROBLEM in the owner's company rather than the thing we sell.
#
# Every entry is the same shape on purpose: the moment it happens, what it is
# costing, what changes. An owner should recognise their own Tuesday in the
# first line and only then find out there is a service attached to it. The
# full narration lives in media/explainers/SCRIPTS.md and the film for each
# one drops into media/explainers/<id>.mp4 - until it does, the written
# version IS the content, which is why the copy below stands on its own and
# does not say "watch the video to find out".
# ---------------------------------------------------------------------------
EXPLAINERS = [
  ("found", "ph-magnifying-glass", "One &middot; Getting found",
   "Nobody knows you are there",
   "Somebody three miles from you types what you do into their phone, and finds three other names before yours. They are not comparing you and choosing them. They never saw you.",
   "That search was not somebody browsing. That was a person with the problem, today, with the money. Count how many happen near you in a week, and put down what one job is worth. That sum is running whether or not anybody is watching it.",
   "Your map listing filled in properly. Pages built around the words people actually type, not the words the trade uses for itself. Reviews arriving steadily, because twelve recent ones win the tap over two from last year. Then the enquiry lands somewhere that is being watched, with the answer already on its way.",
   "/#marketing"),

  ("website", "ph-browser", "Two &middot; Your website",
   "They look, and they leave",
   "They found you, came to your website, and were gone in eight seconds. You will never know they were there. They were not unconvinced \u2014 they could not work out quickly enough whether you do the thing they need.",
   "This one you have already paid for. Every visitor who leaves without asking you anything was bought with your time, your advertising, or the years you spent building a name. The traffic is not the problem. Those eight seconds are.",
   "Built, or rebuilt, around one question: what is this page for? One line saying what you do and who for. One obvious thing to do next on every screen. Proof next to the claim it supports. Fast on a phone on a bad signal. And the enquiry goes into your system and gets answered, instead of emailing an inbox nobody opens on a Saturday.",
   "web-design.html"),

  ("system", "ph-heart", "Three &middot; Keeping customers",
   "They go quiet, and nobody notices",
   "Twenty to eight on a Tuesday. Your phone rings while you are under a sink, or driving, or eating. It stops. Nobody leaves a message and nobody complains. They call the next name on the list.",
   "Then the quote you sent on Thursday that neither of you has mentioned since. They did not choose somebody else; they got busy, exactly like you did. Count the missed calls in a normal week and the quotes nobody chased. That is money you already earned and did not collect.",
   "One inbox for every call, text, message and form, with the whole history attached to the name. A text back on every missed call, in your words, in seconds, at any hour \u2014 usually live in week one and usually the thing that pays for the rest. Every quote chased on a schedule until you get a yes or a no. Then reviews asked for at the right moment, and the customers you already served brought back before they forget you.",
   "pricing.html"),

  ("va", "ph-user-focus", "Four &middot; Executive virtual assistance",
   "The week you never get back",
   "It is half past nine at night and you are doing admin. Not because it is urgent, but because it is the first moment today that nobody needed you for something else.",
   "Shade in the real week \u2014 email, chasing, the diary, paperwork, the live chat \u2014 and look at the thin strip left over. That strip is the work only you can do. Put a price on an hour of your attention and multiply it by the shaded part. You pay it twice: once for the admin, and again for the work you did not do.",
   "The inbox sorted and drafted so you read decisions rather than noise. The diary booked across time zones, reminders and reschedules handled. Messages answered in your tone. Invoices followed up politely until they are paid. Research, proposals and documents ready to send. All of it visible in your own dashboard, with a short report each Friday.",
   "va-services.html"),

  ("tiktok", "ph-tiktok-logo", "Five &middot; TikTok marketing",
   "Seen by the right people",
   "Every person you want as a customer spends part of the day scrolling, and something stops them four or five times. Your competitors are already there, and to somebody who has heard of neither of you, the one that posts looks like the one that is busy.",
   "Busy is what people choose. The reason it does not work when owners try it themselves is not that you cannot make a video \u2014 it is that it takes consistency over weeks and you have a business to run. Four posts in January and nothing in February reaches nobody, and the time still went.",
   "What your buyers actually watch, which openings hold them in your market, and a calendar built from that. Scripts, hooks, captions and cuts. Four uploads a week at the times your audience is on \u2014 and you do not have to be on camera. Comments and messages answered daily, because that is where a viewer becomes a conversation. Enquiries into the same system as everything else.",
   "tiktok.html"),

  ("property", "ph-house-line", "Six &middot; Real estate",
   "The lead you lost at 9pm",
   "Somebody stood outside one of your listings at ten past nine last night and asked about it. You replied at ten the next morning. In those thirteen hours they enquired on four other properties, and one of those agents answered in five minutes.",
   "And that is one enquiry. Yours arrive across portals, your own site, social, the board outside and the phone \u2014 five letterboxes on five different walls, and a day already full of viewings. Put your own numbers on it: how many enquiries a month, how many answered inside five minutes, what one completed sale earns you.",
   "Every enquiry, from every source, in one place and answered immediately \u2014 day, night, Sunday \u2014 with viewing times offered straight away. Every lead on a track you can see, so nobody stalls quietly. The ones who looked eight months ago kept on the list, because they are still moving house eventually. And past clients reminded at the right moment, which turns one sale into the next two.",
   "real-estate.html"),
]

def explainer(x):
    """One row. The film is rendered ONLY if the file is actually on disk.

    A <video> with no source is not a neutral placeholder: Chrome paints a
    black box with a dead scrubber and a play button that does nothing, which
    reads as a broken page rather than an unfinished one. Six of those down
    the home page would be worse than no section at all.

    So until media/explainers/<id>.mp4 exists the row is the writing, set
    wider and centred, which is a finished thing in its own right. Drop the
    film in and rebuild, and the row becomes two columns on its own."""
    xid, icon, eyebrow, title, moment, cost, fix, href = x
    has_film = os.path.exists(os.path.join(ROOT, "media", "explainers", f"{xid}.mp4"))
    film = (f'''<div class="xp-film"><video id="xpv-{xid}" preload="none" playsinline controls poster="media/explainers/{xid}.jpg" aria-label="{title}"><source src="media/explainers/{xid}.mp4" type="video/mp4"></video></div>'''
            if has_film else "")
    return f'''<article class="xp{"" if has_film else " xp-solo"} rv" id="xp-{xid}" data-xp="{xid}">
{film}
<div class="xp-copy"><span class="eyebrow"><i class="ph {icon}" aria-hidden="true"></i>{eyebrow}</span>
<h3>{title}</h3>
<p class="xp-moment">{moment}</p>
<p class="xp-cost"><b>What it is costing you.</b> {cost}</p>
<p class="xp-fix"><b>What changes.</b> {fix}</p>
<a class="btn btn-g btn-sm" href="{href}">Show me this one <i class="ph ph-arrow-right" aria-hidden="true"></i></a></div>
</article>'''

EXPLAINER_SEC = sec(head2("Every service, one at a time",
    "Six problems. <em>Not six products.</em>",
    "Each one starts where it actually happens in your week, what it is quietly costing, and what changes. Play them straight through, or jump to the one that is yours.", True)
  + '<div class="xpl">' + "".join(explainer(x) for x in EXPLAINERS) + '</div>', "explainers")


MARKETING = sec(head2("One &middot; Nobody knows you are there <span class='trade'>getting found</span>",
    "People who are ready to buy, <em>not people who scroll past.</em>",
    "Every channel is picked on what a customer actually costs you, not on how many people saw it. They all report into one place, so you can finally see which ad, post or search brought the money in \u2014 and which one you have been quietly funding for nothing.", True) + boxes([
  ("ph-magnifying-glass", "Local and organic search", "Showing up when somebody nearby searches for exactly what you sell, with your map listing done properly and a steady flow of fresh reviews behind it. It costs nothing per customer once it works, and it is the thing most businesses leave half-finished."),
  ("ph-video", "Short-form video", "Planned, filmed and posted for you. Every comment and message it brings in lands in the same inbox as your calls and emails, instead of being lost inside an app you do not own and cannot export."),
  ("ph-door-open", "The ones who looked and left", "Almost everyone who finds you the first time leaves without saying a word. A day later they see something genuinely useful from you rather than a hard sell. You already paid to get them there once; this is what stops you paying to get them there again."),
  ("ph-target", "Ads judged on customers, not clicks", "We agree what one customer is worth to you, and the ads are only pushed harder while they stay under it. What you spent, what came back and what each customer cost are on the same monthly report as everything else, in plain figures."),
]) + '<p class="guarantee rv" style="margin-top:28px"><i class="ph-fill ph-info" aria-hidden="true"></i>If more enquiries is not what you need, we will say so. When the ones you already get arrive and then go quiet, buying more of them is the expensive way to stand still: the money is being lost after they get in touch, and no advertising budget reaches that.</p>', "marketing")

WEBSITES = sec(head2("Two &middot; They look, and they leave <span class='trade'>your website</span>",
    "A website that books people, <em>not one that just sits there.</em>",
    "If visitors land, look around and leave, the site is costing you every enquiry you paid to send to it. A new one, or a rebuild of yours, built around one thing: the visitor doing something before they close the tab.", True) + boxes([
  ("ph-browser", "One conversion goal per page", "Not a brochure with your logo on it. Every page carries a single primary action, and anything that does not move the visitor toward it comes off the page."),
  ("ph-calendar-plus", "Booking at the point of intent", "No callback, no contact form landing in an inbox nobody checks. They self-serve a genuinely available slot and it writes straight into your calendar, at the moment intent is highest."),
  ("ph-chat-circle-dots", "Live chat with handoff to SMS", "On-site chat that answers immediately, and keeps the thread when they close the tab so the conversation continues by text rather than being abandoned."),
  ("ph-gauge", "Mobile and page speed first", "Most of your traffic is mobile, outdoors and in a hurry. Slow pages lose the conversion before the copy is ever read, so the build is mobile-first and desktop follows."),
  ("ph-arrows-clockwise", "Rebuild, not replace", "If the current site performs, we keep it and fix what is costing conversions. You are told which of the two it is, with the reasoning, before any money changes hands."),
  ("ph-plugs", "Wired to the customer record", "Your site, your booking, your inbox and your customer records are one system rather than four, so you can always see which ad, post or search a customer came from, and nobody retypes anything between tools."),
]), "websites")

SYSTEM = sec(head2("Three &middot; They go quiet, and nobody notices <span class='trade'>keeping customers</span>",
    "Nobody slips through, <em>and nobody is forgotten.</em>",
    "The part that runs quietly behind the website: every enquiry answered in seconds, every quote chased until they reply, every past customer brought back. A customer you keep costs you nothing to win again, which is why this is the cheapest money in the whole business and the part almost nobody does. Built in your own account, run and improved every month, owned by you.", True) + boxes([
  ("ph-door-open", "The front door &middot; answered in seconds", "Every call, text, WhatsApp, message and form in one inbox. A missed call gets a text back within seconds, including at nine at night and on a Sunday. This is where most enquiries are won or lost, and it is the cheapest thing on this page to fix."),
  ("ph-arrows-clockwise", "The follow-through &middot; nobody left hanging", "Confirmations, reminders and an on-my-way text so people actually turn up, a check-in once the job is done, and the review asked for at the one moment they are most pleased with you. That is how reviews keep arriving instead of drying up."),
  ("ph-heart", "The memory &middot; they come back", "What each customer bought and when, and a quiet flag when somebody has been gone too long. They get brought back with an offer that fits what they actually bought, and the ones who love you get asked, at the right moment, who else they know. This is the part that decides what a customer is worth over the years rather than once."),
]) + '<p class="guarantee rv" style="margin-top:28px"><i class="ph-fill ph-chart-line-up" aria-hidden="true"></i>Five numbers every month, in plain English: how fast enquiries get answered, how many get a reply at all, how many new reviews came in, how many customers came back, and what the ones you brought back were worth. Not impressions, not reach, not clicks.</p>', "system")



page("index.html", "Vix Assist · Customer Support and Management Systems That Keep Customers",
 "Every call, message and enquiry answered in seconds, every quote chased, every customer remembered. Customer support and management systems built and run inside your own account.",
 "home", "\n".join([
  FLIP_HERO,
  PILLARS,
  PRODUCT,
  QUIET,
  EXPLAINER_SEC,
  MARKETING,
  WEBSITES,
  SYSTEM,
  FILM_SECTION,
  sec(head2("The cost of doing nothing", "What is this <em>already costing you?</em>", "Your numbers, not our averages. Put in what you actually get and what a customer is actually worth, and see what walks out of the door in a year.", True) + LEAK, "leak"),
  HESITATE,
  BEHIND,
  WORK,
  FLIP_BANNER,
  '<section class="reveal-sec" aria-label="The promise"><div class="wrap"><p class="tagline" id="tagline">Every message answered. Every quote chased. Every customer remembered. That is how a business grows without paying for a single new lead.</p></div></section>',
  sec(head2("Everything included", "Every place a customer reaches you, <em>in one place.</em>", "Set up in your own account, tested properly and written down. Take all of it, or start with the one part that is losing you the most right now.") + GROUPS, "ecosystem"),
  sec(head2("How we start", "Working in days. <em>Better every month after.</em>") + steps([
    ("A free look at what is happening now", "You add us as a team member, so you never hand over a password. We follow a real enquiry all the way through \u2014 how fast it gets answered, whether it books, what happens when it goes quiet, whether anyone hears from that customer again \u2014 and send back in writing what is costing you most, with the cheapest fixes first."),
    ("Nothing goes unanswered, week one", "A text back on every missed call, one inbox for every channel, and an instant reply day or night. This comes first every time, because there is no point sending more people to a business that is not answering the ones it has."),
    ("Better every month after that", "Then the long follow-up, bringing back customers who went quiet, asking for reviews at the right moment, and turning happy customers into referrals. One report a month, in plain numbers, on what changed and what it brought in."),
  ]), "how"),
  sec('<div class="trust"><div>' + head2("Your business stays yours", "Your customers, your data, <em>your name on all of it.</em>") + '''<div class="tlist">
<div class="ti rv"><i class="ph-fill ph-lock-key" aria-hidden="true"></i><span><b>Team user access only</b>You add us as a staff user with the permissions you choose, and remove us in one click.</span></div>
<div class="ti rv"><i class="ph-fill ph-file-lock" aria-hidden="true"></i><span><b>NDA before we start</b>For companies and teams, we sign your NDA before touching any customer data.</span></div>
<div class="ti rv"><i class="ph-fill ph-user-circle-check" aria-hidden="true"></i><span><b>We never contact your customers on our own</b>Every message is approved by you before it goes live, in your brand and your voice.</span></div>
<div class="ti rv"><i class="ph-fill ph-database" aria-hidden="true"></i><span><b>Everything stays in your account</b>If we stop working together, you keep every workflow, contact and campaign.</span></div>
<div class="ti rv"><i class="ph-fill ph-squares-four" aria-hidden="true"></i><span><b>Your own dashboard</b>Every task, update and file in one place, with a direct line to us.</span></div>
</div></div>''' + '''<div class="report static rv" aria-label="Example monthly report for a customer management system"><header><span><b>Weekly report</b><small>Example, a 6 person business</small></span><span class="pill">On track</span></header>
<div class="rrow"><i class="ph ph-lightning" aria-hidden="true"></i><span>A missed call gets a text back inside 10 seconds</span><b>Live</b></div>
<div class="rrow"><i class="ph ph-users-three" aria-hidden="true"></i><span>Calls, texts and messages all land in one inbox, none left unanswered</span><b>Live</b></div>
<div class="rrow"><i class="ph ph-calendar-check" aria-hidden="true"></i><span>People book themselves in, and reminders mean they turn up</span><b>Live</b></div>
<div class="rrow"><i class="ph ph-medal" aria-hidden="true"></i><span>Customers earning points towards a free service, so they come back</span><b>Live</b></div>
<div class="rrow"><i class="ph ph-star" aria-hidden="true"></i><span>A review asked for after every job, and a referral after every good one</span><b>Live</b></div>
<p class="rnote">Example report · Next month: bringing back the customers who have gone quiet, and the first newsletter to the rest.</p></div></div>''', "trust"),
  sec(head2("Pricing", "Less than the value of <em>one customer a month.</em>", "Every one starts with a free look at where your customers are being lost. If the monthly fee costs more than you make on one customer you keep, the maths is not working and we will say so. Prices in USD, cancel any month.", True) + MONTHLY +
      '<div class="extras"><div class="ex rv"><span><b>Built once, or rescued</b><span>The whole thing set up, or the one you have repaired, fixed price</span></span><span class="p">from $499</span></div><div class="ex rv"><span><b>A look at where it is leaking</b><span>In writing, worst losses first</span></span><span class="p">Free</span></div></div>' +
      '<p class="guarantee rv"><i class="ph-fill ph-shield-check" aria-hidden="true"></i>Month to month, no minimum term. Everything we build stays in your account and remains yours if we stop working together.</p>', "pricing"),
  '<section id="client-reviews" data-reviews-home hidden><div class="wrap">' + head2("Client reviews", "What clients <em>say.</em>", center=True) + '<p class="rvw-home-avg" data-avg></p><div class="rvw-grid" data-cards style="margin-top:32px"></div><p style="text-align:center;margin-top:28px"><a class="btn btn-g" href="reviews.html">Read all reviews and comments <i class="ph ph-arrow-right" aria-hidden="true"></i></a></p></div></section>',
  sec(head2("Questions", "Before you <em>decide.</em>", center=True) + faq([
    ("My business is small. Is this for me?", "If customers call, message or fill in a form, you are already losing some of them, whether or not anyone is watching. Front Desk is built for one person answering their own phone between jobs."),
    ("Do I have to change my phone number?", "No. We work with the number your customers already know, so nothing on your van, your cards or your Google listing has to change."),
    ("Will it sound automated?", "Every sequence is written with you, in your brand voice, and signed off before a single message sends. Automation is the delivery, not the copy."),
    ("I already pay for other tools. Do I have to throw them out?", "No. We either connect to what you already use, or move everything across without losing track of where any customer came from. Either way the data stays yours."),
    ("Do I need to hand over my password?", "No. You add us as a team user with the permissions you choose, and remove access in one click."),
    ("What does it cost to start?", "The first look is free, and what we write up is yours whether or not you hire us. The monthly fee is month to month, and everything we build stays in your own account."),
  ]), "faq"),
  sec(HOME_AUDIT, "audit"),
  PROMO,
 ]),
 extra_js=('<script src="assist.js?v=11"></script>\n<script src="work.js?v=4" defer></script>\n<script src="re.js?v=4" defer></script>\n<script src="tour.js?v=6" defer></script>\n<script src="reviews.js?v=3" defer></script>\n<script src="flip.js?v=3" defer></script>\n<script src="film.js?v=4" defer></script>\n<script src="funnel.js?v=1" defer></script>'),
 foot=footer())
