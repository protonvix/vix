# Film 3 — They go quiet, and nobody notices

```text
GOAL:    A service-business owner recognises his own Tuesday in the first
         fifteen seconds, and by the end understands that the money he is
         missing is money he already earned. He should feel found out, not
         sold to.

OUTPUT:  HyperFrames, 1920 x 1080, 30 fps

TIME:    130 s x 30 = 3900 frames. No music bed under the narration beyond
         a -28 LUFS room tone; the voice is the clock. Promise's recording
         (system.own.mp4) is muxed in afterwards, so every scene boundary
         here is a HOLD, not a hard cut: the audio decides the final trim.
```

## LOOK — marker on a board, and nothing else

The look is one medium with five parts. Anything that is not one of these
five does not belong in the frame.

| Part | Value |
| --- | --- |
| **board** | `#F7F5F0` flat, with a 3% fibre noise at 180 px tile. No gradient, no vignette, no drop shadow on the board itself. |
| **ink** | `#17171A`, stroke 6 px at 1080, round cap, round join. Every line, every figure, every box. |
| **accent** | `#1F5A45` (the site's brand green), stroke 7 px. **One focus per frame.** It marks the single thing the narration is naming right now and nothing else. |
| **ghost** | `#17171A` at 22% opacity. Everything that has already been explained drops to ghost so the frame never competes with itself. |
| **draw** | Nothing fades in. Every stroke arrives by `stroke-dashoffset` running to 0, 14–26 frames per element, with a 5 px leading dot at the pen position that vanishes when the stroke lands. |

**No hand.** A photographic hand holding a marker is the single clearest tell
of a cheap whiteboard film, and it costs attention on every shot to show a
wrist instead of the drawing. The leading dot does the same job in 5 px.

**No handwriting font.** The other tell. Strokes are drawn; words are *set*.

- Display: **Inter 900**, 76 px, tracking -2%.
- Label: **Inter 700**, 34 px, tracking 0.
- Body / numbers: **Inter 400**, 30 px.
- Nothing on screen is smaller than 28 px.

Text is drawn on by a 12-frame clip-path wipe left-to-right, like a marker
crossing it — never a fade, never a slide-up.

## OBJECTS — drawn so they read without a label

Each is line art with the detail that makes it the thing rather than a shape.

- **Owner**: a figure with real posture, not a stick figure. Shoulders at an
  angle, one arm occupied. Head is an oval with a jaw, not a circle.
- **Phone**: a rounded rectangle with a speaker slot, a screen inset 8 px,
  and three ring arcs at 14 / 22 / 30 px when it rings. The arcs are the only
  thing that moves while it rings.
- **Workbench + sink**: a U-bend, a tap, a spanner lying down. This is what
  makes it *his* Tuesday rather than an office stock scene.
- **Four channels**: a desk phone, a text bubble with a tail, a social glyph
  (a plain rounded square with a circle — never a real platform logo), an
  envelope. Drawn *apart*, each in its own corner of the frame, with no lines
  between them. The emptiness between them is the point.
- **The tray**: a shallow open-topped box in three-quarter view with a visible
  front lip. Not an inbox icon. Things land *in* it.
- **Quote**: a sheet of paper with four ruled lines and a signature rule at the
  bottom right, drawn at a 6° tilt so it reads as loose on a desk.
- **Calendar**: a 7-column grid, 5 rows, with the current square ringed.
- **Customer**: the same figure construction as the owner, scaled to 88%, so
  they read as the same world.

## MOTION

| Role | Curve | Duration |
| --- | --- | --- |
| stroke draw | `power1.inOut` | 14–26 f by length |
| text wipe | `power2.out` | 12 f |
| drop to ghost | `power1.out` | 10 f |
| accent arrives | `power3.out` | 8 f |
| camera push | `power2.inOut` | 40 f, max 1.18 scale |
| object settles | spring, damping 0.55 | 18 f |

One hero move per shot. Secondary moves travel 55% as far and start 150 ms
after. Nothing drifts after it lands.

## SHOTS

| # | Frames | Hero move | Viewer reads | Hands off by |
| --- | --- | --- | --- | --- |
| 1 | 0–330 | Workbench draws, then the phone rings | *20:40, Tuesday* | the ringing stopping |
| 2 | 330–560 | Ring arcs retract to nothing; one thin smoke line rises | nothing — silence is the beat | the smoke reaching the top |
| 3 | 560–900 | Customer figure walks right, out of frame, past three other doors | *they call the next name* | the empty doorway holding |
| 4 | 900–1320 | Four channels draw one at a time, far apart | the four labels | all four sitting unlinked |
| 5 | 1320–1600 | Camera pulls back to show the gaps between them | *four places. no one place* | the frame emptying |
| 6 | 1600–1980 | Quote sheet slides toward the frame edge, calendar flips 3 → 9 | *Thursday → the week after* | the sheet half off-frame |
| 7 | 1980–2340 | Tally marks chalk up, then the multiplication, then a blank box | *money you already earned* | the blank box pulsing once |
| 8 | 2340–2720 | The four channels slide together into one tray; lines draw in | *one place* | the tray full and still |
| 9 | 2720–3080 | Phone rings, stops — and a text bubble leaves it by itself | *seconds, any hour* | the bubble reaching the customer |
| 10 | 3080–3400 | A hand-free flag plants on the quote sheet; it slides back on | *chased, not nagged* | the sheet square on the desk |
| 11 | 3400–3900 | Customer leaves with a tick, calendar runs, an arc curls back and brings them in — and a second figure follows | *the cheapest customers you will ever get* | hold on both figures |

## BANNED

Everything in the skill's default list, and specifically for this film:

- a photographic hand holding a marker, or any hand;
- a handwriting or "marker" typeface;
- stick figures — circle head, straight-line limbs, no posture;
- real platform logos (WhatsApp, Facebook, TikTok) — the glyphs are generic;
- a dark board, a grey board, or any board that is not warm white;
- more than one accent-green element on screen at once;
- an invented number anywhere: every figure on screen is a blank the owner
  fills in. The tally marks are marks, not a count we are claiming;
- speed-up / time-lapse drawing, which is the cheap way to fit a long script;
- the Vix logo anywhere before the final frame, and not there either unless
  asked for.

## QA — frames to check and what each must show

| Frame | Must show |
| --- | --- |
| 120 | Workbench readable as a sink job, not an office desk |
| 420 | The phone dark and silent. No arcs. |
| 1100 | Exactly four channels, no connecting lines, real space between them |
| 1500 | Nothing green except the one element being named |
| 2200 | A blank box where a number would be — never a number |
| 2500 | One tray, four lines into it, the channels no longer separate |
| 2900 | A bubble in flight between phone and customer |
| 3850 | Two customer figures, the second clearly arriving because of the first |
| any | No hand. No handwriting font. No element under 28 px. |
```
