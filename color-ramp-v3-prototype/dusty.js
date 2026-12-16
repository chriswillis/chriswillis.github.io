// Color Ramp v3 prototype: dusty chart colors. No DOM.
// The recipe Chris picked on 16 Dec, from OpenRouter's usage chart: mid-tone, low-chroma series on the page background,
// each hue read off one of the palette's own ramps, your color first, and a quiet neutral for "Others".
// Measured before building (project files dusty-chart/): with every series at exactly one lightness, at most 4 stay apart
// for red-green color-blind viewers, so lightness may drift +/-0.10. Six series pass on every palette tested in dark mode.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dusty = factory();
})(this, function () {
  'use strict';
  var N = 6;                       // series, plus Others
  var L_DARK = 0.72, L_LIGHT = 0.60; // OKLab lightness the series centre on
  var SPREAD = 0.10;               // how far a series may sit from that lightness
  var LEVELS = [-1, -0.5, 0, 0.5, 1];
  var C_MAX = 0.12, C_MIN = 0.06;  // the dusty band; a ramp quieter than C_MIN at that lightness is not used
  var HUE_GAP = 20;                // degrees: closer hues read as one color family, so such a pair counts as not distinct
  var OTHER_SHIFT = 0.24, OTHER_C = 0.03; // Others sits this far toward the background, nearly gray, so it recedes
  var DISTINCT = 8;                // ΔE OK x100 every pair must reach; the same bar as ChartSeq.DISTINCT in v2
  var SIMS = ['normal', 'protanopia', 'deuteranopia'];

  function chroma(l) { return Math.hypot(l[1], l[2]); }
  function hueDeg(l) { return (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360; }
  function hueGap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  // A ramp read at lightness L: straight lines between its two steps on either side (steps sorted by lightness).
  function at(labs, L) {
    var p = labs.slice().sort(function (x, y) { return x[0] - y[0]; }), i;
    if (L <= p[0][0]) return p[0];
    if (L >= p[p.length - 1][0]) return p[p.length - 1];
    for (i = 1; i < p.length; i++) if (p[i][0] >= L) {
      var f = (L - p[i - 1][0]) / Math.max(1e-9, p[i][0] - p[i - 1][0]);
      return [L, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f, p[i - 1][2] + (p[i][2] - p[i - 1][2]) * f];
    }
    return p[p.length - 1];
  }

  // E: Engine. simulate(hex, mode): PaletteBuilder.simulate (Machado 2009).
  function make(E, simulate) {
    function dress(name, L, C, h, sims) {
      var r = h * Math.PI / 180, a = C * Math.cos(r), b = C * Math.sin(r);
      while (C > 0.005 && !E.inG(L, a, b, 'srgb')) { C -= 0.005; a = C * Math.cos(r); b = C * Math.sin(r); }
      var hex = E.hex(L, a, b), painted = E.parse(hex);
      return { name: name, hex: hex, lab: painted, h: hueDeg(painted), c: chroma(painted), sim: sims.map(function (m) { return m === 'normal' ? painted : E.parse(simulate(hex, m)); }) };
    }
    function read(name, labs, L, sims, any) {
      var q = at(labs, L), c = chroma(q);
      if (!any && c < C_MIN) return null;
      return dress(name, L, Math.min(c, C_MAX), hueDeg(q), sims);
    }
    // closest a pair gets over the visions checked, and which vision; a pair under the hue gap counts as 0 (same family)
    function apart(x, y) {
      if (hueGap(x.h, y.h) < HUE_GAP && x.c >= C_MIN / 2 && y.c >= C_MIN / 2) return [0, 0];
      var d = 1e9, w = 0; for (var k = 0; k < x.sim.length; k++) { var v = E.dE(x.sim[k], y.sim[k]); if (v < d) { d = v; w = k; } }
      return [d, w];
    }
    function closest(seq) {
      var out = { d: 1e9, i: -1, j: -1, w: 0 };
      for (var i = 0; i < seq.length; i++) for (var j = i + 1; j < seq.length; j++) { var a = apart(seq[i], seq[j]); if (a[0] < out.d) out = { d: a[0], i: i, j: j, w: a[1] }; }
      return out;
    }
    function capOf(seq) { var n = 1; for (var k = 2; k <= seq.length; k++) { if (closest(seq.slice(0, k)).d >= DISTINCT) n = k; else break; } return seq.length > 1 && n < 2 ? 0 : n; }

    // o: { pal, brand: labs of the ramp shown for your color, bg: [L,a,b], dark, tritan, n }
    function plan(o) {
      var p = o.pal, n = o.n || N, sims = SIMS.concat(o.tritan ? ['tritanopia'] : []);
      var L0 = o.dark ? L_DARK : L_LIGHT, pool = [];
      Object.keys(p.ramps).forEach(function (name) {
        var labs = p.ramps[name].map(E.parse);
        LEVELS.forEach(function (f) { var c = read(name, labs, L0 + f * SPREAD, sims); if (c) pool.push(c); });
      });
      var seq = [read('yours', o.brand, L0, sims, true)];
      var dmin = function (c, S) { var d = 1e9; S.forEach(function (s) { d = Math.min(d, apart(s, c)[0]); }); return d; };
      var used = function (c, S, skip) { return S.some(function (s, j) { return j !== skip && s.name === c.name; }); };
      // farthest first from your color, one series per ramp
      while (seq.length < n) {
        var best = null, bs = -1;
        pool.forEach(function (c) { if (used(c, seq, -1)) return; var d = dmin(c, seq); if (d > bs) { bs = d; best = c; } });
        if (!best) break; seq.push(best);
      }
      // then swap any series (never yours) for any other reading while the closest pair improves
      for (var pass = 0; pass < 3; pass++) {
        var moved = false;
        for (var i = 1; i < seq.length; i++) pool.forEach(function (c) {
          if (used(c, seq, i)) return;
          var t = seq.slice(); t[i] = c; if (closest(t).d > closest(seq).d + 1e-9) { seq = t; moved = true; }
        });
        if (!moved) break;
      }
      // order farthest first again, so the first k series are as far apart as they can be for any k
      var rest = seq.slice(1), ord = [seq[0]];
      while (rest.length) { var bi = 0, bd = -1; rest.forEach(function (c, k) { var d = dmin(c, ord); if (d > bd) { bd = d; bi = k; } }); ord.push(rest.splice(bi, 1)[0]); }
      var neu = p.neutrals[p.neutral].map(E.parse), q = at(neu, L0 + (o.dark ? -OTHER_SHIFT : OTHER_SHIFT)), qc = chroma(q);
      var other = dress('others', q[0], Math.min(qc, OTHER_C), hueDeg(q), sims);
      var lc = function (c) { return Math.abs(E.apca(E.apcaY(c.lab[0], c.lab[1], c.lab[2]), E.apcaY(o.bg[0], o.bg[1], o.bg[2]))); };
      ord.forEach(function (c) { c.lc = lc(c); }); other.lc = lc(other);
      var all = ord.concat([other]), pair = closest(ord), pairAll = closest(all);
      return { seq: ord, other: other, pair: pair, pairWithOther: pairAll, cap: capOf(ord), sims: sims, distinct: DISTINCT, L0: L0 };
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

  return { make: make, sentences: sentences, N: N, DISTINCT: DISTINCT, SPREAD: SPREAD, C_MAX: C_MAX, HUE_GAP: HUE_GAP, L_DARK: L_DARK, L_LIGHT: L_LIGHT };
});
