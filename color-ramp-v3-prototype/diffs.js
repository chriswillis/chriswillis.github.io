// Color Ramp v3 prototype: size-band model and consequence diffs (revision 2, after the Fable review).
// Pure functions only (no DOM, no Engine). Needs fontLookupAPCA (apca-font-lookup.js), global or required.
// Loaded as a classic script in the page (window.RampDiffs) or required in Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./apca-font-lookup.js'));
  else root.RampDiffs = factory(root.fontLookupAPCA);
})(this, function (fontLookupAPCA) {
  'use strict';

  // APCA leads. A swatch's band is the kind of text it can carry on the background, with APCA's own px.
  // Sizes come from APCA's font table (fontLookupAPCA, public beta 0.1.7 G) at weight 400, and 700 for Body.
  // Mapping (chosen by Chris, 7 Dec 2026, from the re-review): Body from Lc 75 (14.5-18px), Large from Lc 45
  // (19-42px), Icons and UI only from Lc 30, too faint below. No Small band: no screen pair reaches 12-14px at 400.
  var BANDS = [
    { id: 'faint', word: 'Too faint', lower: 'too faint', short: '\u2014', use: 'borders and dividers at most, not text or icons' },
    { id: 'ui', word: 'Icons and UI only', lower: 'icons and UI only', short: 'Icons & UI', use: 'solid icons, focus rings and controls, not text' },
    { id: 'large', word: 'Large text', lower: 'large text', short: 'Large', use: 'headings and other large text' },
    { id: 'body', word: 'Body text', lower: 'body text', short: 'Body', use: 'body copy' }
  ];
  var W400 = 4, W700 = 7; // columns of fontLookupAPCA's result: index = weight / 100

  function sizes(lc) {
    var f = fontLookupAPCA(Math.abs(lc));
    var n = function (v) { v = +v; return v >= 400 ? null : v; }; // 777 and 999 are codes, not sizes
    return { r400: n(f[W400]), r700: n(f[W700]) };
  }

  // The band and APCA's smallest px at 400 (and at 700, shown on Body badges).
  function band(lc) {
    var a = Math.abs(lc), s = sizes(a);
    if (a >= 75 && s.r400 != null) return { b: 3, px: s.r400, bold: s.r700, lc: a };
    if (a >= 45 && s.r400 != null) return { b: 2, px: s.r400, bold: s.r700, lc: a };
    if (a >= 30) return { b: 1, px: null, bold: null, lc: a };
    return { b: 0, px: null, bold: null, lc: a };
  }

  // WCAG 2 stays as a small secondary mark, because audits still test it. Never applied to APCA results.
  function wcag(r) { return r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : r >= 3 ? 'AA large' : ''; }

  function word(b) { return BANDS[b].word; }
  function lower(b) { return BANDS[b].lower; }
  function fmtPx(p) { return (Math.ceil(p * 2 - 1e-9) / 2) + 'px'; } // round UP to the half px: never claim smaller text

  // prev, next: { key: { b, px, lc, step, ramp } }. Only keys present in both are compared.
  function diff(prev, next) {
    var out = [];
    if (!prev) return out;
    var order = Object.keys(next);
    order.forEach(function (k) {
      var a = prev[k], c = next[k];
      if (!a || a.b === c.b) return;
      out.push({ key: k, ramp: c.ramp, step: c.step, from: a.b, to: c.b, px: c.px, lc: c.lc, lost: c.b < a.b });
    });
    out.sort(function (x, y) { return (y.lost - x.lost) || (order.indexOf(x.key) - order.indexOf(y.key)); });
    return out;
  }

  // "can now carry body text (16px+)" / "is now large text only (24px+), was body text"
  function change(c) {
    var px = c.px != null ? ' (' + fmtPx(c.px) + '+)' : '';
    if (!c.lost) return c.to === 1 ? 'can now be used for icons and UI' : 'can now carry ' + lower(c.to) + px;
    if (c.to === 0) return 'is now too faint for text or icons, was ' + lower(c.from);
    return 'is now ' + (c.to === 1 ? 'icons and UI' : lower(c.to)) + ' only' + px + ', was ' + lower(c.from);
  }

  // The consequence line. Your color first (keyed to the brand color itself, whatever step it sits on),
  // then the step move, then up to three other steps. Returns { line, all }; all lists every other change.
  // o: { brand: { key, now, was } | null, moved: { from, to } | null, changes, bgName, note }
  function describe(o) {
    var parts = [], bg = ' on ' + o.bgName;
    if (o.brand && o.brand.was && o.brand.was.b !== o.brand.now.b) {
      var c = { from: o.brand.was.b, to: o.brand.now.b, px: o.brand.now.px, lost: o.brand.now.b < o.brand.was.b };
      parts.push('Your color ' + change(c) + bg + '.');
    }
    if (o.moved) parts.push(o.moved.replaced ? (parts.length ? 'It' : 'Your new color') + ' sits at step ' + o.moved.to + '.'
      : (parts.length ? 'It' : 'Your color') + ' moved from step ' + o.moved.from + ' to ' + o.moved.to + '.');
    var rest = o.changes.filter(function (c) { return !(o.brand && c.key === o.brand.key); });
    var phr = function (c) { return c.ramp + ' ' + c.step + ' ' + change(c); };
    if (rest.length) {
      var shown = rest.slice(0, 3).map(phr), more = rest.length > 3 ? '; and ' + (rest.length - 3) + ' more' : '';
      parts.push((parts.length ? 'Also: ' : '') + shown.join('; ') + more + (parts.length ? '' : bg) + '.');
    }
    if (o.note) parts.push(o.note);
    return { line: parts.join(' '), all: rest.map(phr) };
  }

  // Where a band starts in a ramp: the step with the lowest Lc that still reaches band b.
  function boundary(cells, b) {
    var best = null;
    cells.forEach(function (c) { if (c.band.b >= b && (!best || c.band.lc < best.band.lc)) best = c; });
    return best;
  }

  return { BANDS: BANDS, band: band, sizes: sizes, wcag: wcag, word: word, lower: lower, diff: diff, change: change, describe: describe, boundary: boundary, fmtPx: fmtPx };
});
