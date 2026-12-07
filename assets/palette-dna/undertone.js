// Palette DNA undertone (prototype). Tints a COPY of neutral ramps toward the brand ramp's hue.
// Luminance (WCAG Y) is kept per step, so contrast is unchanged; hue comes from the brand ramp at the same lightness; chroma from a
// per-hue table measured from Material 3 Tonal Spot neutrals (materialyoucolor, spec 2025).
// Never touches PALETTES or E.build. Classic script; also works under Node (module.exports).
var Undertone = (function () {
  'use strict';
  var D = Math.PI / 180;
  // [OKLCH hue deg, OKLCH chroma of M3 neutral (Subtle), of M3 neutral-variant (Noticeable)]; tones 30-90 averaged.
  var TABLE = [[5.5,0.0143,0.0231],[12.6,0.0148,0.0238],[22.1,0.0155,0.0249],[30.8,0.0163,0.0258],[39.4,0.0165,0.0269],[49.1,0.017,0.0276],[56.6,0.0172,0.0276],[62.6,0.0167,0.0276],[72.3,0.0165,0.0273],[79.8,0.016,0.0265],[89.4,0.0156,0.0258],[94.7,0.0141,0.0243],[103.9,0.0131,0.0228],[111.2,0.0117,0.0212],[120.4,0.011,0.0198],[129.3,0.0093,0.018],[139.1,0.0082,0.0167],[151.7,0.0079,0.0153],[167.3,0.0064,0.0143],[180.2,0.0058,0.0136],[195,0.0056,0.013],[210.9,0.0055,0.0123],[228.1,0.0058,0.0127],[241.4,0.0058,0.0127],[255.2,0.0061,0.0133],[268.3,0.0068,0.0133],[278.9,0.0071,0.0144],[289.9,0.0076,0.0148],[298.3,0.0085,0.0156],[305.7,0.009,0.0163],[313.6,0.0095,0.0173],[321.8,0.011,0.0184],[330.8,0.0111,0.0188],[340.4,0.012,0.0203],[348.2,0.0126,0.021],[355.8,0.0137,0.0217]];
  var OPT = { chromaFloor: 0.02, hueClamp: 15, topL: 0.97, botL: 0.15, hold: 'Y', snap: true };
  function wrap(h) { h %= 360; return h < 0 ? h + 360 : h; }
  function dh(a, b) { return ((b - a + 540) % 360) - 180; } // signed a->b
  function baseC(h, col) { // circular linear interpolation in TABLE
    h = wrap(h); var n = TABLE.length;
    for (var i = 0; i < n; i++) { var A = TABLE[i], B = TABLE[(i + 1) % n], span = wrap(B[0] - A[0]), t = wrap(h - A[0]);
      if (t <= span) return A[col] + (B[col] - A[col]) * (span ? t / span : 0); }
    return TABLE[0][col];
  }
  function hueOf(l) { return wrap(Math.atan2(l[2], l[1]) / D); }
  function chromaOf(l) { return Math.hypot(l[1], l[2]); }
  // Brand hue as a function of lightness, from steps with enough chroma; clamped near the seed hue.
  function hueAtL(brandLabs, seedLab, o) {
    var h0 = hueOf(seedLab);
    var pts = brandLabs.filter(function (l) { return chromaOf(l) >= o.chromaFloor; })
      .map(function (l) { return { L: l[0], h: hueOf(l) }; }).sort(function (a, b) { return a.L - b.L; });
    // unwrap relative to seed hue so interpolation never goes the long way round
    pts.forEach(function (p) { p.u = h0 + dh(h0, p.h); });
    return function (L) {
      var u;
      if (!pts.length) u = h0;
      else if (L <= pts[0].L) u = pts[0].u;
      else if (L >= pts[pts.length - 1].L) u = pts[pts.length - 1].u;
      else for (var i = 0; i < pts.length - 1; i++) if (L <= pts[i + 1].L) { var t = (L - pts[i].L) / ((pts[i + 1].L - pts[i].L) || 1); u = pts[i].u + (pts[i + 1].u - pts[i].u) * t; break; }
      var d = Math.max(-o.hueClamp, Math.min(o.hueClamp, u - h0));
      return wrap(h0 + d);
    };
  }
  function yLin(l) { // continuous WCAG luminance from OKLab (E.Y quantizes to 8-bit first)
    var L = l[0], a = l[1], b = l[2];
    var x = Math.pow(L + 0.3963377774 * a + 0.2158037573 * b, 3), m = Math.pow(L - 0.1055613458 * a - 0.0638541728 * b, 3), s = Math.pow(L - 0.0894841775 * a - 1.2914855480 * b, 3);
    var r = 4.0767416621 * x - 3.3077115913 * m + 0.2309699292 * s, g = -1.2684380046 * x + 2.6097574011 * m - 0.3413193965 * s, bl = -0.0041960863 * x - 0.7034186147 * m + 1.7076147010 * s;
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  }
  function taper(L, o) {
    var t = 1;
    if (L > o.topL) t = Math.max(0, (1 - L) / (1 - o.topL));
    if (L < o.botL) t = Math.min(t, Math.max(0, L / o.botL));
    return t * t * (3 - 2 * t); // smoothstep
  }
  // Snap to the 8-bit sRGB color whose luminance best matches the target, so the exported hex keeps contrast
  // exactly (8-bit rounding alone can move a ratio by about 1%). Ties go to the candidate closest in OKLab.
  function snap(l, Yt, E) {
    if (!E.inG(l[0], l[1], l[2], 'srgb')) return l;
    var c = E.hexRgb(E.hex(l[0], l[1], l[2])), best = null, cands = [];
    for (var r = -1; r <= 1; r++) for (var g = -1; g <= 1; g++) for (var b = -1; b <= 1; b++) {
      var v = [c[0] + r, c[1] + g, c[2] + b]; if (v.some(function (x) { return x < 0 || x > 255; })) continue;
      var p = E.parse('#' + v.map(function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''));
      cands.push({ p: p, e: Math.abs(E.Y(p[0], p[1], p[2]) - Yt) / (Yt + 0.05), d: E.dE(p, l) });
    }
    var near = cands.filter(function (x) { return x.d <= 0.3; }); if (!near.length) near = cands;
    near.forEach(function (x) { if (!best || x.e < best.e - 1e-9 || (Math.abs(x.e - best.e) <= 1e-9 && x.d < best.d)) best = x; });
    return best.p;
  }
  // labs: neutral ramp [[L,a,b]...]; brandLabs: brand ramp; seedLab; strength: 'off'|'subtle'|'noticeable'
  // E: Engine (for maxC); gamut: 'srgb'|'p3'
  function tint(labs, brandLabs, seedLab, strength, E, gamut, opts) {
    if (!strength || strength === 'off') return labs.map(function (l) { return l.slice(); });
    var o = {}; for (var k in OPT) o[k] = OPT[k]; for (k in (opts || {})) o[k] = opts[k];
    var col = strength === 'noticeable' ? 2 : 1, hAt = hueAtL(brandLabs, seedLab, o);
    return labs.map(function (l) {
      var L = l[0], h = hAt(L), c0 = baseC(h, col) * taper(L, o), ca = Math.cos(h * D), sa = Math.sin(h * D);
      // Cap at both the palette's gamut and sRGB: a neutral gains nothing from P3, and the CSS hex export would clip it.
      var at = function (Lx) { var c = Math.min(c0, E.maxC(Lx, h * D, gamut), E.maxC(Lx, h * D, 'srgb')); return [Lx, c * ca, c * sa]; };
      if (o.hold === 'L') return at(L);
      // Hold WCAG luminance Y, not OKLab L: adding chroma at fixed L shifts Y, and contrast is judged in Y.
      var Yt = yLin(l), lo = Math.max(0, L - 0.05), hi = Math.min(1, L + 0.05);
      for (var n = 0; n < 40; n++) { var mid = (lo + hi) / 2, p = at(mid); if (yLin(p) < Yt) lo = mid; else hi = mid; }
      var out = at((lo + hi) / 2);
      return o.snap ? snap(out, E.Y(l[0], l[1], l[2]), E) : out;
    });
  }
  return { tint: tint, baseC: baseC, hueAtL: hueAtL, TABLE: TABLE, OPT: OPT };
})();
if (typeof module !== 'undefined') module.exports = Undertone;
