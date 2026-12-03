# Voiceover — "How Vix Assist works" (the whiteboard film)

Six short lines, one a scene. Record them as **six separate clips**, not
one take — that way each one lands exactly on its scene and nothing drifts.

A phone voice memo is good enough. Quiet room, phone about a hand's width
from your mouth, off to one side rather than straight in front (that stops
the popping on "p" and "b"). Record each line two or three times and keep
the best.

**Save them as `s1`, `s2` … `s6`** in `film-src/vo/`. Any format — `.m4a`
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
| **s3** | 6.0s | "So we build one front door. Every one of them lands in the same inbox." | under 5.8s |
| **s4** | 6.0s | "Every one answered in about nine seconds. Day or night. Even when you're mid job." | under 5.8s |
| **s5** | 6.0s | "They book themselves in. Straight into your calendar, with the reminders already set." | under 5.8s |
| **s6** | 5.0s | "And then they're remembered, right up until they come back." | under 4.8s |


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

---

**The outro has no voice, deliberately.** Scene 7 is the name with the work
settling around it. Nothing is said over it: no "Vix Assist", no sign-off.
Don't record a seventh line.
