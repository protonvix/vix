# Voiceover — "How Vix Assist works" (the whiteboard film)

Seven short lines, one a scene. Record them as **seven separate clips**, not
one take — that way each one lands exactly on its scene and nothing drifts.

A phone voice memo is good enough. Quiet room, phone about a hand's width
from your mouth, off to one side rather than straight in front (that stops
the popping on "p" and "b"). Record each line two or three times and keep
the best.

**Save them as `s1`, `s2` … `s7`** in `film-src/vo/`. Any format — `.m4a`
from a voice memo, `.wav`, `.mp3`. Then I run one command and the film
comes back with your voice on it.

**Delivery:** unhurried and level. You're explaining something to one
business owner across a table, not announcing it. Don't sell. The last line
is the only one that slows down.

---

| # | Scene is | Say this | Aim for |
|---|---|---|---|
| **s1** | 6.0s | "Every business leaks customers. The missed call. The quote nobody chased. Never heard from again." | under 5.8s |
| **s2** | 5.0s | "And almost none of them tell you. They don't complain. They just go." | under 4.8s |
| **s3** | 6.0s | "So we build one front door. Calls, WhatsApp, messages, web chat and forms, all landing in one inbox." | under 5.8s |
| **s4** | 6.0s | "Every one answered in about nine seconds. Day or night. Even when you're mid job." | under 5.8s |
| **s5** | 6.0s | "They book themselves in. Straight into your calendar, with the reminders already set." | under 5.8s |
| **s6** | 5.0s | "And then they're remembered. Month three, month six, month eleven, until they come back." | under 4.8s |
| **s7** | 6.0s | "Vix Assist. Customer support and management systems. Built by Promise." | under 5.8s |

Short beat of silence before and after each line — don't clip your own first
word. The merge trims the dead air for you.

**If a line runs long:** it gets sped up very slightly to fit, up to about
1.18x, which is still natural. Past that the merge tells you to re-record
that line rather than making you sound rushed. There is room to drop a
sentence from any line; the picture carries the rest.

---

## What happens to the clips

`audio/merge_vo.py` lays each clip at its scene's start, trims the silence at
the ends, fits it to the scene, ducks the music underneath wherever you're
speaking, and writes one mixed track. Then the film is re-rendered. The
music is original — written for this film, nothing sampled or licensed — so
there's no rights question wherever you post it.
