// Node checks for the consequence-diff prototype, revision 2. Run:  node color-ramp-v3-prototype/check.js
// Loads the real engine and palettes read-only, rebuilds ramps the way index.html does, and tests diffs.js.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = {}; vm.createContext(ctx);
for (const f of ['palettes', 'engine']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/palette-dna', f + '.js'), 'utf8'), ctx);
const { PALETTES, Engine: E } = ctx, R = require('./diffs.js'), F = require('./apca-font-lookup.js');
let fails = 0; const ok = (c, m) => { if (!c) { fails++; console.log('FAIL', m); } };

// 1. Bands follow APCA's table and bronze gates.
ok(F(90)[4] === 16 && F(75)[4] === 18 && F(60)[4] === 24 && F(25)[4] === 777, 'font table values as published (0.1.7 G)');
ok(R.band(90).b === 3 && R.band(90).px === 16 && R.band(90).bold === 14, 'Lc 90 = body 16px, bold 14px');
ok(R.band(75).b === 3 && R.band(75).px === 18, 'Lc 75 = body from 18px (table px, no floor rule)');
ok(R.band(74.9).b === 2 && R.band(70).px === 19.5 && R.band(45).b === 2 && R.band(45).px === 42, 'Lc 45-74 = large, table px');
ok(R.band(44.9).b === 1 && R.band(30).b === 1 && R.band(29.9).b === 0, 'icons and UI from Lc 30, too faint below');
ok(R.band(106).b === 3 && R.band(106).px === 14.5 && R.BANDS.length === 4, 'black on white is body 14.5px; no Small band');
ok(R.band(-80).b === R.band(80).b, 'polarity: |Lc| used for the band');
for (let lc = 0; lc <= 108; lc += 0.5) { const b = R.band(lc), t = R.sizes(lc); if (b.b >= 2) ok(b.px === t.r400 && b.px >= 14.5 && b.px <= 42, 'band px is the table px at Lc ' + lc + ' (0-108, the reachable range on screen)'); }
ok(R.wcag(4.5) === 'AA' && R.wcag(3.2) === 'AA large' && R.wcag(2.9) === '', 'WCAG mark');

// 2. Sentences.
const d1 = R.describe({ brand: { key: 'yours|600', now: R.band(90), was: R.band(70) }, moved: { from: '600', to: '700' }, changes: [], bgName: 'white', note: '' });
ok(d1.line === 'Your color can now carry body text (16px+) on white. It moved from step 600 to 700.', 'brand first: ' + d1.line);
const d2 = R.describe({ brand: { key: 'yours|600', now: R.band(60), was: R.band(80) }, moved: null, changes: [{ key: 'yours|500', ramp: 'Your', step: '500', from: 2, to: 1, px: null, lost: true }], bgName: 'black', note: '' });
ok(d2.line === 'Your color is now large text only (24px+), was body text on black. Also: Your 500 is now icons and UI only, was large text.', 'loss wording: ' + d2.line);
const d3 = R.describe({ brand: { key: 'yours|600', now: R.band(80), was: R.band(80) }, moved: null, changes: [], bgName: 'white', note: '' });
ok(d3.line === '', 'no change gives no line');
const d4 = R.describe({ brand: { key: 'yours|500', now: R.band(80), was: R.band(80) }, moved: { from: '600', to: '500', replaced: true }, changes: [], bgName: 'white', note: '' });
ok(d4.line === 'Your new color sits at step 500.', 'typed replacement is not a move: ' + d4.line);

// 3. Every palette, both modes, both backgrounds: build like the page, measured on the painted hex.
const MC = {};
function build(p, color, mode, bgKey, pin) {
  const M = (MC[p.id] = MC[p.id] || E.build(p, p.neutral, p.gamut)), lab = E.parse(color), seed = { lab, map: M.seedMap(lab) };
  if (pin) seed.step = pin;
  const g = M.genAnchors([seed], { cap: mode === 'fit' });
  if (!g || !g.length) return null;
  const bg = E.parse(p.poles[bgKey]), cells = {};
  let anchor = null;
  g.forEach(x => { const hex = E.hex(x.L, x.a, x.b), q = E.parse(hex), lc = E.apca(E.apcaY(...q), E.apcaY(...bg)); cells[String(x.step)] = R.band(lc).b; if (x.anchor) anchor = String(x.step); });
  return { cells, anchor };
}
let built = 0, noAnchor = 0;
for (const p of PALETTES) for (const mode of ['through', 'fit']) for (const bg of ['light', 'dark']) {
  const o = build(p, '#9D58BA', mode, bg); ok(o, p.id + ' builds'); if (o) { built++; if (!o.anchor) noAnchor++; }
}
ok(noAnchor === 0, 'every build marks an anchor');
console.log('built', built, 'of', PALETTES.length * 4, 'palette/mode/background combinations');

// 4. True preview (no pin): how often your color hops step during a one-way drag. Each hop is eased in the page.
const SEEDS = ['#9D58BA', '#3E63DD', '#D0A215', '#E5484D'];
let hops = 0, drags = 0, dragsWithHop = 0, frames = 0;
for (const p of PALETTES) for (const c of SEEDS) for (const dir of [1, -1]) {
  const base = E.parse(c), start = build(p, c, 'through', 'light'); if (!start) continue;
  let last = start.anchor, h = 0, prevHex = null; drags++;
  for (let i = 0; i <= 200; i++) {
    const hex = E.hex(base[0] + dir * i * 0.0005, base[1], base[2]); if (hex === prevHex) continue; prevHex = hex;
    const o = build(p, hex, 'through', 'light'); if (!o) continue; frames++;
    if (o.anchor !== last) { h++; last = o.anchor; }
  }
  hops += h; if (h) dragsWithHop++;
}
console.log('drag sweep (true preview), 16 palettes x 4 seeds x 2 directions, L 0 to 0.1:', frames, 'frames,', hops, 'step hops,', dragsWithHop, 'of', drags, 'drags hop at least once');
console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
