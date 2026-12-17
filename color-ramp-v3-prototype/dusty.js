// Color Ramp v3 prototype: chart colors. No DOM.
// Chris, 17 Dec: every chart color is an exact step of the selected palette's ramps (yours from your ramp, Others from
// its neutral), never a color mixed between steps or toned down. So Tailwind gives Tailwind steps and only PaletteDNA
// Dusty, whose ramps are dusty, gives dusty series. The steps are chosen near one middle lightness, as before.
// Order: outward from your color's hue (Chris, 17 Dec, see plan); quieter steps preferred. History: a dusty recipe (16 Dec) mixed and toned colors between steps;
// dropped the next day because its colors matched no step.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dusty = factory();
})(this, function () {
  'use strict';
  var N = 8;                       // series, plus Others (Chris, 17 Dec: 8 + Others, was 6)
  var L_DARK = 0.72, L_LIGHT = 0.60; // OKLab lightness the series centre on
  var SPREAD = 0.20;               // how far a step may sit from that lightness (exact steps need room: 0.10 gave 6 apart in 71/136 dark)
  var C_MIN = 0.06;                // a step quieter than this reads as gray, so it is not a series
  var HUE_GAP = 20;                // degrees: closer hues read as one color family, so such a pair counts as not distinct
  var OTHER_SHIFT = 0.24;           // Others sits this far toward the background, nearly gray, so it recedes
  var DISTINCT = 8;                // ΔE OK x100 every pair must reach; the same bar as ChartSeq.DISTINCT in v2
  var SIMS = ['normal', 'protanopia', 'deuteranopia'];
  // Hue families, OKLab hue in degrees: [name, centre, half-width]. Listed in the cool-first order Chris set on 17 Dec.
  var FAM = [['blue', 250, 38], ['green', 160, 38], ['purple', 305, 30], ['gold', 88, 22], ['orange', 55, 16], ['red', 22, 20]];
  var OPPOSITE = 150, L_STEP = 0.05;

  function chroma(l) { return Math.hypot(l[1], l[2]); }
  function hueDeg(l) { return (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360; }
  function hueGap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  function famOf(h) { var b = null, bd = 999; FAM.forEach(function (f) { var d = hueGap(h, f[1]); if (d <= f[2] && d < bd) { bd = d; b = f[0]; } }); return b; }
  function nearestFam(h) { return FAM.reduce(function (b, f) { return hueGap(h, f[1]) < hueGap(h, b[1]) ? f : b; })[0]; }
  // E: Engine. simulate(hex, mode): PaletteBuilder.simulate (Machado 2009).
  function make(E, simulate) {
    // A real step, painted as written: hex as authored or generated, no mixing, no chroma cap.
    function stepOf(name, hex, step, sims) {
      var l0 = E.parse(hex); hex = E.hex(l0[0], l0[1], l0[2]).toUpperCase(); var painted = E.parse(hex); // as the swatch paints it (Tailwind v4 is authored in oklch)
      return { name: name, step: String(step), hex: hex, lab: painted, h: hueDeg(painted), c: chroma(painted), sim: sims.map(function (m) { return m === 'normal' ? painted : E.parse(simulate(hex, m)); }) };
    }
    // The ramp's steps within SPREAD of lightness L (closest first); a ramp with none there is not used.
    function near(name, hexes, steps, L, sims, any, bg) {
      var lcOk = function (l) { return !bg || Math.abs(E.apca(E.apcaY(l[0], l[1], l[2]), E.apcaY(bg[0], bg[1], bg[2]))) >= 30; }; // strong enough for icons and UI
      var c = hexes.map(function (h, k) { var l = E.parse(h); return { k: k, d: Math.abs(l[0] - L), c: chroma(l), ok: lcOk(l) }; })
        .filter(function (x) { return any || (x.d <= SPREAD + 1e-9 && x.c >= C_MIN && x.ok); }).sort(function (a, b) { return a.d - b.d; });
      return (any ? c.slice(0, 1) : c).map(function (x) { return stepOf(name, hexes[x.k], steps[x.k], sims); });
    }
    // closest a pair gets over the visions checked, and which vision; a pair under the hue gap counts as 0 (same family)
    function apart(x, y) {
      if (hueGap(x.h, y.h) < HUE_GAP && x.c >= C_MIN / 2 && y.c >= C_MIN / 2) return [0, 0];
      var d = 1e9, w = 0; for (var k = 0; k < x.sim.length; k++) { var v = E.dE(x.sim[k], y.sim[k]); if (v < d) { d = v; w = k; } }
      return [d, w];
    }
    function closest(seq, cb) { // cb: lightness alone may separate one hue (the color-blind scheme)
      var out = { d: 1e9, i: -1, j: -1, w: 0 };
      for (var i = 0; i < seq.length; i++) for (var j = i + 1; j < seq.length; j++) { var a = cb ? dEw(seq[i], seq[j]) : apart(seq[i], seq[j]); if (a[0] < out.d) out = { d: a[0], i: i, j: j, w: a[1] }; }
      return out;
    }
    function dEw(x, y) { var d = 1e9, w = 0; for (var k = 0; k < x.sim.length; k++) { var v = E.dE(x.sim[k], y.sim[k]); if (v < d) { d = v; w = k; } } return [d, w]; }
    function capOf(seq, cb) { var n = 1; for (var k = 2; k <= seq.length; k++) { if (closest(seq.slice(0, k), cb).d >= DISTINCT) n = k; else break; } return seq.length > 1 && n < 2 ? 0 : n; }

    // o: { pal, brand: labs of the ramp shown for your color, bg: [L,a,b], dark, tritan, n, scheme }
    // scheme (Chris, 17 Dec): 'balanced' (default) nearest hue first, then across the wheel, alternating near and far;
    // 'analogous' outward from your hue only; 'colorblind' your color, then only blues, oranges and grays told apart by
    // lightness (Tableau's Color Blind recipe: the blue-orange axis survives red-green color blindness).
    function plan(o) {
      var p = o.pal, n = o.n || N, sims = SIMS.concat(o.tritan ? ['tritanopia'] : []);
      var L0 = o.dark ? L_DARK : L_LIGHT, pool = [];
      Object.keys(p.ramps).forEach(function (name) { pool = pool.concat(near(name, p.ramps[name], p.steps, L0, sims, false, o.bg)); });
      var bh = o.brand.map(function (l) { return E.hex(l[0], l[1], l[2]); });
      var seq = near('yours', bh, o.brandSteps || bh.map(function (x, k) { return String(k); }), L0, sims, true);
      var scheme = o.scheme === 'analogous' || o.scheme === 'colorblind' ? o.scheme : 'balanced', cb = scheme === 'colorblind';
      // colorblind: a step of the same hue counts as distinct when lightness alone keeps it the bar apart
      var sep = function (x, c) { return (cb ? dEw(x, c) : apart(x, c))[0]; };
      var dmin = function (c, S) { var d = 1e9; S.forEach(function (s) { d = Math.min(d, sep(s, c)); }); return d; };
      var used = cb ? function (c, S) { return S.some(function (s) { return s.hex === c.hex; }); } : function (c, S) { return S.some(function (s) { return s.name === c.name; }); };
      if (cb) {
        var lcOk = function (l) { return Math.abs(E.apca(E.apcaY(l[0], l[1], l[2]), E.apcaY(o.bg[0], o.bg[1], o.bg[2]))) >= 30; };
        var nst0 = (p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps;
        pool = [];
        Object.keys(p.ramps).forEach(function (name) { p.ramps[name].forEach(function (h, k) { var c = stepOf(name, h, p.steps[k], sims); var f = c.c >= C_MIN ? nearestFam(c.h) : null; if ((f === 'blue' || f === 'orange') && Math.abs(c.lab[0] - L0) <= 0.3 && lcOk(c.lab)) pool.push(c); }); });
        p.neutrals[p.neutral].forEach(function (h, k) { var c = stepOf(p.neutral, h, nst0[k], sims); if (Math.abs(c.lab[0] - L0) <= 0.25 && lcOk(c.lab)) pool.push(c); });
      }
      // Order (Chris, 17 Dec, second pass): start from your color. After yours comes the step closest to it in hue,
      // then the next closest, and so on outward, so a short chart stays in your color's neighborhood and the far
      // (complementary) hues only arrive in the last slots. Steps near the palette's own typical vividness are
      // preferred. Lightness steps a little above and
      // below the middle from slot to slot. A green color gets no red. Every series is an exact step and clears the
      // distinctness bar against every series before it.
      var y = seq[0], yf = y.c < 0.04 ? null : nearestFam(y.h), noRed = yf === 'green';
      // the palette's own vividness at this lightness (median chroma of its candidate steps), so Tailwind stays Tailwind
      // and Dusty stays dusty (Chris, 17 Dec: "I didn't mean to mimic Dusty for all palettes")
      var cs = pool.filter(function (c) { return c.c >= C_MIN; }).map(function (c) { return c.c; }).sort(function (a, b) { return a - b; });
      var ct = cs.length ? cs[cs.length >> 1] : y.c, sign = y.lab[0] >= L0 ? -1 : 1;
      // balanced: signed hue offset from yours that each slot aims for. Slot 2 is the nearest hue on either side; then
      // the far side of the wheel, then the other side of yours, so both warm and cool arrive early (no rainbow walk).
      var off = function (c) { return ((c.h - y.h + 540) % 360) - 180; }, side = 1;
      var aimAt = function (slot) { return [0, 0, 0, -side * 115, side * 70, -side * 55, 180, side * 130, -side * 85][slot]; };
      // colorblind: Tableau's Color Blind order of kinds: blue, orange, gray, gray, blue, orange (from the one after yours)
      var yk = y.c < C_MIN ? 'gray' : nearestFam(y.h) === 'orange' ? 'orange' : 'blue';
      var KINDS = yk === 'blue' ? ['orange', 'gray', 'gray', 'blue', 'orange', 'blue', 'gray'] : yk === 'orange' ? ['blue', 'gray', 'gray', 'orange', 'blue', 'orange', 'gray'] : ['blue', 'orange', 'gray', 'blue', 'orange', 'blue', 'orange'];
      var kindOf = function (c) { return c.c < C_MIN ? 'gray' : nearestFam(c.h) === 'orange' ? 'orange' : nearestFam(c.h) === 'blue' ? 'blue' : 'other'; };
      var score = function (c) {
        var prev = seq[seq.length - 1], slot = seq.length, g = hueGap(c.h, y.h), h;
        if (scheme === 'balanced') h = slot === 1 ? g : slot === 5 ? 180 - g : hueGap(off(c), aimAt(slot)); else if (cb) h = 0; else h = g;
        var s = h / 20 + Math.abs(c.c - ct) / 0.03 + Math.abs(c.lab[0] - (L0 + sign * L_STEP * (cb ? 3 : 1))) / 0.08;
        if (cb && kindOf(c) !== KINDS[slot - 1]) s += 6;
        if (hueGap(c.h, prev.h) > OPPOSITE && c.c > 0.08 && prev.c > 0.08) s += 4; // no vivid complements side by side
        return s;
      };
      while (seq.length < n) {
        var best = null, bs = 1e9;
        pool.forEach(function (c) { if (used(c, seq) || (noRed && c.c >= C_MIN && famOf(c.h) === 'red') || dmin(c, seq) < DISTINCT) return; var sc = score(c); if (sc < bs) { bs = sc; best = c; } });
        if (!best) break; seq.push(best); sign = -sign; if (seq.length === 2) side = off(best) >= 0 ? 1 : -1;
      }
      // Color-blind in a palette short of blues or oranges (Meridian): borrow from the other ramps, most distinct first
      if (cb && seq.length < n) Object.keys(p.ramps).forEach(function (name) { near(name, p.ramps[name], p.steps, L0, sims, false, o.bg).forEach(function (c) { if (!pool.some(function (q) { return q.hex === c.hex; })) pool.push(c); }); });
      // a palette that can't give them all that way (Primer, dark): fill from what is left, the most distinct first; red
      // beside a green color only if nothing else is left
      [function (fm) { return !(noRed && fm === 'red'); }, function () { return true; }].forEach(function (allow) {
        while (seq.length < n) {
          var b2 = null, d2 = -1;
          pool.forEach(function (c) { if (used(c, seq) || !allow(famOf(c.h))) return; var d = dmin(c, seq); if (d > d2) { d2 = d; b2 = c; } });
          if (!b2) break; seq.push(b2);
        }
      });
      // a palette with fewer ramps than series (Meridian has 6): a second step of a ramp already used, the most distinct
      // first; it counts as too close in hue, so the sentence says how many stay apart
      while (seq.length < n) {
        var b3 = null, d3 = -1;
        pool.forEach(function (c) { if (seq.some(function (q) { return q.hex === c.hex; })) return; var d = 1e9; seq.forEach(function (q) { d = Math.min(d, dEw(q, c)[0]); }); if (d > d3) { d3 = d; b3 = c; } });
        if (!b3) break; seq.push(b3);
      }
      var ord = seq;
      var nst = (p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps;
      // Others: a neutral step on the background's side of the series, so it recedes; of those, the one farthest from
      // every series (closest to the usual shift on a tie).
      var tgt = L0 + (o.dark ? -OTHER_SHIFT : OTHER_SHIFT), other = null, ob = -1;
      p.neutrals[p.neutral].forEach(function (h, k) {
        var l = E.parse(h); if (o.dark ? l[0] > L0 - 0.05 : l[0] < L0 + 0.05) return;
        var c = stepOf('others', h, nst[k], sims), d = dmin(c, ord), score = Math.min(d, DISTINCT * 1.5) - Math.abs(l[0] - tgt);
        if (score > ob) { ob = score; other = c; }
      });
      if (!other) other = near('others', p.neutrals[p.neutral], nst, tgt, sims, true)[0];
      var lc = function (c) { return Math.abs(E.apca(E.apcaY(c.lab[0], c.lab[1], c.lab[2]), E.apcaY(o.bg[0], o.bg[1], o.bg[2]))); };
      ord.forEach(function (c) { c.lc = lc(c); }); other.lc = lc(other);
      var all = ord.concat([other]), pair = closest(ord, cb), pairAll = closest(all, cb);
      return { scheme: scheme, seq: ord, other: other, pair: pair, pairWithOther: pairAll, cap: capOf(ord, cb), sims: sims, distinct: DISTINCT, L0: L0 };
    }
    return { plan: plan, closest: closest, apart: apart };
  }

  // Plain sentences about a plan; only what is measured.
  var VISION = { normal: 'normal vision', protanopia: 'red-blind (protan) vision', deuteranopia: 'green-blind (deutan) vision', tritanopia: 'blue-yellow (tritan) vision' };
  function sentences(r, palName) {
    var n = r.seq.length, out = [];
    if (r.cap >= n) out.push('All ' + n + ' stay apart for red-green color-blind viewers' + (r.sims.length > 3 ? ' and for blue-yellow color blindness' : '') + '.');
    else {
      var a = r.seq[r.pair.i], b = r.seq[r.pair.j], v = r.sims[r.pair.w];
      out.push((r.cap ? 'Only the first ' + r.cap + ' of these stay apart' : 'Even the first two of these do not stay apart') + ' for color-blind viewers in ' + palName + '. ' +
        (r.pair.d === 0 ? cap(nm(a)) + ' and ' + nm(b) + ' are too close in hue.' : cap(nm(a)) + ' and ' + nm(b) + ' look alike in ' + VISION[v] + '.'));
    }
    if (r.pairWithOther.d < r.distinct && (r.pairWithOther.j === n)) out.push('Others is close to ' + nm(r.seq[r.pairWithOther.i]) + '.');
    return out;
  }
  function nm(c) { return c.name === 'yours' ? 'your color' : c.name; }
  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  return { make: make, sentences: sentences, famOf: famOf, nearestFam: nearestFam, FAM: FAM, OPPOSITE: OPPOSITE, N: N, DISTINCT: DISTINCT, SPREAD: SPREAD, HUE_GAP: HUE_GAP, L_DARK: L_DARK, L_LIGHT: L_LIGHT };
});
