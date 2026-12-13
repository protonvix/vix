/* The rendered-contrast measurement, shared by the tests that use it.
 *
 * It runs inside the page. The part that matters is the BACKGROUND: an
 * earlier contrast check in this repo read the element's own
 * background-color, which is transparent on almost every text element,
 * treated that as white, and so reported AA on text that could not be seen.
 * This walks up until it finds a real painted colour, composites any
 * translucency onto what is behind it, and only then compares.
 */
const MEASURE = () => {
  const parse = c => {
    const m = (c || '').match(/[\d.]+/g);
    if (!m) return null;
    return { r: +m[0], g: +m[1], b: +m[2], a: m.length > 3 ? +m[3] : 1 };
  };
  const over = (fg, bg) => ({            // composite fg (with alpha) onto bg
    r: fg.r * fg.a + bg.r * (1 - fg.a),
    g: fg.g * fg.a + bg.g * (1 - fg.a),
    b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1,
  });
  const lum = c => {
    const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
  };
  const ratio = (a, b) => {
    const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
    return (x + 0.05) / (y + 0.05);
  };

  /* The painted background behind an element: the first ancestor with a
     non-transparent background-color, with any translucent layers above it
     composited back down in order. */
  /* A gradient is painted as background-IMAGE, not background-color, so an
     element whose fill is `background:linear-gradient(...)` has a transparent
     background-color. Reading only the colour reported this repo's own dark
     primary button as white-on-white at 1:1. Taking the gradient's first
     colour stop is an approximation, but it is the difference between
     measuring the button and inventing a failure. */
  const stops = cs => {
    const g = cs.backgroundImage || '';
    if (!/gradient\(/.test(g)) return [];
    const found = g.match(/rgba?\([^)]*\)/g);
    if (!found) return [];
    return found.map(parse).filter(c => c && c.a > 0);
  };
  const gradient = cs => { const c = stops(cs); return c.length ? c[0] : null; };
  /* Text whose fill is a gradient clipped to the glyphs: `color:transparent`
     plus `background-clip:text`. The ink is the background IMAGE, and the
     element's own background is clipped to the letters, so it is not a
     backdrop for anything. Composited the naive way - transparent colour onto
     its own gradient - every such heading measures 1.00:1 against itself,
     which is an invented failure: this repo's `em` is dark gradient text on
     cream and perfectly legible. Measured here against the gradient's WORST
     stop, because across a line of text every stop paints some of the
     glyphs, so the palest one is what a reader actually has to read. */
  const clipText = cs => /text/.test(cs.webkitBackgroundClip || cs.backgroundClip || '');
  const backdrop = el => {
    const stack = [];
    for (let n = el; n; n = n.parentElement) {
      const cs2 = getComputedStyle(n);
      if (clipText(cs2)) continue;          // clipped to its own glyphs, not a backdrop
      const c = parse(cs2.backgroundColor) || null;
      const g = gradient(cs2);
      const use = (c && c.a > 0) ? c : g;
      if (!use || use.a === 0) continue;
      stack.push(use);
      if (use.a === 1) break;
    }
    let base = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = stack.length - 1; i >= 0; i--) base = over(stack[i], base);
    return base;
  };

  const out = [];
  for (const el of document.querySelectorAll('body *')) {
    const text = [...el.childNodes]
      .filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim();
    if (!text) continue;
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (parseFloat(cs.opacity) < 0.1) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 2 || box.height < 2) continue;
    /* Text revealed on scroll starts at opacity 0; that is motion, not a
       contrast fault, so it is settled before this runs and skipped if the
       element is still mid-reveal. */
    if (el.closest('.rv:not(.in)')) continue;
    /* The tagline lights its words one at a time as they cross a line on
       scroll; a word that has not been reached yet is deliberately muted,
       the same category as a section that has not revealed. The words that
       HAVE activated are measured normally, so a broken reveal still
       fails here. */
    // (word reveals are activated before measuring - see ACTIVATE below)

    const fgRaw = parse(cs.color);
    if (!fgRaw) continue;
    const bg = backdrop(el);
    const ink = clipText(cs) && fgRaw.a === 0 ? stops(cs) : [];
    let fg, r;
    if (ink.length) {
      const worst = ink.map(c => ({ c, r: ratio(c.a < 1 ? over(c, bg) : c, bg) }))
                       .sort((a, b) => a.r - b.r)[0];
      fg = worst.c; r = worst.r;
    } else {
      fg = fgRaw.a < 1 ? over(fgRaw, bg) : fgRaw;
      r = ratio(fg, bg);
    }

    const size = parseFloat(cs.fontSize);
    const weight = parseInt(cs.fontWeight, 10) || 400;
    const large = size >= 24 || (size >= 18.66 && weight >= 700);
    const need = large ? 3 : 4.5;
    if (r < need) {
      out.push({
        text: text.slice(0, 44), ratio: +r.toFixed(2), need,
        size: Math.round(size),
        color: ink.length ? `gradient stop rgb(${Math.round(fg.r)}, ${Math.round(fg.g)}, ${Math.round(fg.b)})` : cs.color,
        bg: `rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)})`,
        where: el.tagName.toLowerCase() +
               (typeof el.className === 'string' && el.className.trim()
                 ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''),
      });
    }
  }
  return out;
};

module.exports = { MEASURE };
