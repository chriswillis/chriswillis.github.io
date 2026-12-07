// Node checks for the consequence-diff prototype. Run from anywhere:  node color-ramp-v3-prototype/check.js
// Loads the real engine and palettes read-only, rebuilds ramps the way index.html does, and tests diffs.js.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = {}; vm.createContext(ctx);
for (const f of ['palettes', 'engine']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/palette-dna', f + '.js'), 'utf8'), ctx);
const { PALETTES, Engine: E } = ctx, R = require('./diffs.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// 1. Grade thresholds, both rules.
ok(R.grade(4.5, 75, 'wcag') === 2 && R.grade(4.4999, 99, 'wcag') === 1 && R.grade(7, 0, 'wcag') === 3, 'wcag tiers');
ok(R.grade(4.6, 74, 'both') === 1 && R.grade(4.6, -80, 'both') === 2 && R.grade(2.9, 100, 'both') === 0, 'apca gating uses |Lc|');
ok(R.edge(4.52, 80, 'wcag').tier === 2 && R.edge(5, 80, 'wcag') === null && R.edge(5, 75.5, 'both').by === 'apca', 'edge');
ok(R.sticky(2, 4.47, 80, 'wcag') === 2 && R.sticky(2, 4.40, 80, 'wcag') === 1 && R.sticky(1, 4.53, 80, 'wcag') === 1 && R.sticky(1, 4.6, 80, 'wcag') === 2, 'sticky holds only inside the band');
ok(R.sticky(3, 4.0, 80, 'wcag') === 1 && R.sticky(undefined, 4.47, 80, 'wcag') === 1, 'sticky never holds across two tiers or without history');
// 2. Diff and sentence.
const a = { 'yours|500': { g: 2, r: 4.6, lc: 76, step: '500', ramp: 'Your' }, 'yours|400': { g: 0, r: 2.9, lc: 50, step: '400', ramp: 'Your' } };
const b = { 'yours|500': { g: 1, r: 4.28, lc: 70, step: '500', ramp: 'Your' }, 'yours|400': { g: 1, r: 3.1, lc: 61, step: '400', ramp: 'Your' }, 'yours|450': { g: 1, r: 3.5, lc: 65, step: '450', ramp: 'Your' } };
const d = R.diff(a, b);
ok(d.length === 2 && d[0].key === 'yours|500' && d[0].lost, 'losses sort first; unmatched keys ignored');
const line = R.describe(d, 'white', 'wcag', '');
ok(line === 'Your 500 no longer passes AA, now 3:1 (4.28:1), and Your 400 now passes 3:1 (3.10:1) on white.', 'sentence: ' + line);
const apcaLine = R.describe([{ key: 'yours|500', ramp: 'Your', step: '500', from: 1, to: 0, r: 3.13, lc: 58, lost: true }], 'white', 'both', '');
ok(apcaLine === 'Your 500 no longer passes 3:1 (3.13:1, but Lc 58 is under 60) on white.', 'apca reason: ' + apcaLine);
ok(R.boundary([{ step: 'a', g: 3, r: 9 }, { step: 'b', g: 2, r: 4.6 }, { step: 'c', g: 1, r: 3.2 }], 2).step === 'b' && R.boundary([{ step: 'a', g: 1, r: 3 }], 2) === null, 'boundary');
ok(R.diff(null, b).length === 0 && R.describe([], 'white', 'wcag') === '', 'empty cases');

// 3. Every palette, both modes, both backgrounds: build like the page and grade.
function ramps(p, color, mode, bgKey, rule) {
  const M = E.build(p, p.neutral, p.gamut), lab = E.parse(color);
  const g = M.genAnchors([{ lab, map: M.seedMap(lab) }], { cap: mode === 'fit' });
  if (!g || !g.length) return null;
  const bg = E.parse(p.poles[bgKey]), out = {};
  const add = (id, steps, labs) => labs.forEach((l, k) => {
    const r = E.cr(E.Y(...l), E.Y(...bg)), lc = E.apca(E.apcaY(...l), E.apcaY(...bg));
    out[id + '|' + steps[k]] = { g: R.grade(r, lc, rule), r, lc, step: steps[k], ramp: id };
  });
  add('yours', g.map(x => String(x.step)), g.map(x => [x.L, x.a, x.b]));
  add('neutral', ((p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps).map(String), p.neutrals[p.neutral].map(E.parse));
  return out;
}
let built = 0, dupKeys = 0;
for (const p of PALETTES) for (const mode of ['through', 'fit']) for (const bg of ['light', 'dark']) {
  const t0 = Date.now(), o = ramps(p, '#9D58BA', mode, bg, 'both'), ms = Date.now() - t0;
  ok(o, p.id + ' builds'); if (o) built++;
  const st = ((p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps);
  if (new Set(st).size !== st.length) dupKeys++;
  if (ms > 120) console.log('slow build', p.id, mode, bg, ms + 'ms');
}
ok(dupKeys === 0, 'step names unique within each ramp (keys must be unique)');
console.log('built', built, 'of', PALETTES.length * 4, 'palette/mode/background combinations');

// 4. Jitter: drag lightness in tiny steps and count A->B->A grade flips per swatch (what hysteresis would hide).
function sweep(pid, color, bgKey, rule, steps, dL) {
  const p = PALETTES.find(x => x.id === pid), base = E.parse(color); let prev = null, flips = 0, crossings = 0, hist = {};
  for (let i = 0; i <= steps; i++) {
    const L = base[0] - (steps / 2 - i) * dL, hex = E.hex(L, base[1], base[2]);
    const o = ramps(p, hex, 'through', bgKey, rule); if (!o) continue;
    for (const k in o) { if (!k.startsWith('yours')) continue; const h = (hist[k] = hist[k] || []); if (h[h.length - 1] !== o[k].g) h.push(o[k].g); }
    if (prev) for (const k in o) if (prev[k] && prev[k].g !== o[k].g) crossings++;
    prev = o;
  }
  for (const k in hist) { const h = hist[k]; for (let i = 2; i < h.length; i++) if (h[i] === h[i - 2]) flips++; }
  // Same sweep with display hysteresis, as the page shows badges mid-drag.
  let held = {}, flipsH = 0, histH = {};
  for (let i = 0; i <= steps; i++) {
    const L = base[0] - (steps / 2 - i) * dL, o = ramps(p, E.hex(L, base[1], base[2]), 'through', bgKey, rule); if (!o) continue;
    for (const k in o) { if (!k.startsWith('yours')) continue; held[k] = R.sticky(held[k], o[k].r, o[k].lc, rule); const h = (histH[k] = histH[k] || []); if (h[h.length - 1] !== held[k]) h.push(held[k]); }
  }
  for (const k in histH) { const h = histH[k]; for (let i = 2; i < h.length; i++) if (h[i] === h[i - 2]) flipsH++; }
  return { crossings, flips, flipsH };
}
for (const [pid, c] of [['tailwind4', '#9D58BA'], ['radix', '#3E63DD'], ['flexoki', '#D0A215'], ['material3', '#6750A4']]) {
  const s = sweep(pid, c, 'light', 'wcag', 400, 0.0005);
  console.log('sweep', pid, c, 'L +/-0.1 in 0.0005 steps:', s.crossings, 'grade changes,', s.flips, 'back-and-forth flips;', s.flipsH, 'with drag hysteresis');
}
console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
