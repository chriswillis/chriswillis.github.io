// Node checks for the consequence-diff prototype, revision 2. Run:  node color-ramp-v3-prototype/check.js
// Loads the real engine and palettes read-only, rebuilds ramps the way index.html does, and tests diffs.js.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ctx = {}; vm.createContext(ctx);
for (const f of ['palettes', 'engine']) vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/palette-dna', f + '.js'), 'utf8'), ctx);
// PaletteDNA Dusty (palettes-original.js) joins the list as the page loads it; the 16 palettes from palettes.js must come through untouched.
const BEFORE16 = JSON.stringify(ctx.PALETTES);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'palettes-original.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, 'palettes-original.js'), 'utf8'), ctx); // loading twice must not add it twice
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
// The house color: the closest authored step of all (review F2), always one of the palette's own, so using it shows that
// palette's ramp hex for hex. The brute-force comparison is on painted hexes; p3 palettes get a little slack for clipping.
function house(p, M, lab, o, rg, tag) {
  const hs = o.house; snaps++;
  ok(hs && /^#[0-9A-F]{6}$/.test(hs.hex) && C.closeness(hs.dE) >= 0, p.id + ' names a house color at ' + tag);
  let best = 1e9; for (const n of Object.keys(p.ramps)) for (const x of p.ramps[n]) best = Math.min(best, E.dE(E.parse(E.hex(...E.parse(x))), lab));
  ok(hs.dE <= best + (p.gamut === 'p3' ? 1.5 : 0.05), p.id + ' house color is the closest authored step at ' + tag + ' (' + hs.dE.toFixed(2) + ' vs ' + best.toFixed(2) + ')');
  const a = C.match(E, p, hs.hex), want = a ? p.ramps[a.name].map(x => E.hex(...E.parse(x))) : [];
  ok(a && a.labs.every((l, i) => E.hex(...l) === want[i]) && E.hex(...a.labs[a.anchor]) === hs.hex, p.id + ' using the house color shows an authored ramp, hex for hex, at ' + tag);
  if (a && a.name !== hs.ramp) dup++;
  ok(C.match(E, p, E.hex(lab[0], lab[1], lab[2])) === null || hs.same, p.id + ' a color that is not a house color is not treated as one');
}
// 5. Hue compass (compass.js): gaps close the circle, factors stay in the engine's range, snap is a nearby authored step.
const C = require('./compass.js');
let dup = 0, own = 0; const fits = [], shared = new Set(); let located = 0, snaps = 0, tF = 0, regen = 0, regenBad = 0, interiorSeen = 0;
for (const p of PALETTES) {
  const M = MC[p.id], t0 = Date.now(), f = C.factor(E, M); tF = Math.max(tF, Date.now() - t0);
  ok(Math.abs(M.gaps.reduce((a, g) => a + g.deg, 0) - 360) < 0.01, p.id + ' gaps sum to 360');
  ok(f >= 0.25 && f <= 2.5, p.id + ' factor in range');
  const rg = C.ring(E, M), ft = C.fit(E, M);
  ok(Math.abs(ft.factor - f) < 1e-9 && ft.med > 0 && C.grade(ft.med) >= 0 && C.grade(ft.med) <= 3, p.id + ' fit'); fits.push(p.id + ' ' + ft.med.toFixed(2) + ' g' + C.grade(ft.med));
  for (const n of Object.keys(p.ramps)) p.ramps[n].forEach(x => { const a = C.match(E, p, x); if (a && a.also.length) shared.add(p.id + ' ' + E.hex(...E.parse(x)) + ' ' + a.name + '+' + a.also.map(y => y.ramp).join('+')); });
  ok(rg.length === Object.keys(p.ramps).length && rg.filter(r => r.interior).length === M.interior.length, p.id + ' ring has one dot per authored ramp, interior ones included');
  // every step of an interior ramp is recognised as that ramp (within 1 degree) unless a ramp the engine builds from is nearer
  for (const r of M.interior) for (const l of r.labs) { const o = C.locate(E, M, l, f, rg); if (!o) continue; interiorSeen++; ok(o.nearAll.name === r.name ? o.nearAll.deg < 1 : !o.nearAll.interior && o.nearAll.deg < 1.5, p.id + ' ' + r.name + ' step sits on its own hue'); }
  // every authored step is recognised as one of the palette's own colors, and the ramp returned contains it
  for (const n of Object.keys(p.ramps)) p.ramps[n].forEach(x => { const a = C.match(E, p, x); own++; ok(a && E.hex(...a.labs[a.anchor]) === E.hex(...E.parse(x)), p.id + ' ' + n + ' step is matched'); });
  // why a snap takes the ramp as written: seeding the engine with an authored step does not reliably return the authored ramp
  for (const r of M.loft) for (const l of r.labs) { const g = M.genAnchors([{ lab: l, map: M.seedMap(l) }], { cap: false }); regen++; if (!g || g.length !== r.labs.length || g.some((x, i) => E.hex(x.L, x.a, x.b) !== E.hex(...r.labs[i]))) regenBad++; }
  for (let h = 0; h < 360; h += 3) {
    const a = h * Math.PI / 180, cc = Math.min(0.13, E.maxC(0.6, a, 'srgb') * 0.9), lab = E.parse(E.hex(0.6, cc * Math.cos(a), cc * Math.sin(a)));
    const o = C.locate(E, M, lab, f, rg); ok(o, p.id + ' locates hue ' + h); if (!o) continue; located++;
    ok(o.typical > 0 && o.p90 >= o.typical && o.near.deg <= o.gap.deg / 2 + 0.01 && (o.near.name === o.gap.a || o.near.name === o.gap.b), p.id + ' compass numbers consistent at hue ' + h);
    ok(o.nearAll.deg <= o.near.deg + 1e-9, p.id + ' nearest authored hue is never farther than the nearest building hue');
    house(p, M, lab, o, rg, h);
  }
}
for (const p of PALETTES) { const M = MC[p.id], rg = C.ring(E, M); for (const L of [0.3, 0.45, 0.75, 0.9]) for (const cf of [0.35, 0.95]) for (let h = 0; h < 360; h += 9) { const a = h * Math.PI / 180, cc = E.maxC(L, a, 'srgb') * cf, lab = E.parse(E.hex(L, cc * Math.cos(a), cc * Math.sin(a))), o = C.locate(E, M, lab, 1, rg); if (o) house(p, M, lab, o, rg, 'L' + L + ' c' + cf + ' h' + h); } }
for (const [id, c, want] of [['radix', '#FF6600', 'orange 9'], ['radix', '#FFC72C', 'amber 9'], ['material2', '#422616', 'brown 900']]) { const p = PALETTES.find(x => x.id === id), o = C.locate(E, MC[id], E.parse(c), 1); ok(o && o.house.ramp + ' ' + o.house.step === want, id + ' ' + c + ' is offered ' + want + ' (got ' + (o && o.house.ramp + ' ' + o.house.step) + ')'); }
ok(C.locate(E, MC[PALETTES[0].id], E.parse('#808080'), 1) === null, 'gray has no place on the compass');
ok(C.authored(E, PALETTES[0], 'no-such-ramp', '#9D58BA') === null, 'unknown ramp name is not a snap');
console.log('compass:', located, 'hues located;', snaps, 'house colors checked (closest authored step, and its ramp is shown hex for hex);', interiorSeen, 'interior-ramp steps checked; slowest palette factor', tF + 'ms');
console.log('own colors:', own, 'authored steps matched;', dup, 'house colors sit on a hex shared by two ramps (first ramp wins)');
console.log('palette fit (hold-out median dE, grade 0 very regular .. 3 irregular):', fits.join('; '));
console.log('hexes shared by two ramps:', shared.size, [...shared].join('; '));
console.log('engine regeneration from an authored step differs from the authored ramp in', regenBad, 'of', regen, 'cases (so a snap uses the ramp as written)');
// 6. Palette shuffle (dialects.js): every row is the ramp the page shows for that palette, and Next visits each once.
const D = require('./dialects.js'), model = p => MC[p.id];
let drow = 0, dbad = 0, down = 0, tD = 0;
const MUTED = ['#808080', '#0B0B0B', '#6B7280', '#111827', '#24292F'];
// a few authored steps too, so rows that show a palette's own ramp are covered
const OWNS = [PALETTES[0].ramps[Object.keys(PALETTES[0].ramps)[3]][5], PALETTES[5].ramps[Object.keys(PALETTES[5].ramps)[1]][2]];
for (const c of SEEDS.concat(MUTED, OWNS)) for (const mode of ['through', 'fit']) for (const bg of ['light', 'dark']) {
  const t0 = Date.now(), rows = D.rows(E, PALETTES, model, R.band, c, mode, bg, p => C.match(E, p, c)); tD = Math.max(tD, Date.now() - t0);
  ok(rows.length === PALETTES.length && rows.every((r, i) => r.id === PALETTES[i].id), 'one row per palette, in menu order');
  rows.forEach((r, i) => {
    const p = PALETTES[i], a = C.match(E, p, c), o = a ? null : build(p, c, mode, bg); drow++;
    if (a) {
      down++;
      ok(r.ok && r.own === a.name && r.n === a.labs.length && r.step === a.steps[a.anchor] && r.steps.every((s, k) => s.hex === E.hex(...a.labs[k]).toUpperCase()), r.id + ' row is the palette\'s own ramp, hex for hex, for ' + c);
      ok(r.exact, r.id + ' own row holds the color itself');
    } else if (!r.ok) { dbad++; ok(!o || !o.anchor, r.id + ' row is off only when the page cannot build ' + c); return; }
    else ok(o && o.anchor === r.step && r.steps.every(s => o.cells[s.step] === s.b), r.id + ' row matches the page build for ' + c + ' ' + mode + ' ' + bg);
    ok(r.body === r.steps.filter(s => s.b >= 3).length && r.n === r.steps.length && r.steps[r.anchor].hex === r.hex, r.id + ' row counts');
    ok(D.where(r).endsWith('step ' + r.step + ', the ' + D.ordinal(r.anchor + 1) + ' of ' + r.n), r.id + ' row says the step name and its position: ' + D.where(r));
    ok(D.where(r).length > 0 && D.carries(r).length > 0 && !/undefined|NaN/.test(D.summary(r)), 'row text reads');
  });
  const good = rows.filter(r => r.ok).map(r => r.id);
  if (good.length > 1) { const nx = D.next(rows, good[0], 1), ps = D.passed(rows, good[0], nx, 1), i0 = rows.findIndex(r => r.id === good[0]), i1 = rows.findIndex(r => r.id === nx); ok(i1 < i0 || ps.length === i1 - i0 - 1, 'passed lists exactly the palettes stepped over'); }
  if (good.length) {
    for (const dir of [1, -1]) { let id = good[0]; const seen = []; for (let k = 0; k < good.length; k++) { id = D.next(rows, id, dir); seen.push(id); } ok(new Set(seen).size === good.length && id === good[0], 'Next visits every buildable palette once and returns (' + dir + ')'); }
    ok(good.includes(D.next(rows, 'not-a-palette', 1)), 'Next from an unknown palette lands on a buildable one');
  } else ok(D.next(rows, PALETTES[0].id, 1) === null, 'Next is null when nothing builds');
}
ok(['1st','2nd','3rd','4th','11th','12th','13th','16th','21st'].join() === [1,2,3,4,11,12,13,16,21].map(D.ordinal).join(), 'ordinals');
console.log('shuffle:', drow, 'rows checked;', down, 'show a palette\'s own ramp;', dbad, 'cannot build (muted seeds); slowest full pass', tD + 'ms');
// 7. Why this ramp (why.js): the sentences say only what is measured on the ramp against its two neighbor ramps.
const W = require('./why.js');
let wy = 0, wAll = 0; const wg = [0, 0, 0, 0];
for (const p of PALETTES) { const M = MC[p.id], rg = C.ring(E, M);
  for (const c of SEEDS.concat(['#7B2D8A', '#2F6F4F', '#C9A0DC'])) for (const mode of ['through', 'fit']) {
    const lab = E.parse(c), g = M.genAnchors([{ lab, map: M.seedMap(lab) }], { cap: mode === 'fit' }), o = C.locate(E, M, lab, 1, rg); if (!g || !o) continue;
    ok(g.length === p.steps.length && g.every((x, k) => String(x.step) === String(p.steps[k])), p.id + ' worked-out ramp has the palette\'s own steps');
    const A = p.ramps[o.gap.a].map(E.parse), B = p.ramps[o.gap.b].map(E.parse), yours = g.map(x => [x.L, x.a, x.b]), m = W.measure(yours, A, B); wy++;
    ok(m && m.n === g.length && m.inLight + m.off.length === m.n && m.vivid > 0 && m.grade >= 0 && m.grade <= 3, p.id + ' ' + c + ' measures');
    // recount lightness independently
    let cnt = 0; yours.forEach((l, k) => { if (l[0] >= Math.min(A[k][0], B[k][0]) - W.TOL && l[0] <= Math.max(A[k][0], B[k][0]) + W.TOL) cnt++; }); ok(cnt === m.inLight, 'lightness count');
    if (m.inLight === m.n) wAll++; wg[m.grade]++;
    const k = g.findIndex(x => x.anchor), ah = E.hex(g[k].L, g[k].a, g[k].b), ex = ah === E.hex(...lab);
    const ss = W.sentences(m, { pal: 'X\u2019s', a: o.gap.a, b: o.gap.b, step: String(g[k].step), exact: ex, hex: ah });
    ok(ss.length === (ex ? 2 : 3) && ss.every(t => t.length > 10 && !/undefined|NaN/.test(t)) && (m.inLight === m.n) === /^Every step/.test(ss[0]) && (ex || /Blend changed how vivid/.test(ss[2])), p.id + ' ' + c + ' sentences agree with the numbers');
    // Blend changes vividness, not lightness: the claim in the third sentence
    if (!ex) ok(Math.abs(g[k].L - lab[0]) < 0.005, p.id + ' ' + c + ' a blended color keeps its lightness');
  } }
ok(W.measure([[1, 0, 0]], [[1, 0, 0]], [[1, 0, 0]]) === null && W.measure(null) === null, 'unmeasurable ramps give null');
console.log('why:', wy, 'ramps measured;', wAll, 'have every step inside their neighbors\' lightness; vividness grades (much more muted, more muted, about as vivid, more vivid):', wg.join(', '));
// 8. Chart colors (dusty.js): Du.N series and Others, all exact palette steps, checked here without dusty.js's own helpers.
vm.runInContext(fs.readFileSync(path.join(ROOT, 'assets/palette-dna', 'builder.js'), 'utf8') + '\n;this.PaletteBuilder=PaletteBuilder;', ctx);
const Du = require('./dusty.js'), DU = Du.make(E, ctx.PaletteBuilder.simulate);
const VIS = ['normal', 'protanopia', 'deuteranopia', 'tritanopia'], hg = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
const lchOf = hex => { const l = E.parse(hex); return [l[0], Math.hypot(l[1], l[2]), (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360]; };
let dchr = 0, downFam = 0, dopp = 0, dlead = [0, 0], dred = [0, 0], dn = 0, dfull = { dark: 0, light: 0 }, dtot = { dark: 0, light: 0 }, dtriDown = 0, dfaint = 0, dothClose = 0, tDu = 0;
for (const p of PALETTES) { const M = MC[p.id] || (MC[p.id] = E.build(p, p.neutral, p.gamut));
  for (const c of SEEDS) for (const mode of ['through', 'fit']) { const lab = E.parse(c), g = M.genAnchors([{ lab, map: M.seedMap(lab) }], { cap: mode === 'fit' }); if (!g || !g.length) continue;
    for (const bgKey of ['light', 'dark']) { const dark = bgKey === 'dark', bg = E.parse(p.poles[bgKey]), base = { pal: p, brand: g.map(x => [x.L, x.a, x.b]), bg, dark };
      base.brandSteps = g.map(x => String(x.step)); const t0 = Date.now(), r = DU.plan(base), rt = DU.plan(Object.assign({ tritan: true }, base)); tDu = Math.max(tDu, (Date.now() - t0) / 2); dn++;
      const tag = p.id + ' ' + c + ' ' + mode + ' ' + bgKey, L0 = dark ? Du.L_DARK : Du.L_LIGHT;
      ok(r.seq.length === Du.N && r.seq[0].name === 'yours' && new Set(r.seq.map(x => x.hex)).size === Du.N && (Object.keys(p.ramps).length < Du.N || new Set(r.seq.map(x => x.name)).size === Du.N), tag + ': ' + Du.N + ' series, yours first, one per ramp where the palette has enough ramps');
      // Chris, 17 Dec: every chart color is an exact step of the palette's ramps, near the middle lightness.
      r.seq.slice(1).forEach(x => { const q = lchOf(x.hex), k = p.steps.map(String).indexOf(x.step); ok(p.ramps[x.name] && k >= 0 && E.hex(...E.parse(p.ramps[x.name][k])).toUpperCase() === x.hex && Math.abs(q[0] - L0) <= Du.SPREAD + 0.01, tag + ' ' + x.name + ' ' + x.step + ' ' + x.hex + ' is that exact step, near L ' + L0); });
      // Ordering rules (Chris, 17 Dec): a green color gets no red; the series after yours start from your color's hue and
      // move outward (counted: slot 2 is the closest hue to yours of all five, and the mean hue gap of slot 2).
      { const fams = r.seq.map(x => Du.famOf(lchOf(x.hex)[2])), yl = lchOf(r.seq[0].hex), yfam = yl[1] < 0.04 ? null : Du.nearestFam(yl[2]);
        if (yfam === 'green') { const ri = fams.indexOf('red', 1); if (ri > 0) downFam++; }
        const gaps = r.seq.slice(1).map(x => hg(lchOf(x.hex)[2], yl[2]));
        if (gaps.length) { dlead[gaps[0] <= Math.min(...gaps) + 1e-9 ? 1 : 0]++; dred[0] += gaps[0]; dred[1]++; }
        for (let i = 1; i < r.seq.length; i++) { const a = lchOf(r.seq[i - 1].hex), b = lchOf(r.seq[i].hex); if (a[1] > 0.1 && b[1] > 0.1 && hg(a[2], b[2]) > Du.OPPOSITE) dopp++; }
        dchr += r.seq.slice(1).reduce((t, x) => t + lchOf(x.hex)[1], 0) / Math.max(1, r.seq.length - 1); }
      { const y = r.seq[0], k = base.brandSteps.indexOf(y.step); ok(k >= 0 && E.hex(...base.brand[k]).toUpperCase() === y.hex, tag + ': yours is an exact step of your ramp'); }
      { const ns = (p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps, k = ns.map(String).indexOf(r.other.step); ok(k >= 0 && E.hex(...E.parse(p.neutrals[p.neutral][k])).toUpperCase() === r.other.hex, tag + ': Others is an exact neutral step'); }
      // recount the closest pair from the hexes, with the simulation, independently
      const sims = r.seq.map(x => VIS.slice(0, 3).map(v => E.parse(v === 'normal' ? x.hex : ctx.PaletteBuilder.simulate(x.hex, v))));
      let cap = 1; for (let n = 2; n <= Du.N; n++) { let d = 1e9; for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = lchOf(r.seq[i].hex), b = lchOf(r.seq[j].hex); d = Math.min(d, hg(a[2], b[2]) < Du.HUE_GAP && a[1] >= 0.03 && b[1] >= 0.03 ? 0 : Math.min(...[0, 1, 2].map(k => E.dE(sims[i][k], sims[j][k])))); } if (d >= Du.DISTINCT) cap = n; else break; }
      ok(cap === Math.max(r.cap, 1), tag + ': series that stay apart, recounted ' + cap + ' vs ' + r.cap);
      dtot[bgKey]++; if (r.cap >= Du.N) dfull[bgKey]++; if (rt.cap < r.cap) dtriDown++;
      if (r.seq.some(x => x.lc < 30)) dfaint++;
      if (r.pairWithOther.d < Du.DISTINCT && r.pairWithOther.j === Du.N) dothClose++;
      const ss = Du.sentences(r, p.name).concat(Du.sentences(rt, p.name));
      ok(ss.length && ss.every(t => t.length > 10 && !/undefined|NaN/.test(t)) && (r.cap >= Du.N) === new RegExp('^All ' + Du.N).test(Du.sentences(r, p.name)[0]), tag + ': sentences agree with the count');
    } } }
// Scheme buttons (Chris, 17 Dec): Analogous and Color-blind. Same exactness; Color-blind may use one ramp twice and the
// palette's grays, told apart by lightness alone (dE over normal, protan, deutan, no hue rule).
const sch = { analogous: { n: 0, six: 0, gap: 0, borrow: 0 }, colorblind: { n: 0, six: 0, gap: 0, borrow: 0 } };
for (const p of PALETTES) { const M = MC[p.id];
  for (const c of SEEDS) { const lab = E.parse(c), g = M.genAnchors([{ lab, map: M.seedMap(lab) }], { cap: false }); if (!g || !g.length) continue;
    for (const bgKey of ['light', 'dark']) { const dark = bgKey === 'dark', base = { pal: p, brand: g.map(x => [x.L, x.a, x.b]), brandSteps: g.map(x => String(x.step)), bg: E.parse(p.poles[bgKey]), dark };
      for (const k of Object.keys(sch)) { const r = DU.plan(Object.assign({ scheme: k }, base)), tag = p.id + ' ' + c + ' ' + bgKey + ' ' + k, cb = k === 'colorblind';
        ok(r.scheme === k && r.seq.length === Du.N && r.seq[0].name === 'yours' && new Set(r.seq.map(x => x.hex)).size === Du.N, tag + ': ' + Du.N + ' different series, yours first');
        const ns = (p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps;
        r.seq.slice(1).forEach(x => { const inRamp = p.ramps[x.name] && p.steps.map(String).indexOf(x.step) >= 0 && E.hex(...E.parse(p.ramps[x.name][p.steps.map(String).indexOf(x.step)])).toUpperCase() === x.hex;
          const inN = cb && x.name === p.neutral && ns.map(String).indexOf(x.step) >= 0 && E.hex(...E.parse(p.neutrals[p.neutral][ns.map(String).indexOf(x.step)])).toUpperCase() === x.hex;
          ok(inRamp || inN, tag + ' ' + x.name + ' ' + x.step + ' is an exact step');
          if (cb && x.c >= 0.06 && !['blue', 'orange'].includes(Du.nearestFam(lchOf(x.hex)[2]))) sch[k].borrow++; });
        sch[k].n++; if (r.cap >= Du.N) sch[k].six++; sch[k].gap += hg(lchOf(r.seq[1].hex)[2], lchOf(r.seq[0].hex)[2]); } } } }
console.log('chart schemes:', Object.entries(sch).map(([k, v]) => k + ' all ' + Du.N + ' apart ' + v.six + '/' + v.n + ', yours to slot 2 ' + (v.gap / v.n).toFixed(0) + ' deg' + (v.borrow ? ', series borrowed from other hues ' + v.borrow : '')).join('; '));
ok(tDu < 400, 'a chart plan takes under 400ms (slowest ' + tDu + 'ms)');
console.log('chart colors:', dn, 'plans; all', Du.N, 'stay apart in', dfull.dark + '/' + dtot.dark, 'dark and', dfull.light + '/' + dtot.light, 'light; blue-yellow check lowers the count in', dtriDown, '; a series under Lc 30 in', dfaint, '; Others too close to a series in', dothClose, '; vivid opposites side by side', dopp, '; slot 2 is the closest hue to yours in', dlead[1] + '/' + (dlead[0] + dlead[1]), '; mean hue gap yours to slot 2', (dred[0] / Math.max(1, dred[1])).toFixed(0) + ' deg', '; mean chroma of series after yours', (dchr / Math.max(1, dn)).toFixed(3), '; green color with a red (forced)', downFam, '; slowest', tDu + 'ms');
// 9. PaletteDNA Dusty itself.
{ const P = PALETTES.find(p => p.id === 'dna-dusty'), HCq = require('./compass.js');
  ok(PALETTES.length === 17 && PALETTES[16] === P && JSON.stringify(PALETTES.slice(0, 16)) === BEFORE16, 'Dusty is added once, last, and the 16 others are unchanged');
  const names = Object.keys(P.ramps), lch = h => { const l = E.parse(h); return [l[0], Math.hypot(l[1], l[2]), (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360]; };
  ok(names.length === 12 && P.steps.length === 11 && names.every(n => P.ramps[n].length === 11 && P.ramps[n].every(h => /^#[0-9A-F]{6}$/.test(h))), 'Dusty: 12 ramps of 11 hex steps');
  P.steps.forEach((st, k) => { const Ls = names.map(n => lch(P.ramps[n][k])[0]); ok(Math.max(...Ls) - Math.min(...Ls) < 0.012, 'Dusty step ' + st + ' has one lightness across ramps'); });
  ok(names.every(n => P.ramps[n].every(h => lch(h)[1] <= 0.125)), 'Dusty ramps stay at or under chroma 0.12');
  const hs = names.map(n => lch(P.ramps[n][5])[2]).sort((a, b) => a - b); ok(hs.every((h, i) => ((hs[(i + 1) % hs.length] - h + 360) % 360 || 360) >= 21), 'Dusty hues at least 22 degrees apart (step 500, after rounding)');
  ok(['red', 'green', 'yellow'].every(k => !names.some(n => P.ramps[n].some(h => P.status[k].includes(h)))) && ['red', 'green', 'yellow'].every(k => P.status[k] && P.status[k].length === 11), 'status colors are kept out of the ramps');
  const Yh = h => { const l = E.parse(h); return E.apcaY(l[0], l[1], l[2]); }, lcq = (t, b) => Math.abs(E.apca(Yh(t), Yh(b))), si = st => P.steps.indexOf(P.text[st]);
  ok(names.every(n => lcq(P.ramps[n][si('light')], P.poles.light) >= 75 && lcq(P.ramps[n][si('dark')], P.poles.dark) >= 75), 'Dusty text steps carry body text (Lc 75+) on every ramp, both backgrounds');
  const fq = HCq.fit(E, MC['dna-dusty']); ok(fq.med < 0.5, 'Dusty is very regular to the engine (hold-out median ' + fq.med.toFixed(2) + ')');
  const withStatus = JSON.parse(JSON.stringify(P)); Object.assign(withStatus.ramps, P.status);
  const blendPeak = pp => { const M = E.build(pp, pp.neutral, pp.gamut), lab = E.parse('#E5484D'), g = M.genAnchors([{ lab, map: M.seedMap(lab) }], { cap: true }); return Math.max(...g.map(x => Math.hypot(x.a, x.b))); };
  const bp = blendPeak(P); ok(bp <= 0.125, 'Blend turns a vivid red dusty (peak chroma ' + bp.toFixed(3) + ')');
  console.log('PaletteDNA Dusty: fit', fq.med.toFixed(2), '; Blend peak chroma for #E5484D', bp.toFixed(3), 'vs', blendPeak(withStatus).toFixed(3), 'if status colors were ramps'); }
// 10. Wada pairings (wada.js): the book's data as published, every color an exact step or a new ramp built the page's way.
{ const Wd = require('./wada.js'), WA = Wd.make(E, ctx.PaletteBuilder.simulate), dl = (a, b) => E.dE(E.parse(a), E.parse(b));
  const sizes = {}; Object.values(WA.sets).forEach(s => { sizes[s.length] = (sizes[s.length] || 0) + 1; });
  ok(WA.colors.length === 159 && Object.keys(WA.sets).length === 348 && sizes[2] === 120 && sizes[3] === 120 && sizes[4] === 108, 'Wada data: 159 colors, 348 sets of 2, 3 and 4');
  ok(WA.colors.every(w => /^#[0-9A-F]{6}$/.test(w.hex)), 'Wada hexes are 6-digit sRGB');
  // Chris, 18 Dec: Artemesia Green in Radix was Gray 9 (dE 4, its green lost); it now gets its own ramp.
  const rad = PALETTES.find(p => p.id === 'radix'), ai = WA.colors.findIndex(w => w.name === 'Artemesia Green'), ar = WA.resolve(rad, MC.radix || E.build(rad, rad.neutral, rad.gamut), ai, {});
  ok(ar.kind === 'new' && ar.d < 1, 'Radix: Artemesia Green gets a new ramp (dE ' + ar.d.toFixed(2) + ')');
  let plans = 0, cols = 0, nNew = 0, exact = 0, bad = 0, rgOk = 0, sets = 0, med = [];
  PALETTES.forEach(p => {
    const M = MC[p.id] || (MC[p.id] = E.build(p, p.neutral, p.gamut)), steps = new Set(WA.steps(p).map(s => s.hex));
    // seeds: every fifth chromatic step of the palette, the way the page builds your ramp from it
    WA.steps(p).filter((s, i) => !s.neutral && i % 5 === 2 && Math.hypot(s.lab[1], s.lab[2]) >= 0.06).forEach(s => {
      const g = M.genAnchors([{ lab: s.lab, map: M.seedMap(s.lab) }], { cap: false }); if (!g || !g.some(x => x.anchor)) return;
      const ramp = { steps: g.map(x => String(x.step)), labs: g.map(x => [x.L, x.a, x.b]), anchor: g.findIndex(x => x.anchor) }, yh = E.hex(...ramp.labs[ramp.anchor]).toUpperCase();
      const r = WA.plan({ pal: p, M, you: { hex: yh, lab: E.parse(yh), ramp } }); plans++;
      ok(r.sets.length === r.wada.count && r.sets.every(x => x.cols.filter(c => c.kind === 'yours').length === 1), p.id + ' ' + s.hex + ': every set of the nearest Wada color, yours once');
      r.sets.forEach(x => { sets++; if (x.rgOk) rgOk++;
        ok(new Set(x.cols.map(c => c.hex)).size === x.cols.length, p.id + ' set ' + x.id + ': no step used twice');
        x.cols.forEach(c => { if (c.kind === 'yours') return; cols++; med.push(c.d);
          if (c.kind === 'new') { nNew++; if (!(c.ramp.some(q => q.hex === c.hex && q.anchor))) bad++; }
          else { exact++; if (!steps.has(c.hex)) bad++; } }); });
      const rows = WA.ramps(p, r.sets[0], ramp); ok(rows[0].kind === 'yours' && rows.every(rw => rw.marks.every(m => rw.steps.includes(m))), p.id + ': ramps start with yours and mark real steps');
    });
  });
  med.sort((a, b) => a - b);
  ok(bad === 0, 'every Wada color is a painted palette step or the anchor of its new ramp (' + bad + ' not)');
  ok(plans > 150 && nNew > 0 && exact > 0, 'plans cover palette steps and new ramps');
  console.log('Wada pairings:', plans, 'seeds,', sets, 'sets;', Math.round(100 * nNew / cols) + '% of colors get a new ramp; median match dE', med[Math.floor(med.length / 2)].toFixed(1) + ';', Math.round(100 * rgOk / sets) + '% of sets pass red-green'); }
console.log(fails ? fails + ' check(s) failed' : 'all checks passed');
process.exit(fails ? 1 : 0);
