// Color Ramp v3 prototype: "Why this ramp looks like this" (ideas 6 and 7 merged). No DOM.
// Says only what can be measured on the ramp that is shown, against the two palette ramps it was worked out between.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Why = factory();
})(this, function () {
  'use strict';
  var TOL = 0.02; // lightness (OKLab L, 0..1) within which a step counts as having its neighbors' lightness

  // yours, a, b: arrays of [L, a, b], one per step, same length (every ramp in a palette shares its steps).
  // Returns null when the ramps cannot be compared step for step.
  //   inLight: steps whose lightness lies between the two neighbors' (within TOL); n: steps;
  //   vivid: median chroma of yours over the mean chroma of the neighbors, ends left out; grade: 0 much more muted,
  //   1 more muted, 2 about as vivid, 3 more vivid.
  function measure(yours, a, b) {
    if (!yours || !a || !b || yours.length !== a.length || a.length !== b.length || yours.length < 3) return null;
    var n = yours.length, inLight = 0, off = [], r = [], ch = function (l) { return Math.hypot(l[1], l[2]); };
    for (var k = 0; k < n; k++) {
      var lo = Math.min(a[k][0], b[k][0]) - TOL, hi = Math.max(a[k][0], b[k][0]) + TOL;
      if (yours[k][0] >= lo && yours[k][0] <= hi) inLight++; else off.push(k);
      var m = (ch(a[k]) + ch(b[k])) / 2;
      if (k > 0 && k < n - 1 && m > 0.01) r.push(ch(yours[k]) / m);
    }
    r.sort(function (x, y) { return x - y; });
    var vivid = r.length ? r[r.length >> 1] : 1;
    return { n: n, inLight: inLight, off: off, vivid: vivid, grade: vivid < 0.6 ? 0 : vivid < 0.9 ? 1 : vivid <= 1.1 ? 2 : 3 };
  }

  // Plain sentences: lightness, vividness, and (only when Blend changed your color) what moved. Where the hue sits and
  // which step is yours are already said by the compass and the ramp row, so they are not repeated here.
  // o: { pal (possessive), a, b, step, exact (your color kept unchanged), hex (what it became, when not exact) }.
  function sentences(m, o) {
    var out = [], ab = o.a + ' and ' + o.b, full = o.pal + ' ' + ab + ', the two hues yours falls between';
    if (!m) return ['Your ramp is worked out between ' + o.pal + ' ' + ab + '.'];
    out.push(m.inLight === m.n ? 'Every step is as light or dark as the same step of ' + full + ', so it climbs from light to dark the way ' + o.pal + ' ramps do.'
      : m.inLight + ' of its ' + m.n + ' steps are as light or dark as the same step of ' + full + '. The other' + (m.n - m.inLight === 1 ? ' is' : 's are') + ' shifted, because the ramp bends around step ' + o.step + ' to keep your color\u2019s lightness.');
    out.push(['It is much more muted than ' + ab + ', because your color is.', 'It is more muted than ' + ab + ', because your color is.',
      'It is about as vivid as ' + ab + '.', 'It is more vivid than ' + ab + ', because your color is.'][m.grade]);
    if (!o.exact) out.push('Blend changed how vivid your color is, not how light: it became ' + o.hex + ' at step ' + o.step + '.');
    return out;
  }

  return { TOL: TOL, measure: measure, sentences: sentences };
});
