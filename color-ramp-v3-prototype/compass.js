// Color Ramp v3 prototype: hue compass model (idea 1). No DOM. Works on a built engine model M.
// Everything here is read from what the engine already computes: M.loft / M.thetaU (the authored ramps and
// their hue angles), M.gaps (gap widths), Engine.calAt (leave-one-out error by gap width), Engine.looOne +
// Engine.summarise (this palette's own factor), M.nearestOnRamp (the authored step closest to your color).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.HueCompass = factory();
})(this, function () {
  'use strict';
  var DEG = 180 / Math.PI;
  var SNAP_DEG = 5;   // offer an authored ramp when your hue is within this many degrees of it (and a quarter of the gap)
  var SEE = 2;        // OKLab dE x100: about the smallest difference most people can see (engine's own unit)

  // How this palette's hold-out errors compare with the pooled calibration (0.25 to 2.5). Slow (up to ~0.2 s), so cache it.
  function factor(E, M) {
    var rows = M.loft.map(function (r) { return E.looOne(M, r); });
    return E.summarise(rows).factor;
  }
  // The palette's own hold-out result in one pass: factor (as above) and med, the median error (OKLab dE x100) when
  // each of its ramps is hidden and worked out from its neighbors. grade(med) turns that into four plain grades.
  function fit(E, M) {
    var sm = E.summarise(M.loft.map(function (r) { return E.looOne(M, r); }));
    return { factor: sm.factor, med: sm.methods.pchip.med };
  }
  var GRADES = [1, 2, 4]; // below 1: very regular; below 2 (about the smallest visible difference): fairly regular; below 4: uneven; else irregular
  function grade(med) { return med < GRADES[0] ? 0 : med < GRADES[1] ? 1 : med < GRADES[2] ? 2 : 3; }
  // How far the nearest house color is from yours, in three plain grades: 0 hard to tell apart, 1 small but visible, 2 clearly different.
  function closeness(dE) { return dE < SEE ? 0 : dE < 5 ? 1 : 2; }

  var PAINT = typeof WeakMap === 'function' ? new WeakMap() : null; // painted (8-bit sRGB) values of each authored ramp, kept beside the engine's objects, never on them
  function painted(E, r) {
    var v = PAINT && PAINT.get(r);
    if (!v) { v = r.labs.map(function (l) { return E.parse(E.hex(l[0], l[1], l[2])); }); if (PAINT) PAINT.set(r, v); }
    return v;
  }
  function deg360(u) { return ((u * DEG) % 360 + 360) % 360; }
  function peak(r) { var best = r.labs[0], bc = -1; r.labs.forEach(function (l) { var c = Math.hypot(l[1], l[2]); if (c > bc) { bc = c; best = l; } }); return best; }
  function sep(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }

  // The ring: one entry per authored ramp, painted with its most colorful step. Most ramps sit at the engine's own
  // hue angle. The engine sets a few ramps aside (M.interior: they cross their neighbors, so it does not interpolate
  // from them); those are still authored hues, so they are on the ring too, marked interior, at the angle the engine
  // maps their most colorful step to.
  function ring(E, M) {
    var out = M.loft.map(function (r, q) { var b = peak(r); return { name: r.name, deg: deg360(M.thetaU[q]), hex: E.hex(b[0], b[1], b[2]), interior: false }; });
    (M.interior || []).forEach(function (r) {
      var b = peak(r), m = M.seedMap(b);
      if (m.neutral || m.u == null) return;
      out.push({ name: r.name, deg: deg360(m.u), hex: E.hex(b[0], b[1], b[2]), interior: true });
    });
    return out;
  }

  // Where a seed sits. f is the palette factor, or null if it is not known. rg is ring(E, M) (pass the cached one).
  // gap/near describe the two ramps the engine builds from; nearAll is the closest authored hue of any kind.
  function locate(E, M, lab, f, rg) {
    var m = M.seedMap(lab);
    if (m.neutral || m.u == null) return null;
    rg = rg || ring(E, M);
    var sg = M.seg(m.u), gap = M.gaps[sg[0]], n = M.thetaU.length;
    var qa = sg[0], qb = (sg[0] + 1) % n;
    var da = M.angDist(m.u, M.thetaU[qa]) * DEG, db = M.angDist(m.u, M.thetaU[qb]) * DEG;
    var nearQ = da <= db ? qa : qb, nearDeg = Math.min(da, db), k = f == null ? 1 : f, deg = deg360(m.u);
    var all = { name: M.loft[nearQ].name, deg: nearDeg, interior: false };
    // An interior ramp's hue drifts with lightness, so compare at your color's own lightness: take the point of
    // that ramp nearest your color and ask the engine where it sits. at[name] is that angle (used to draw it too).
    var at = {};
    rg.forEach(function (r) {
      if (!r.interior) return;
      var d = r.deg;
      try { var pm = M.seedMap(M.nearestOnRamp(r.name, lab).lab); if (!pm.neutral && pm.u != null) d = deg360(pm.u); } catch (e) {}
      at[r.name] = d;
      if (sep(d, deg) < all.deg) all = { name: r.name, deg: sep(d, deg), interior: true };
    });
    var out = {
      deg: deg,
      gap: { a: gap.a, b: gap.b, deg: gap.deg, from: deg360(M.thetaU[qa]) },
      typical: E.calAt('med', gap.deg) * k, p90: E.calAt('p90', gap.deg) * k, scaled: f != null,
      clamp: f == null ? 0 : f <= 0.2501 ? -1 : f >= 2.499 ? 1 : 0, // the engine caps the factor at 0.25 and 2.5
      near: { name: M.loft[nearQ].name, deg: nearDeg }, nearAll: all, at: at, house: null
    };
    // house: the closest authored step of all, on any ramp (loft or interior). Choosing the ramp by hue angle alone
    // offered far-off colors for 6% of seeds (review F2: Radix #FF6600 got bronze 8, not orange 9).
    // dE is measured to the hex you would actually get (8-bit sRGB), not to the authored value before clipping.
    var bestR = null, bestE = 1e9;
    // The search is over painted values too, so a p3 step is judged by the sRGB hex you would get, and its name is read
    // from the palette's own step list by position.
    var bestR = null, bestK = -1, bestE = 1e9;
    M.loft.concat(M.interior || []).forEach(function (r) { painted(E, r).forEach(function (l, k) { var e = E.dE(l, lab); if (e < bestE) { bestE = e; bestR = r; bestK = k; } }); });
    var got = painted(E, bestR)[bestK], hex = E.hex(got[0], got[1], got[2]), names = M.nearestOnRamp(bestR.name, bestR.labs[bestK]);
    out.house = { ramp: bestR.name, step: String(names.step), hex: hex, dE: bestE, same: hex === E.hex(lab[0], lab[1], lab[2]), interior: !!bestR.interior, nearestHue: bestR.name === all.name };
    return out;
  }

  // A snapped ramp is the palette's own ramp, taken as written, not regenerated: seeding the engine with an authored
  // step returns the authored ramp only about half the time (check.js section 5 measures it). Returns the ramp and
  // which step your color is, or null when color is not one of that ramp's steps (so any edit ends the snap).
  function authored(E, p, name, color) {
    var raw = p.ramps && p.ramps[name]; if (!raw) return null;
    var lab; try { lab = E.parse(color); } catch (e) { return null; }
    var want = E.hex(lab[0], lab[1], lab[2]), labs = raw.map(E.parse), anchor = -1;
    labs.forEach(function (l, k) { if (anchor < 0 && E.hex(l[0], l[1], l[2]) === want) anchor = k; });
    if (anchor < 0) return null;
    return { name: name, labs: labs, steps: p.steps.slice(0, labs.length).map(String), anchor: anchor };
  }

  // Is this color one of the palette's own steps (same 8-bit hex)? Returns authored(...) for the first ramp that has it.
  var HEXES = {};
  function match(E, p, color) {
    var lab; try { lab = E.parse(color); } catch (e) { return null; }
    var want = E.hex(lab[0], lab[1], lab[2]), idx = HEXES[p.id];
    if (!idx) { idx = HEXES[p.id] = {}; Object.keys(p.ramps || {}).forEach(function (n) { p.ramps[n].forEach(function (x, k) { var l = E.parse(x), h = E.hex(l[0], l[1], l[2]); (idx[h] = idx[h] || []).push({ ramp: n, step: String(p.steps[k]) }); }); }); }
    var hits = idx[want]; if (!hits) return null;
    var a = authored(E, p, hits[0].ramp, color);
    // a few hexes belong to two ramps (8 across the 16 palettes); the first listed is shown and the others are named
    if (a) a.also = hits.slice(1).filter(function (h) { return h.ramp !== hits[0].ramp; });
    return a;
  }

  return { SNAP_DEG: SNAP_DEG, SEE: SEE, factor: factor, ring: ring, locate: locate, authored: authored, match: match, fit: fit, grade: grade, closeness: closeness };
});
