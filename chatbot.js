(function () {
  "use strict";

  // ===== Settings you can change =====
  var WHATSAPP_NUMBER = "447723149573"; // UK line, international format, digits only
  var WHATSAPP_NG_LINK = "https://wa.me/message/WV3WLO4FC656K"; // Nigeria line (message link, no prefilled text)
  var WHATSAPP_GREETING = "Hi Vix Assist! I found you on your website and I'd like to ask about ";
  var EMAIL = "support@vixassist.com";

  // Keep these in sync with pricing.html / pricing.js.
  var PRICES = { quick: 499, growth: 689, agency: 876, retainer: 299, discount: 20 };

  // Pages live side by side, so links work from both index.html and pricing.html.
  var HOME = /^\/(index(\.html)?)?$/.test(location.pathname) ? "" : "/";
  // Free website design offer (keep in sync with offer.js)
  var OFFER_END = new Date("2026-12-04T23:59:59+01:00").getTime();
  var offerLive = Date.now() < OFFER_END;

  // Visitors in Nigeria are sent to the Nigerian line; everyone else to the UK line.
  function inNigeria() {
    try { if (Intl.DateTimeFormat().resolvedOptions().timeZone === "Africa/Lagos") return true; } catch (e) {}
    return (navigator.languages || [navigator.language || ""]).some(function (l) { return /-NG$/i.test(l); });
  }
  // keepText: the message must carry text (e.g. a typed question), so always use the UK number.
  function waLink(text, keepText) {
    if (!keepText && inNigeria()) return WHATSAPP_NG_LINK;
    return "https://wa.me/" + WHATSAPP_NUMBER + "?text=" + encodeURIComponent(text || WHATSAPP_GREETING + "your customer systems.");
  }
  function usd(n) { return "$" + n.toLocaleString("en-US"); }
  function off(n) { return usd(Math.round(n * (100 - PRICES.discount) / 100)); }

  if (inNigeria()) {
    document.querySelectorAll("a[data-wa]").forEach(function (a) { a.href = WHATSAPP_NG_LINK; });
  }

  var WA_ICON = '<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16.04 3C9.4 3 4 8.36 4 14.96c0 2.3.66 4.46 1.8 6.29L4 29l7.98-1.76a12.1 12.1 0 0 0 4.06.7C22.68 27.94 28 22.58 28 15.98 28 9.38 22.68 3 16.04 3zm0 22.74c-1.27 0-2.5-.24-3.65-.7l-.26-.1-4.73 1.04 1.06-4.55-.17-.27a9.8 9.8 0 0 1-1.6-5.2c0-5.4 4.42-9.8 9.35-9.8 5.4 0 9.6 4.4 9.6 9.82 0 5.42-4.2 9.76-9.6 9.76zm5.36-7.3c-.3-.15-1.74-.86-2-.95-.27-.1-.47-.15-.67.15-.2.3-.77.95-.94 1.15-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.45.13-.6.13-.13.3-.35.44-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.57-.48-.5-.67-.5h-.57c-.2 0-.52.08-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.74-.71 1.99-1.4.25-.69.25-1.28.17-1.4-.07-.13-.27-.2-.57-.35z"/></svg>';

  // ===== Knowledge base =====
  // Each topic: keywords that trigger it, and the reply (trusted HTML).
  var TOPICS = [
    { id: "why", boost: 6, keys: ["why choose", "why should", "why you", "why vix", "what makes you different", "different from", "better than", "why work with", "choose you", "choose vix"],
      reply: "Why businesses choose Vix Assist:<br>\u2022 We fix where you actually lose money: calls nobody answers, quotes nobody chases, and customers who are never heard from again.<br>\u2022 Fixed price agreed before any work starts.<br>\u2022 You own everything: your account, your data, your customers. No lock-in.<br>\u2022 Everything is tested and handed over with video walkthroughs.<br>\u2022 You deal directly with the people building it, led by Promise Felix Onome." },
    { id: "crm_problem", boost: 6, keys: ["leads go cold", "losing leads", "lose leads", "slow follow", "no follow", "don't come back", "dont come back", "clients leave", "customers leave", "competitor", "competitors", "retain", "retention", "repeat clients", "referrals", "messy crm", "crm problem", "customer relationship"],
      reply: "Here's how we fix the most common customer problems:<br>\u2022 <b>Missed calls:</b> a text goes back within seconds, day or night, asking if they'd like to be booked in.<br>\u2022 <b>Quotes going quiet:</b> chased politely until they answer yes or no.<br>\u2022 <b>No-shows:</b> reminders both ways, a rebooking offer, and a waitlist that fills the empty slot.<br>\u2022 <b>Customers who never return:</b> service reminders, check-ins and win-back campaigns.<br>\u2022 <b>No reviews:</b> a review ask at the right moment, with a private feedback question first so unhappy customers reach you instead of Google." },
    { id: "greeting", keys: ["hi", "hello", "hey", "good morning", "good afternoon", "good evening", "howdy"],
      reply: "Hi there! \ud83d\udc4b We help businesses answer every call and message, get customers booked in, and keep them coming back. Tell me what is going wrong and I will tell you what would fix it \u2014 or ask about what we build, what it costs, or how long it takes." },
    { id: "pricing", keys: ["price", "pricing", "cost", "how much", "package", "packages", "plan", "plans", "quote", "fee", "fees", "rate", "rates", "charge", "budget", "expensive", "cheap"],
      reply: "Monthly growth plans:<br>• <b>Front Desk</b>: $300/month<br>• <b>Customer Bridge</b>: $500/month (most chosen)<br>• <b>Company-wide</b>: $670/month<br>Prefer a one off build? Fixed price builds start from " + off(PRICES.quick) + " with the founding client discount. Every plan starts with a <b>free look at where you are losing customers</b>. <a href=\"/pricing.html\">See pricing</a>." },
    { id: "discount", keys: ["discount", "promo", "coupon", "founding", "sale", "cheaper", "percent off", "20%"],
      reply: "Founding clients get <b>" + PRICES.discount + "% off every package</b>. In return, we ask for an honest review and permission to share your results once your system is live. <a href=\"/pricing.html\">See discounted prices</a>." },
    { id: "retainer", keys: ["retainer", "monthly", "monthly plan", "monthly support", "ongoing", "maintenance", "support plan", "per month", "subscription"],
      reply: "Monthly plans are <b>$300</b> (Front Desk), <b>$500</b> (Customer Bridge) or <b>$670</b> (Company-wide). Your system is built, run and improved every month, with a results report. No long contract. <a href=\"/pricing.html\">Compare plans</a>." },
    { id: "payment", keys: ["installment", "installments", "instalment", "instalments", "half", "part payment", "pay later", "pay small small", "pay", "payment", "payoneer", "cleva", "wise", "bank", "transfer", "invoice", "card", "paypal", "deposit", "paystack", "bachs", "flutterwave", "flutterware", "ussd", "opay", "checkout", "account number"],
      reply: "You can pay securely on our website:<br>• <b>Card</b> in US dollars through Flutterwave, our payment provider (your bank converts if your account is in another currency)<br>• <b>Card or bank transfer</b> in naira, for clients in Nigeria<br>• <b>Direct bank transfer</b> to our <b>USD, GBP, EUR or NGN</b> accounts (details shown at checkout)<br>For the fixed-price builds, tap <b>Pay &amp; start now</b> on the <a href=\"/pricing.html\">pricing page</a>. For custom projects we send you a secure payment link.<br>You can pay <b>in full</b>, <b>half now and half on delivery</b>, or in <b>instalments</b> (2–4 payments within 45 days). Your project starts after the first payment, and finished files are released once you've paid in full." },
    { id: "currency", keys: ["currency", "naira", "ngn", "pounds", "gbp", "euro", "eur", "dollar", "usd", "cedi", "rand", "exchange"],
      reply: "Prices are set in US dollars. The <a href=\"/pricing.html\">pricing page</a> shows them in your local currency. Card payments are charged in naira at today's rate, and bank transfers can be made in USD, GBP, EUR or NGN. You always see the exact amount before you pay." },
    { id: "tiktok", keys: ["tiktok", "tik tok", "tt", "video", "videos", "editing", "edit", "followers", "views", "viral", "reels", "shorts", "content creation", "social media", "engagement", "posting", "upload"],
      reply: "Yes. Short video is part of how we bring customers in: planned for your business, filmed and posted for you, four a week on the growth plan. The point is not views, it is that every comment, DM and enquiry it earns lands in the same inbox as your calls and texts instead of dying inside an app. <a href=\"/tiktok.html\">See how that works</a>." },
    { id: "tiktok_guarantee", keys: ["guarantee followers", "guarantee views", "buy followers", "fake followers", "bots", "how many followers"],
      reply: "No bought followers and no bots, and we will not promise you a view count. What gets measured is enquiries, bookings and customers kept, and all of it shows in your own monthly report." },
    { id: "webdesign", boost: 3, keys: ["website", "web design", "web designer", "redesign", "landing page", "wordpress", "shopify", "wix", "squarespace", "webflow", "site", "web page", "webpage", "online store", "ecommerce", "e-commerce"],
      reply: "Yes &mdash; new sites and rebuilds, and the website is the second of the three things we do. It is built to turn a visit into a booking rather than just to look right: booking on the page, chat that answers while they are still there, fast on a bad phone connection, and wired straight into the inbox and the customer records so nothing needs copying by hand. If what you have already works, we will tell you that and fix only what is losing people. Each project gets a <b>fixed quote</b>. <a href=\"https://design.vixassist.com/\" target=\"_blank\" rel=\"noopener\">See the websites</a>." + (offerLive ? "<br>🎁 Free homepage design until 4 Dec: <a href=\"/free-design.html\">claim yours</a>." : "") },
    { id: "webfix", boost: 6, keys: ["fix", "fixing", "repair", "broken", "error", "errors", "not loading", "not working", "bug", "hacked", "slow website", "fix my website", "fix my site", "404"],
      reply: "We fix broken pages, forms that don't send, slow pages and SSL warnings on any platform. <a href=\"https://design.vixassist.com/\" target=\"_blank\" rel=\"noopener\">Ask for a website quote</a> and tell me what's wrong." },
    { id: "free_offer", boost: 8, keys: ["free design", "free website", "free web", "free offer", "offer", "for free", "free of charge", "limited time", "countdown", "is it free", "free"],
      reply: offerLive
        ? "Yes, it's real! 🎁 Until <b>4 December 2026</b>, we'll design your <b>homepage and up to 3 key pages for free</b>, for desktop and mobile, with one round of changes. If you love it, we quote a fixed price to build and launch it. If not, you owe nothing. <a href=\"/free-design.html\">Claim your free design</a>."
        : "Our free website design offer ended on 4 December 2026, but I'd still love to design your website. <a href=\"https://design.vixassist.com/\" target=\"_blank\" rel=\"noopener\">Get a fixed quote</a>." },
    { id: "dashboard", boost: 6, keys: ["dashboard", "portal", "client area", "log in", "login", "sign in", "track", "progress", "my project", "project status", "password", "deliveries", "download my"],
      reply: "Every paying client gets a private <b>client dashboard</b> to follow each stage of their project, read updates, download files and message us. You'll get your link by email right after payment. Already set up? <a href=\"/portal/\">Log in to your dashboard</a>. Lost access? Message us on WhatsApp for a new link." },
    { id: "booking", keys: ["booking", "bookings", "book themselves", "book online", "online booking", "booking page", "booking link", "booking system", "appointment", "appointments", "self service booking", "calendar", "diary", "slots"], boost: 4,
      reply: "Yes. Your customers book themselves in:<br>\u2022 A booking page and a widget on your own website<br>\u2022 They only see slots that are genuinely free<br>\u2022 It lands straight in your calendar, with the right person assigned<br>\u2022 You can take a deposit or payment at the time of booking<br>No phone tag, and no double bookings. <a href=\"/#ecosystem\">See the full list</a>." },
    { id: "reminders", keys: ["reminder", "reminders", "remind", "no show", "no-show", "noshow", "confirmation", "confirmations", "missed appointment", "forget their appointment", "never turn up", "do not turn up", "don't turn up", "dont turn up", "didn't show", "didnt show", "did not show", "turn up"], boost: 4,
      reply: "Reminders run both ways:<br>\u2022 <b>Your customer</b> gets a confirmation, a reminder before the day, and an on-my-way message<br>\u2022 <b>You and your team</b> get the day's list<br>\u2022 A no-show gets an automatic rebooking offer<br>\u2022 A cancellation is offered to your waitlist before the slot goes cold" },
    { id: "loyalty", keys: ["loyalty", "points", "reward", "rewards", "bonus", "bonuses", "free service", "gift card", "gift cards", "voucher", "vouchers", "membership", "memberships", "customer account", "customer portal", "referral programme", "referral program"], boost: 4,
      reply: "Your customers get their own account:<br>\u2022 They log in to see past jobs, invoices and upcoming bookings, and rebook in two taps<br>\u2022 <b>Points</b> for visits, referrals and reviews, which earn a free service at a threshold you choose<br>\u2022 Memberships and monthly plans, with the billing running itself<br>\u2022 Gift cards and vouchers<br>\u2022 A referral programme where both people get something<br>One honest note: the points system is custom-built rather than a switch we flip, so it is scoped with you first." },
    { id: "newsletter", keys: ["newsletter", "newsletters", "campaign", "campaigns", "email marketing", "mailing list", "bulk sms", "mailshot", "promotion", "promotions", "offers"], boost: 4,
      reply: "Yes, both:<br>\u2022 <b>Newsletters</b> your customers actually open, written in your voice and sent without you having to remember<br>\u2022 <b>Campaigns to a segment</b>: first-timers, lapsed customers, big spenders, one service or one area<br>\u2022 <b>Win-backs</b> for anyone who has gone quiet for a few months<br>\u2022 <b>Service and renewal reminders</b> timed to when they are actually due" },
    { id: "reviews_feature", keys: ["review", "reviews", "google review", "google reviews", "reputation", "feedback", "testimonial", "star rating"], boost: 3,
      reply: "Reviews are asked for automatically, at the moment people are happiest:<br>\u2022 A review request after the job is done<br>\u2022 A <b>private feedback question first</b>, so an unhappy customer reaches you instead of Google<br>\u2022 Referral asks to the ones who leave you five stars<br>\u2022 All of it tracked, so you can see your rating moving" },
    { id: "inbox", keys: ["inbox", "one inbox", "all messages", "missed call", "missed calls", "missing calls", "miss calls", "i miss calls", "cannot answer", "can't answer", "cant answer", "on a job", "on site", "phone rings", "text back", "instagram", "facebook", "messenger", "dms", "channels", "answer the phone", "after hours", "out of hours", "voicemail"], boost: 4,
      reply: "Everything lands in one place:<br>\u2022 Calls, texts, WhatsApp, Instagram, Facebook, web chat and forms in a single thread per customer<br>\u2022 <b>Miss a call and they get a text back within seconds</b>, day or night, asking if they would like to be booked in<br>\u2022 An AI answers common questions out of hours and books the easy ones<br>\u2022 Nothing sits on somebody's personal phone where no one else can see it" },
    { id: "industries", keys: ["industry", "industries", "my business", "my industry", "only work with", "who do you work with", "what kind of business", "estate agent", "estate agents", "plumber", "plumbing", "electrician", "roofer", "clinic", "dentist", "salon", "barber", "garage", "mechanic", "gym", "cleaner", "landscaper", "restaurant", "shop"], boost: 4,
      reply: "Any business where customers call, message or book. Home services, clinics and salons, property management, auto repair, gyms and studios, agencies and professional services. The system is the same each time, described and built the way your trade actually works. Real estate has its own page too: <a href=\"/real-estate.html\">real estate systems</a>." },
    { id: "integrations", anti: ["own the account", "i own", "ownership", "my own account"], keys: ["integrate", "integrates", "integration", "integrations", "connect to", "connects to", "works with", "xero", "quickbooks", "sage", "accountant", "accounting software", "stripe", "paypal", "zapier", "webhook", "api", "google calendar", "outlook", "sync with", "plug into"], boost: 5,
      reply: "Most things connect. Directly: Stripe and PayPal for payments, Google and Outlook calendars, Facebook, Instagram and WhatsApp, and your website. Beyond those, Zapier and webhooks cover most tools, including accounting software like Xero, QuickBooks and Sage.<br>Whether <i>your</i> particular tool connects directly or through Zapier depends on the tool and your plan, so rather than guess: <a href=\"/book\">book a free 30 minute call</a> and we will check your exact setup before you commit to anything." },
    { id: "plan_compare", keys: ["cheaper", "cheapest", "least expensive", "lowest one", "middle one", "most expensive", "dearest", "biggest one", "top one", "difference between", "the difference", "compare", "which one", "which plan", "entry level", "basic one", "starter"], boost: 5,
      reply: "The three, side by side:<br>\u2022 <b>Front Desk, $300</b> \u2014 every message answered: one inbox, missed call text back, online booking with reminders.<br>\u2022 <b>Customer Bridge, $500</b> \u2014 answered <i>and</i> remembered: adds quote chasing, customer accounts with points, newsletters and campaigns, reviews and referrals. Most people land here.<br>\u2022 <b>Company-wide, $670</b> \u2014 the same thing across several teams, branches or locations.<br>Not sure which fits? <a href=\"/book\">Book a free 15 minute call</a> and we will size it to your business." },
    { id: "services", keys: ["service", "services", "what do you do", "what do you actually do", "what you do", "what do you offer", "what do i get", "how does it work", "how it works", "what is this", "what is included", "help with", "do you do"],
      reply: "What we build and run inside your own account:<br>\u2022 <b>One inbox</b> for calls, texts, WhatsApp, Instagram, Facebook, web chat and forms<br>\u2022 <b>Missed call text back</b> and after-hours AI answering<br>\u2022 <b>Online booking</b> with reminders for your customers and your team<br>\u2022 <b>Customer accounts</b> where they rebook, see invoices and earn points toward a free service<br>\u2022 <b>Newsletters, campaigns and win-backs</b> for customers who have gone quiet<br>\u2022 <b>Reviews, referrals, memberships and gift cards</b><br>Ask about any one of these and I'll go into detail." },
    { id: "marketing", boost: 5, anti: ["marketing list", "no marketing list"], keys: ["marketing", "more customers", "get customers", "getting customers", "bring customers", "bring in customers", "new customers", "win customers", "get found", "more leads", "more enquiries", "more bookings", "grow my business", "traffic", "visitors", "nobody knows", "nobody finds", "no one finds us", "not enough work", "diary is empty", "quiet"],
      reply: "Yes, that is the first of the three things we do:<br>\u2022 <b>Found where they search</b> &mdash; the searches that end in a booking, with your map listing filled in properly and the reviews behind it<br>\u2022 <b>Short video</b> planned, filmed and posted, with every comment and DM routed into the same inbox as everything else<br>\u2022 <b>The visitor who looked and left</b> &mdash; one useful follow-up email a day later, which almost nobody sends<br>\u2022 <b>Paid ads</b>, only where the numbers justify them<br>We will also tell you honestly if marketing is not your problem. If people are already contacting you and going quiet, paying for more of them is the expensive way to stay still. <a href=\"/#marketing\">See the detail</a>." },

    { id: "seo", boost: 6, anti: ["google review", "google reviews", "more reviews", "google calendar"], keys: ["seo", "search engine", "rank", "ranking", "rankings", "found on google", "google my business", "google business profile", "map listing", "maps", "local search", "show up on google", "top of google", "first page"],
      reply: "Yes. Not keyword tricks: the searches that actually end in a booking, your map and business listing filled in properly, the pages that answer what people type, and the review flow that makes the listing worth clicking. It is the cheapest channel you have and the one most businesses leave half-built. <a href=\"/#marketing\">See the detail</a>." },

    { id: "ads", boost: 6, keys: ["ads", "advert", "adverts", "advertising", "paid ads", "facebook ads", "instagram ads", "google ads", "ppc", "ad spend", "boost a post", "run ads", "paid traffic"],
      reply: "Yes, but only where the numbers justify them. Ads are run when they return more than they cost and switched off when they do not, and the spend sits on the same monthly report as everything else so you can see what it brought in. If your follow-up is leaking, we fix that first: ads into a leaking system just cost more per lost customer. <a href=\"/#marketing\">See the detail</a>." },

    { id: "visitor_followup", boost: 7, keys: ["visit my site", "visit my website", "visited", "came to my site", "left without", "without buying", "without booking", "without filling", "did nothing", "abandoned", "abandon", "window shopping", "just browsing", "looked and left", "leave without", "upsell", "upselling", "upsell email", "bounce", "bounced"],
      reply: "This is the one almost nobody does. Most people open a website, fill in nothing and leave, and never hear from you again. We set it up so they get <b>one genuinely useful email a day later</b> &mdash; not a hard sell, but something worth reading and a reason to come back. It works precisely because your competitors are not sending it. <a href=\"/#marketing\">See the detail</a>." },

    { id: "coupons", boost: 7, anti: ["founding", "founding client", "your discount", "discount off your", "percent off", "20%", "cheaper", "your price", "points", "loyalty", "earn"], keys: ["coupon", "coupons", "discount voucher", "discount vouchers", "discount for my customers", "discount code", "discount codes", "promo code", "free gift", "free gifts", "freebie", "freebies", "incentive", "incentives"],
      reply: "Yes, and set to your rules rather than a blanket discount:<br>\u2022 A <b>coupon after a first visit</b>, so there is a reason to come back<br>\u2022 A <b>bonus at a milestone</b> &mdash; fifth booking, a year as a customer<br>\u2022 Something <b>free when it will matter most</b>, not when it is cheapest for you<br>\u2022 <b>Gift cards and goodwill credit</b> after a problem<br>Each one redeems properly and is measured on what it brought back, so you see what it earned rather than only what it cost. <a href=\"/#system\">See the detail</a>." },

    { id: "advantages", boost: 6, keys: ["what makes my business better", "makes my business better", "what we do better", "our advantage", "advantages", "my guarantee", "our guarantee", "tell customers about", "let customers know", "customers do not know", "customers dont know", "nobody knows we", "they do not know we", "share what", "what we offer that"],
      reply: "Yes, and most businesses are sitting on this. There are things you do that your customers never find out about: the guarantee nobody mentions, the extra service that is included, the thing you do better than anyone nearby. We find those and get them in front of your customers at the moment they matter &mdash; in the newsletter, in the reminder before a booking, in the follow-up after one. It costs nothing to say and it is usually the reason somebody picks you again. <a href=\"/#system\">See the detail</a>." },

    { id: "behaviour", boost: 6, keys: ["buying behaviour", "buying behavior", "buying pattern", "buying patterns", "what they buy", "what my customers buy", "purchase history", "spending", "how often they buy", "segment", "segments", "segmentation", "customer data", "know my customers", "track what"],
      reply: "Yes, and this is what makes the newsletters and offers work. The system keeps what each customer buys, how often, what they spend and when they go quiet. That decides who gets which newsletter and which offer, instead of everybody getting the same email. A first-timer, a big spender and someone who has not been back in eight months should not hear the same thing. <a href=\"/#system\">See the detail</a>." },

    { id: "platform", keys: ["gohighlevel", "highlevel", "ghl", "what is", "crm", "what platform", "which platform", "what software", "which tools", "what tool", "built on"],
      reply: "We are not tied to one platform. We build on established, well-supported software rather than anything homemade, and on the call we recommend the one that actually fits your business, so you are not paying every month for features you will never open. Whichever it is, the account is in your name and you keep every workflow and contact if we ever stop working together." },
    { id: "automation", keys: ["automation", "automate", "workflow", "workflows", "follow up", "follow-up", "nurture", "missed call", "text back", "reminder", "no show"],
      reply: "Popular automations we build: instant lead follow-up by SMS & email, missed-call text-back, appointment reminders, no-show recovery, nurture sequences and reactivation campaigns for old leads." },
    { id: "ai", keys: ["ai", "bot", "chatbot", "conversation ai", "voice ai", "artificial"],
      reply: "We set up conversation AI and voice AI to answer FAQs, qualify leads and book appointments 24/7 across SMS, web chat, Facebook, Instagram and phone." },
    { id: "saas", keys: ["saas", "white label", "whitelabel", "agency", "rebilling", "resell", "snapshot"],
      reply: "Our <b>Agency / SaaS</b> package (" + usd(PRICES.agency) + ") covers SaaS mode, Stripe rebilling, a ready-made build for your niche, client onboarding automation and your own branding and domain." },
    { id: "timeline", keys: ["how long", "how long will", "how long does", "how soon", "timeline", "lead time", "delivery time", "days", "weeks", "deadline", "turnaround", "when will it be ready", "when can you start"],
      reply: "Typical delivery: <b>Quick Start</b> about 7 days, <b>Growth System</b> 2–3 weeks, and <b>Agency / SaaS</b> 3–5 weeks, depending on scope." },
    { id: "migration", keys: ["migrate", "migration", "move", "switch", "hubspot", "clickfunnels", "kajabi", "keap", "activecampaign", "salesforce", "pipedrive", "zoho", "monday", "jobber", "servicetitan", "import"],
      reply: "Yes, we migrate contacts, pipelines, tags and automations from HubSpot, ClickFunnels, Kajabi, Keap, ActiveCampaign and others, with a test import first so nothing gets lost." },
    { id: "account", anti: ["accountant", "accounting", "xero", "quickbooks", "sage"], keys: ["own", "ownership", "my account", "subscription included", "need an account", "platform account", "license"],
      reply: "The software account is in your name and you pay the provider directly, so you always own the account, the data and everything built in it. If you do not have one yet, we help you pick the right plan on the call. Nothing is rented from us." },
    { id: "training", keys: ["train", "training", "learn", "teach", "sop", "loom", "tutorial", "team"],
      reply: "Every project includes recorded walkthroughs and written SOPs, so your team understands everything after hand-over. Live training sessions are available too." },
    { id: "trust", keys: ["trust", "review", "reviews", "testimonial", "portfolio", "experience", "legit", "scam", "proof", "case study"],
      reply: "We're new to taking clients, so we don't have reviews yet. To keep it low-risk, the scope and price are fixed in writing before work starts, and anything in scope that doesn't work is fixed at no extra charge. You can also <a href=\"https://www.linkedin.com/in/promise-felix-a491a7233/\" target=\"_blank\" rel=\"noopener\">connect on LinkedIn</a>." },
    { id: "guarantee", keys: ["guarantee", "refund", "money back", "not working", "broken", "fix", "warranty"],
      reply: "Our promise: we agree the scope in writing first. If anything in that scope doesn't work as described, we fix it at no extra charge." },
    { id: "location", keys: ["where", "location", "country", "based", "worldwide", "international", "nigeria", "uk", "usa", "remote"],
      reply: "We're based in Lagos and London and work remotely with clients worldwide. You can pay online by card or by bank transfer in USD, GBP, EUR or NGN." },
    { id: "book", anti: ["book themselves", "booking system", "online booking", "customers book", "book online", "booking page", "take bookings"], keys: ["book a call", "book a demo", "call", "meeting", "consult", "consultation", "strategy", "audit", "get started", "hire"],
      reply: "Great! <a href=\"/book\">Pick a time here</a> to book a free 30 minute strategy call on Zoom or Google Meet. You get the call link straight away. Or <a href=\"" + waLink(WHATSAPP_GREETING + "booking a strategy call.", true) + "\" target=\"_blank\" rel=\"noopener\">message us on WhatsApp</a> and we'll set a time that suits you." },
    { id: "human", keys: ["human", "person", "talk to a person", "talk to someone", "speak to someone", "whatsapp", "contact you", "your email", "your phone", "your number", "reach you"],
      reply: "Of course. The quickest is a <a href=\"/book\">free 15 minute call with Promise</a> \u2014 pick a time and you get the link straight away. Or message us on <a href=\"" + waLink() + "\" target=\"_blank\" rel=\"noopener\">WhatsApp</a> or email <a href=\"mailto:" + EMAIL + "\">" + EMAIL + "</a>, usually answered within 1 business day." },
    { id: "thanks", keys: ["thanks", "thank you", "thx", "cheers", "great", "awesome", "ok", "okay", "cool"],
      reply: "You're welcome! Anything else we can help with?" },
    { id: "bye", keys: ["bye", "goodbye", "see you", "later"],
      reply: "Thanks for stopping by! If you think of anything else, we're one WhatsApp message away. 👋" }
  ];


  /* ---------- question matching ----------
     Questions and keywords are both reduced to word stems and compared as whole
     tokens. That means "bookings" still finds "book", while "accountant" can no
     longer match the key "account" the way a raw substring search did. A phrase
     is strong evidence, a loose word is weaker, a near-miss spelling is weaker
     still, and a topic's "anti" list rules it out entirely. Below MIN_SCORE the
     assistant admits it does not know and offers a call, rather than guessing. */
  var MIN_SCORE = 3;
  var STOP = {};
  ("a an and are as at be been being but by can could did do does for from get got had has have how i if in is it its " +
   "just like me my need of on or our should so than that the their them then there these they this those to want was " +
   "we were what when where which who why will with would you your").split(" ").forEach(function (w) { STOP[w] = 1; });

  function norm(s) {
    return String(s || "").toLowerCase().replace(/[^a-z0-9\s'-]/g, " ").replace(/\s+/g, " ").trim();
  }

  /* Deliberately small: enough to join singular/plural and -ing/-ed, nothing more.
     Both sides go through it, so consistency matters more than linguistic purity. */
  function stem(w) {
    if (w.length < 4) return w;
    w = w.replace(/ies$/, "y").replace(/(ch|sh|ss|x|z)es$/, "$1").replace(/([^aeious])s$/, "$1");
    return w.replace(/ing$/, "").replace(/ed$/, "");
  }

  function tokens(s) {
    return norm(s).split(" ").filter(function (w) { return w && !STOP[w]; }).map(stem);
  }

  /* true when two words are one edit apart, so a typo still finds its topic */
  function near(a, b) {
    if (a === b) return true;
    if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
    var i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a.charAt(i) === b.charAt(j)) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (b.length > a.length) j++;
      else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  }

  function findTopic(text, prev) {
    var flat = norm(text), phrase = " " + flat + " ";
    var toks = tokens(text), set = {};
    toks.forEach(function (w) { set[w] = 1; });
    var scored = [];
    carriedOver = false;

    TOPICS.forEach(function (topic) {
      /* one anti word and this topic is out, however well it otherwise scores */
      if (topic.anti && topic.anti.some(function (k) { return phrase.indexOf(" " + k + " ") !== -1 || flat.indexOf(k) !== -1; })) return;

      var score = 0;
      topic.keys.forEach(function (k) {
        var words = k.split(" ");
        if (words.length > 1) {
          /* score on the words that carry meaning, so a key of pure filler
             such as "what is" cannot match every question that contains it */
          var real = words.filter(function (w) { return !STOP[w]; });
          if (!real.length) return;
          if (phrase.indexOf(" " + k + " ") !== -1) { score += 4 * real.length; return; }
          /* all the meaningful words present in any order still counts, which is
             how "answer the phone" finds "nobody answers the phone after 5pm" */
          var all = real.every(function (w) { return set[stem(w)]; });
          if (all) score += 2 * real.length;
          return;
        }
        var s = stem(k);
        if (set[s]) { score += 3; return; }
        for (var i = 0; i < toks.length; i++) {
          if (near(toks[i], s)) { score += 1.5; return; }
        }
      });

      if (score && topic.boost) score += topic.boost;
      if (score && /^tiktok/.test(topic.id) && /\btik ?tok\b/.test(phrase)) score += 6;
      /* small talk should never beat a real question in the same message */
      if (/^(greeting|thanks|bye)$/.test(topic.id)) score *= 0.5;
      scored.push({ topic: topic, score: score });
    });

    var best = null, bestScore = 0;
    scored.forEach(function (x) { if (x.score > bestScore) { best = x.topic; bestScore = x.score; } });
    if (bestScore >= MIN_SCORE) return best;

    /* Nothing matched on the message's own words. If it points back at
       something ("how does that work", "and the cheaper one?") it belongs to
       whatever was just answered. A message that does carry a real keyword,
       like "what does it cost", is a new question and never reaches here. */
    if (prev && (REFERRING.test(flat) || WANTS_MORE.test(flat))) {
      for (var i = 0; i < scored.length; i++) {
        if (scored[i].topic.id === prev) { carriedOver = true; return scored[i].topic; }
      }
    }
    return null;
  }

  function fallback(question) {
    return "That one is better answered by Promise himself than guessed at by me. <a href=\"/book\">Book a free 15 minute call</a> \u2014 pick a time and you get the link straight away. " +
      "<a class=\"vx-wa-inline\" href=\"" + waLink(WHATSAPP_GREETING + "this: " + question, true) + "\" target=\"_blank\" rel=\"noopener\">Ask on WhatsApp</a> " +
      "or email <a href=\"mailto:" + EMAIL + "\">" + EMAIL + "</a>.";
  }

  // Lock the assistant's colours so no page style, old cached stylesheet or forced dark mode can make text unreadable.
  var lock = document.createElement("style");
  lock.textContent =
    ".vx-fabs{color-scheme:light only;z-index:125}" +
    ".vx-panel{background:#fff!important;color:#0f172a!important;forced-color-adjust:none}" +
    ".vx-log{background:#f5f7fc!important}" +
    ".vx-msg.vx-bot{background:#fff!important;color:#1e2638!important;-webkit-text-fill-color:#1e2638}" +
    ".vx-msg.vx-bot b,.vx-msg.vx-bot strong{color:#0f172a!important;-webkit-text-fill-color:#0f172a}" +
    ".vx-msg.vx-bot a{color:#4f7cff!important;-webkit-text-fill-color:#4f7cff}" +
    ".vx-msg.vx-bot a.vx-wa-inline{color:#128c4b!important;-webkit-text-fill-color:#128c4b}" +
    ".vx-msg.vx-user{color:#fff!important;-webkit-text-fill-color:#fff}" +
    ".vx-form input{background:#fff!important;color:#0f172a!important;-webkit-text-fill-color:#0f172a}" +
    ".vx-form input::placeholder{color:#7c849c!important;-webkit-text-fill-color:#7c849c}" +
  document.head.appendChild(lock);

  // ===== Build the widget =====
  var root = document.createElement("div");
  root.className = "vx-fabs";
  root.innerHTML =
    '<div class="vx-panel" id="vx-panel" role="dialog" aria-modal="false" aria-labelledby="vx-title" hidden>' +
      '<div class="vx-head">' +
        '<img src="/brand/vix-icon.svg" alt="" width="36" height="36">' +
        '<div><b id="vx-title">Vix Assist Support</b><span>Instant answers · a real person follows up</span></div>' +
        '<button type="button" class="vx-close" aria-label="Close chat">&times;</button>' +
      '</div>' +
      '<div class="vx-log" aria-live="polite"></div>' +
      '<form class="vx-form">' +
        '<label class="vx-sr" for="vx-input">Type your message</label>' +
        '<input id="vx-input" type="text" autocomplete="off" maxlength="300" placeholder="Type your question…">' +
        '<button type="submit" aria-label="Send"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-2-7z"/></svg></button>' +
      '</form>' +
      '<a class="vx-wa-bar" href="' + waLink() + '" target="_blank" rel="noopener">' + WA_ICON + ' Prefer a person? Chat on WhatsApp</a>' +
    '</div>' +
    '<button type="button" class="vx-fab vx-chat-btn" aria-controls="vx-panel" aria-expanded="false" aria-label="Open chat assistant">' +
      '<svg class="vx-open-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/><path d="M8 9.5h8M8 12.5h5"/></svg>' +
      '<svg class="vx-close-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>' +
    '</button>' +
    '<a class="vx-fab vx-wa-btn" href="' + waLink() + '" target="_blank" rel="noopener" aria-label="Chat with us on WhatsApp">' + WA_ICON + '<span class="vx-tip">Chat on WhatsApp</span></a>';
  document.body.appendChild(root);

  var panel = root.querySelector(".vx-panel");
  var log = root.querySelector(".vx-log");
  var form = root.querySelector(".vx-form");
  var input = root.querySelector("#vx-input");
  var chatBtn = root.querySelector(".vx-chat-btn");
  var started = false;

  function addMessage(who, content, isHtml) {
    var msg = document.createElement("div");
    msg.className = "vx-msg vx-" + who;
    if (isHtml) msg.innerHTML = content; else msg.textContent = content;
    log.appendChild(msg);
    log.scrollTop = log.scrollHeight;
    return msg;
  }

  function botReply(html) {
    var typing = addMessage("bot", "", false);
    typing.classList.add("vx-typing");
    typing.innerHTML = "<i></i><i></i><i></i>";
    setTimeout(function () {
      typing.classList.remove("vx-typing");
      typing.innerHTML = html;
      log.scrollTop = log.scrollHeight;
    }, 550);
  }

  // AI answers (Claude, via /api/chat). Falls back to the built-in answers below if it's unavailable.
  var history = [], aiOff = false;
  function escHtml(s) { return String(s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function formatAI(text) {
    return escHtml(text)
      .replace(/\*\*(.+?)\*\*/g, "<b>$1</b>")
      .replace(/(^|[\s(])((?:https?:\/\/)?(?:www\.)?(?:vixassist\.com|design\.vixassist\.com)[^\s<)]*|support@vixassist\.com)/g, function (m, pre, link) {
        var trail = (link.match(/[.,!?;:]+$/) || [""])[0]; link = link.slice(0, link.length - trail.length);
        var href = /@/.test(link) ? "mailto:" + link : (/^https?:/.test(link) ? link : "https://" + link);
        return pre + '<a href="' + href + '"' + (/@/.test(link) ? "" : ' target="_blank" rel="noopener"') + ">" + link + "</a>" + trail;
      })
      .replace(/\n/g, "<br>");
  }
  /* ---------- following a conversation ----------
     Visitors rarely ask one self-contained question. They ask "how much?",
     then "what about the cheaper one?", then "how does that work?". Those
     follow-ups carry almost no keywords of their own, so the assistant
     remembers what it just answered and reads them against that. */
  var lastTopicId = null, carriedOver = false;

  /* a message that points back at something already said */
  var REFERRING = /\b(it|that|this|they|them|those|these|the (other|cheaper|cheapest|first|second|last|big|bigger|biggest|small|smaller|dearer|expensive) one)\b/;

  /* a message asking for more of the same */
  var WANTS_MORE = /(^|\b)(tell me more|more detail|more about|know more|go on|what else|anything else|explain|elaborate|how does (that|it|this) work|how would that work|how so|like what|for example|such as|more\?*$|and\?*$)/;

  /* the second layer: what someone asks for right after the first answer */
  var DEEPER = {
    inbox: "In practice it looks like this:<br>• Your numbers and accounts stay as they are, we connect them rather than replace them<br>• Every conversation sits in one thread per customer, so whoever picks it up can see the whole history<br>• A missed call fires the text back on its own, in your wording, within seconds<br>• Out of hours, the AI answers the questions it is confident about and books the easy ones, then hands anything else to you with a note<br>• Nothing lives on a personal phone, so when someone is off, the business does not lose the thread",
    booking: "The detail:<br>• Your opening hours, job lengths, travel gaps and days off all go in, so the only slots offered are ones you can actually do<br>• Each team member has their own calendar, and jobs route by skill or area<br>• Customers can reschedule themselves rather than phoning you<br>• You can require a deposit before a slot is held, which cuts no-shows on its own<br>• It syncs with Google or Outlook, so your personal diary still blocks out time",
    reminders: "How the sequence runs:<br>• Confirmation the moment they book<br>• A reminder the day before, and another a couple of hours ahead<br>• An on-my-way message when you set off<br>• If they do not show, a rebooking offer goes out the same day rather than a week later<br>• If they cancel, the slot is offered to your waitlist automatically<br>Every message is written with you first, in your wording, and you approve them before anything goes live.",
    loyalty: "How the points work in practice:<br>• You decide what earns points: a visit, a referral, a review, spending over an amount<br>• You decide what they are worth and what they unlock<br>• The customer sees their balance when they log in, which is what makes them come back rather than search again<br>• It runs on its own once set up, with no card to print or app to install<br>Being straight with you: this part is custom-built rather than a switch we flip, so we scope it with you before quoting it.",
    newsletter: "How we keep them worth opening:<br>• Written in your voice, about things your customers actually care about, not a template<br>• Segmented, so a first-timer and a ten-year customer do not get the same message<br>• Anyone who replies drops out of the automated run, so a real conversation is never interrupted by a mailshot<br>• Opt-outs and quiet hours handled properly<br>• You see open and reply rates each month, so it is judged on something real",
    reviews_feature: "The order matters:<br>• After the job, the customer gets one short private question first, asking how it went<br>• Happy answers are taken to a public review, with a direct link so it takes one tap<br>• Unhappy answers come to you instead, so you hear about it before Google does<br>• The ones who leave five stars are the ones asked to refer a friend<br>That single private step is the difference between collecting reviews and collecting bad ones.",
    services: "The five parts, in the order we usually build them:<br>• <b>The front door</b> first, because an unanswered message costs you today<br>• <b>Booking</b> next, so enquiries turn into something in the diary<br>• <b>Follow-through</b>: confirmations, reminders, the check-in after the job<br>• <b>Their own account</b>: rebooking, invoices, points<br>• <b>Staying in touch</b>: newsletters, campaigns, win-backs, reviews<br>You do not have to take all of it. Most people start with the first two and add the rest as they see it working.",
    pricing: "What sits behind the price:<br>• It is built, run and improved every month, not handed over and forgotten<br>• No long contract. Cancel any month and everything built stays in your account<br>• The software subscription is paid by you directly to the provider, so the account is yours, not rented from us<br>• Phone numbers, texts and ad spend are separate third-party costs, usually small<br>• Every plan starts with a free look at where you are losing customers, so you see the plan and the price before committing to anything",
    integrations: "How connections are actually made:<br>• Direct where one exists, which is the case for payments, calendars and the big social channels<br>• Through Zapier or a webhook where it does not, which covers most accounting, job management and spreadsheet tools<br>• Tested with your real data before it goes live, never assumed<br>If your tool is unusual, that is exactly the sort of thing worth checking on a call before you commit."
  };

  function topicById(id) {
    for (var i = 0; i < TOPICS.length; i++) { if (TOPICS[i].id === id) return TOPICS[i]; }
    return null;
  }

  function localAnswer(text) {
    var flat = norm(text);
    /* "tell me more" about whatever we were just discussing */
    if (lastTopicId && WANTS_MORE.test(flat) && DEEPER[lastTopicId]) return DEEPER[lastTopicId];

    var topic = findTopic(text, lastTopicId);
    if (!topic) return fallback(text);

    /* carried over from the last answer: go deeper rather than repeat it */
    if (carriedOver && DEEPER[topic.id]) return DEEPER[topic.id];

    lastTopicId = topic.id;
    return topic.reply;
  }
  function ask(text) {
    text = text.trim();
    if (!text) return;
    addMessage("user", text, false);
    if (aiOff || !window.fetch) { botReply(localAnswer(text)); return; }
    history.push({ role: "user", content: text });
    var typing = addMessage("bot", "", false);
    typing.classList.add("vx-typing");
    typing.innerHTML = "<i></i><i></i><i></i>";
    fetch("/api/chat", { method: "POST", headers: { "content-type": "application/json", "x-vix": "1" }, body: JSON.stringify({ messages: history.slice(-12) }) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, status: r.status, d: d }; }); })
      .then(function (res) {
        typing.classList.remove("vx-typing");
        if (res.ok && res.d.reply) {
          history.push({ role: "assistant", content: res.d.reply });
          typing.innerHTML = formatAI(res.d.reply);
        } else {
          if (res.status === 503) aiOff = true; // AI not set up: use built-in answers from now on
          history.pop();
          typing.innerHTML = localAnswer(text);
        }
        log.scrollTop = log.scrollHeight;
      })
      .catch(function () { typing.classList.remove("vx-typing"); history.pop(); typing.innerHTML = localAnswer(text); log.scrollTop = log.scrollHeight; });
  }


  function setOpen(open) {
    panel.hidden = !open;
    root.classList.toggle("vx-is-open", open);
    chatBtn.setAttribute("aria-expanded", String(open));
    chatBtn.setAttribute("aria-label", open ? "Close chat assistant" : "Open chat assistant");
    if (open) {
      if (!started) {
        started = true;
        addMessage("bot", "Hi! 👋 I'm the Vix Assist assistant. Ask me anything — what we build, what it costs, how long it takes, or whether it would suit your business." + (offerLive ? "<br>🎁 We're designing websites <b>free</b> until 4 Dec." : "") + "", true);
      }
      setTimeout(function () { input.focus(); }, 50);
    }
  }

  chatBtn.addEventListener("click", function () { setOpen(panel.hidden); });
  root.querySelector(".vx-close").addEventListener("click", function () { setOpen(false); chatBtn.focus(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !panel.hidden) { setOpen(false); chatBtn.focus(); }
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    ask(input.value);
    input.value = "";
  });

  // Lift the buttons above the sticky mobile "Book a call" bar when it shows.
  var mobileCta = document.querySelector(".mobile-cta");
  if (mobileCta && "MutationObserver" in window) {
    var sync = function () { root.classList.toggle("vx-raised", mobileCta.classList.contains("show")); };
    new MutationObserver(sync).observe(mobileCta, { attributes: true, attributeFilter: ["class"] });
    sync();
  }
})();
