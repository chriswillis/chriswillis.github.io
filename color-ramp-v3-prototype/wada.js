// Color Ramp v3 prototype: Wada pairings. No DOM.
// Chris, 17-18 Dec: Sanzo Wada's color sets that hold your color, each color an exact step of the selected palette, or, where the palette has
// no step that keeps Wada's color, a new ramp built from his color the way the page builds yours ("Ramps from Wada"). Study and prototype:
// project files wada/ (proposal page, wada/proto/). Measured over 17 palettes x 159 colors: 39% need a new ramp; median match dE 4.5 -> 2.2.
//
// Data: Sanzo Wada (1883-1967), A Dictionary of Color Combinations (Haishoku Soukan, 1933-34), via
// github.com/mattdesl/dictionary-of-colour-combinations (fork of dblodorn/sanzo-wada; CMYK -> sRGB through U.S. Web Coated SWOP v2):
//   The MIT License (MIT) Copyright (c) 2020 Matt DesLauriers
//   Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the
//   "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
//   distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
//   the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions
//   of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE
//   WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE
//   LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
//   CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Wada = factory();
})(this, function () {
  'use strict';
  // [name, hex, sets it appears in (book numbers 1-348)]
  var DATA = [["Hermosa Pink","#F9C1CE",[176,227,273]],["Corinthian Pink","#F8B6BA",[27,43,87,97,128,169,174,206,246,254,264,342]],["Cameo Pink","#E0B3B6",[101,105,116,120,165,231]],["Fawn","#D1B0A7",[18,125,308]],["Light Brown Drab","#B59392",[35,68,185,191,223,239,244,268,285,321]],["Coral Red","#F58E84",[92,123,320,332]],["Fresh Color","#F6917E",[240]],["Grenadine Pink","#F48067",[6,21,112,166,193,201,230,300,315,341]],["Eosine Pink","#F37F94",[34,59,90,108,134,153,197,242,248,276,287,314,327,336]],["Spinel Red","#F27291",[14,147,165,184,195,224,277]],["Old Rose","#D46D7A",[55,162,260,265]],["Eugenia Red | A","#E2625E",[284]],["Eugenia Red | B","#DA525D",[17,77,252,262,270,280,282,325]],["Raw Sienna","#BB7125",[3,13,33,70,86,130,131,182,243,247,252,255,268,269,279,293,298,319,327]],["Vinaceous Tawny","#C56127",[40,85,244]],["Jasper Red","#EB5324",[155,194,216,219]],["Spectrum Red","#E31F26",[257,266,301,322]],["Red Orange","#DD4027",[31,164,179,241,264]],["Etruscan Red","#C55347",[25,47,97,137,152,185,275]],["Burnt Sienna","#AE5224",[198,242,263,285,286,297,312,333,343]],["Ochre Red","#AB544D",[199,283]],["Scarlet","#CB2F43",[136,308,332]],["Carmine","#CC1236",[39,117,122,154,225,232,307,313]],["Indian Lake","#C53C69",[299,331]],["Rosolanc Purple","#B73F74",[48,144,170,204,277,346]],["Pomegranite Purple","#B71F57",[220,271]],["Hydrangea Red","#A94151",[142]],["Brick Red","#A84222",[37,108,246,322,328]],["Carmine Red","#A62C37",[35,51,104,130,181,200,221,228,233,237,245,338]],["Pompeian Red","#AB2439",[30,71,120,212,311,324]],["Red","#A72144",[251,261]],["Brown","#7C4226",[110,121,145,161]],["Hay's Russet","#793327",[58,82,95,152,186,231,249,304,314,336,345]],["Vandyke Red","#82241F",[16,133,147,316,335]],["Pansy Purple","#7D133A",[157,273]],["Pale Burnt Lake","#802626",[124,171,177,205,217,258,269,283]],["Violet Red","#642D5E",[9]],["Vistoris Lake","#6D4145",[63,91,165,226,290,337]],["Sulpher Yellow","#F5ECC2",[52,72,80,104,132,135,151,208,246,254,270,294,296,310,315,320,321,326]],["Pale Lemon Yellow","#FFEFAE",[3,31,60,76,99,109,111,169,185,195,203,228,241,261,272,281,290,292,336]],["Naples Yellow","#FBE6A0",[14,115,166,193,303,325]],["Ivory Buff","#EBD3A2",[11,50,94,102,126,178,184,190,209,214,235,243,262,266,301,343]],["Seashell Pink","#FDD4BD",[45,84,88,113,150,176,194,276,334]],["Light Pinkish Cinnamon","#FCC79B",[317]],["Pinkish Cinnamon","#EEB480",[78,161,175,232,258,263,292,305,310]],["Cinnamon Buff","#FDC57E",[23,127,137,180,210,234,246,323,344]],["Cream Yellow","#FDBF68",[122,192,215,226,267,278,294,295,300,302,304,311,329,342]],["Golden Yellow","#F3A257",[26,81,132,138,140,179,206,229,309,315]],["Vinaceous Cinnamon","#EEA78C",[203,205,213,256,260,279,299]],["Ochraceous Salmon","#D8A37B",[32,71,121,186,217,220,223,238,296,339]],["Isabella Color","#C5A56E",[4,12,241,292]],["Maple","#C59F6B",[282]],["Olive Buff","#C1C494",[83,175,200,330,348]],["Ecru","#C2AE93",[167,249,275,279,292,302,317,327]],["Yellow","#FFF200",[22,62,68,154,240,251,295,313]],["Lemon Yellow","#F8ED43",[45,123,138,158,168,173,189,210,253,259,289,298,306,317,333]],["Apricot Yellow","#FFDD00",[107,129,163,198,213,247,265,284,305,319]],["Pyrite Yellow","#CAB356",[239,250,255,287]],["Olive Ocher","#D6B43E",[66,148,149,156,157,249,278]],["Yellow Ocher","#E2B540",[42,96,118,124,126,191,222,325]],["Orange Yellow","#FCB315",[114,148,153,164,170,257,286,338]],["Yellow Orange","#F99D1B",[2,53,89,151,171,209,222,235,267,288,297,312,319,335]],["Apricot Orange","#F68C50",[211,253,309,328]],["Orange","#F37420",[7,46,141,144,149,256,272]],["Peach Red","#F15A30",[115,250,274,285,298,303,326,340]],["English Red","#D96629",[1,131,190,308,339]],["Cinnamon Rufous","#C27544",[8,10,103,158,172,204,206]],["Orange Rufous","#C16B27",[91,102,222]],["Sulphine Yellow","#C19F2C",[36,65,142,160,252]],["Khaki","#BC892B",[129,146,159,236,248]],["Citron Yellow","#B2B73E",[40,87,145,150,153,196,305,323]],["Citrine","#B09F36",[59,93,132,133,262]],["Buffy Citrine","#96874D",[100,177,233]],["Dark Citrine","#8B835B",[10,41,274,304]],["Light Grayish Olive","#848061",[107,184]],["Krongbergs Green","#84875E",[29]],["Olive","#837E31",[96,201,254,258,277,310,334]],["Orange Citrine","#986F2D",[212,342]],["Sudan Brown","#A36752",[207,214,273]],["Olive Green","#6B7140",[66,243,270,297]],["Light Brownish Olive","#806E4B",[199,318]],["Deep Grayish Olive","#635A3A",[146,343]],["Pale Raw Umber","#71502F",[26,73,160,234,296]],["Sepia","#644B1E",[24,288]],["Madder Brown","#762C19",[28,79,98,173,237,275,323]],["Mars Brown Tobacco","#653514",[19]],["Vandyke Brown","#4B3317",[110,113,118,182,192,328]],["Turquoise Green","#B5DECC",[36,74,147,163,173,202,223,230,263,272,285,293,300,305,317,346]],["Glaucous Green","#B4CDC2",[7,150,171,207,239,260]],["Dark Greenish Glaucous","#B7C2A9",[264,311]],["Yellow Green","#AFD472",[111,141,276,326,334]],["Light Green Yellow","#C7D14F",[61,289,291,311,346]],["Night Green","#87C540",[19,32,158,326]],["Olive Yellow","#A6A159",[124,211,265,347]],["Artemesia Green","#709390",[293,312]],["Andover Green","#6D7E77",[244,346]],["Rainette Green","#8FA071",[73,162,188,266,301]],["Chromium Green","#719470",[105,200,219,283]],["Pistachio Green","#648F7B",[127,137]],["Sea Green","#00B49B",[17,21,58,86,133,250,260,284,291,340,347]],["Benzol Green","#00978D",[15,54,92,122,155,247,266,267,281,304,306]],["Light Porcelain Green","#00908A",[44,193,328]],["Green","#489B6E",[198,216,293]],["Dull Viridian Green","#009465",[136,256,306,316]],["Oil Green","#819238",[245,299,320]],["Diamine Green","#1A7444",[38,146,217,242,251,313]],["Cossack Green","#437742",[5,135,262,270,278,294,319,341,348]],["Lincoln Green","#555832",[70,121,203,210,280,290]],["Blackish Olive","#42533E",[109,318,336]],["Deep Slate Olive","#253122",[189,229,268,303,310,321,332,341,342,348]],["Nile Blue","#BCE4E5",[25,250,268,302,306,330,345]],["Pale King's Blue","#A7D4E4",[16,49,72,75,167,196,213,234,287]],["Light Glaucous Blue","#A5C8D1",[54,93,119,152,178,204,227,320,339,341]],["Salvia Blue","#97ACC8",[29,129,135,139,142,188,209,212,237,272,294,321,330]],["Cobalt Green","#96D1AA",[156,188,201,202,230,271,281,282,290,291,308,333]],["Calamine BLue","#78CDD0",[20,41,65,159,176,255,261,287,291,300]],["Venice Green","#62C6BF",[78,128,138,189,283,345]],["Cerulian Blue","#0093A5",[1,63,99,125,148,227,240,264]],["Peacock Blue","#00939B",[131,286]],["Green Blue","#099197",[12,74,79,178,208,252,259,271,330]],["Olympic Blue","#5A82B3",[44,67,157,194,231,274,324]],["Blue","#006EB8",[49,51,88,143,154,186,191,215,257,267,295,333]],["Antwarp Blue","#007190",[85,106,114,140,163,172,208,244,258,281,299,302,334]],["Helvetia Blue","#005B8D",[39,48,161,187,218,259,312,347]],["Dark Medici Blue","#547076",[160,224,241,249]],["Dusky Green","#004F46",[94,219,225,278,284,318,332,338]],["Deep Lyons Blue","#1C4286",[22,38,101,126,179,199,236,247,314,344]],["Violet Blue","#40456A",[75,83,89,98,125,233,286,289,297,309,339]],["Vandar Poel's Blue","#064F6E",[5,77,151,167,168,309,343]],["Dark Tyrian Blue","#12354E",[2,60,67,119,141,245,279]],["Dull Violet Black","#1E0E3F",[95,106,145,265,277,289,295,331]],["Deep Indigo","#051230",[6,28,139,155,182,211,232]],["Deep Slate Green","#112F2C",[84,149,166,271,318,325]],["Grayish Lavender - A","#B5B1D8",[8,15,159,177,218,248,307]],["Grayish Lavender - B","#C0A9B3",[47,56,174,187,235,327,329,338]],["Laelia Pink","#CA92A8",[20,254,280,337]],["Lilac","#B984AF",[143,162,282,347]],["Eupatorium Purple","#BF5892",[215,315,322]],["Light Mauve","#9A72AA",[23,80,128,134,180,274,331]],["Aconite Violet","#A36AA5",[43,64,90,187,220,257,269,301,307,324,344]],["Dull Blue Violet","#80719E",[9,100]],["Dark Soft Violet","#66629C",[64,127,197]],["Blue Violet","#6450A1",[116,175,196,322,345]],["Purple Drab","#84565B",[236]],["Deep Violet / Plumbeous","#70727C",[183,192,218]],["Veronia Purple","#8C4C62",[13,24,168,183]],["Dark Slate Purple","#704357",[225,248]],["Taupe Brown","#7A4456",[57,123,174,224,275,280,288]],["Violet Carmine","#713B4C",[337]],["Violet","#4F4086",[42,56,130,156,164,181,205,214,226,316,331,335]],["Red Violet","#59256A",[4,37,134,136,170,172,183,316]],["Cotinga Purple","#501345",[61,181,238,253,307,329,348]],["Dusky Madder Violet","#4E1D4C",[18,50,53,82,103,314]],["White","#FFFFFF",[55]],["Neutral Gray","#B6BFC1",[34,139,180,195,197,221,228,229,273,303,324,340]],["Mineral Gray","#A2B0AD",[11,30]],["Warm Gray","#A1A39A",[69,76,81,143,169,238,259,261]],["Slate Color","#34454C",[27,33,57,140,202,243,245,251,253,263,296,329,335]],["Black","#111314",[46,52,62,69,112,117,144,190,207,216,221,242,255,256,269,276,288,298,313,323,337,340,344]]];
  var NEAR = 8;          // dE OK x100: your color counts as this Wada color (same family) up to here; past it the sets are for a nearby color
  var STEP_OK = 6;       // a palette step stands in for a Wada color only this close ...
  var KEEP_C = 0.6, KEEP_H = 25, GRAY = 0.03; // ... and only if it keeps his color: 60% of his chroma, hue within 25 degrees (grays exempt)
  var DISTINCT = 8;      // the chart's bar, used for the red-green note
  var SETS = {};
  DATA.forEach(function (w, i) { w[2].forEach(function (id) { (SETS[id] = SETS[id] || []).push(i); }); });

  function chroma(l) { return Math.hypot(l[1], l[2]); }
  function hue(l) { return (Math.atan2(l[2], l[1]) * 180 / Math.PI + 360) % 360; }
  function gap(a, b) { var d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; }
  function cap(s) { s = String(s); return s.charAt(0).toUpperCase() + s.slice(1); }

  // E: Engine. simulate(hex, mode): PaletteBuilder.simulate (Machado 2009).
  function make(E, simulate) {
    var W = DATA.map(function (w, i) { return { i: i, name: w[0], hex: w[1], sets: w[2], lab: E.parse(w[1]) }; });
    var STEPS = {}, NEW = {}, MODEL = {};
    function painted(h) { var l = E.parse(h); return E.parse(E.hex(l[0], l[1], l[2])); }
    // Every step the palette paints: its color ramps as written, then its default neutral.
    function steps(p) {
      if (STEPS[p.id]) return STEPS[p.id];
      var out = [], nst = (p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps;
      Object.keys(p.ramps).forEach(function (k) { p.ramps[k].forEach(function (h, j) { var l = painted(h); out.push({ fam: k, name: cap(k), step: String(p.steps[j]), hex: E.hex(l[0], l[1], l[2]).toUpperCase(), lab: l }); }); });
      p.neutrals[p.neutral].forEach(function (h, j) { var l = painted(h); out.push({ fam: p.neutral, neutral: true, name: cap(p.neutral), step: String(nst[j]), hex: E.hex(l[0], l[1], l[2]).toUpperCase(), lab: l }); });
      return (STEPS[p.id] = out);
    }
    function nearestStep(l, list, used) { var b = null, d = 1e9; list.forEach(function (s) { if (used && used[s.hex]) return; var e = E.dE(s.lab, l); if (e < d) { d = e; b = s; } }); return { s: b, d: d }; }
    function keeps(s, w) { return chroma(w) < GRAY || (chroma(s) >= KEEP_C * chroma(w) && gap(hue(s), hue(w)) <= KEEP_H); }
    // A new ramp from a Wada color, in the palette's own style (the page's build path: seedMap -> genAnchors, "Through your color").
    function newRamp(p, M, wi) {
      var k = p.id + '|' + wi; if (k in NEW) return NEW[k];
      var l = W[wi].lab, r = null;
      try { var g = M.genAnchors([{ lab: l, map: M.seedMap(l) }], { cap: false }); if (g && g.some(function (x) { return x.anchor; })) r = g.map(function (x) { var h = E.hex(x.L, x.a, x.b).toUpperCase(); return { step: String(x.step), hex: h, lab: E.parse(h), anchor: !!x.anchor }; }); } catch (e) { r = null; }
      return (NEW[k] = r);
    }
    function resolve(p, M, wi, used) {
      var w = W[wi], n = nearestStep(w.lab, steps(p), used);
      if (n.s && n.d <= STEP_OK && keeps(n.s.lab, w.lab)) return { kind: n.s.neutral ? 'neutral' : 'palette', fam: n.s.fam, name: n.s.name, step: n.s.step, hex: n.s.hex, lab: n.s.lab, d: n.d };
      var r = newRamp(p, M, wi);
      if (!r) return n.s ? { kind: n.s.neutral ? 'neutral' : 'palette', fam: n.s.fam, name: n.s.name, step: n.s.step, hex: n.s.hex, lab: n.s.lab, d: n.d, poor: true } : null;
      var a = r.filter(function (x) { return x.anchor; })[0];
      return { kind: 'new', fam: w.name, name: w.name, step: a.step, hex: a.hex, lab: a.lab, d: E.dE(a.lab, w.lab), ramp: r, was: n.s ? { name: n.s.name, step: n.s.step, d: n.d } : null };
    }
    function nearestW(l) { var b = 0, d = 1e9; W.forEach(function (w, i) { var e = E.dE(w.lab, l); if (e < d) { d = e; b = i; } }); return { i: b, d: d }; }
    // closest pair over normal, protan and deutan vision
    function apart(cols) {
      var sm = cols.map(function (c) { return [c.lab, E.parse(simulate(c.hex, 'protanopia')), E.parse(simulate(c.hex, 'deuteranopia'))]; }), n = 1e9, rg = 1e9;
      for (var i = 0; i < cols.length; i++) for (var j = i + 1; j < cols.length; j++) { n = Math.min(n, E.dE(sm[i][0], sm[j][0])); rg = Math.min(rg, E.dE(sm[i][1], sm[j][1]), E.dE(sm[i][2], sm[j][2])); }
      return { n: n, rg: rg };
    }
    // o: { pal, M (the page's model for pal), you: { hex, lab, ramp: { steps, labs, anchor } } }
    function plan(o) {
      var p = o.pal, M = o.M || MODEL[p.id] || (MODEL[p.id] = E.build(p, p.neutral, p.gamut)), you = o.you, nw = nearestW(you.lab), w = W[nw.i];
      var sets = w.sets.map(function (id) {
        var used = {}; used[you.hex] = 1; var worst = 0;
        var cols = SETS[id].map(function (wi) {
          if (wi === nw.i) return { kind: 'yours', name: 'Yours', step: you.ramp ? String(you.ramp.steps[you.ramp.anchor]) : '', hex: you.hex, lab: you.lab, book: W[wi], d: nw.d };
          var c = resolve(p, M, wi, used); used[c.hex] = 1; worst = Math.max(worst, c.d); c.book = W[wi]; return c;
        });
        var a = apart(cols);
        return { id: id, cols: cols, worst: worst, nNew: cols.filter(function (c) { return c.kind === 'new'; }).length, n: a.n, rg: a.rg, rgOk: a.rg >= DISTINCT };
      });
      // sets the palette already covers first (fewest new ramps), then closest to the book
      sets.sort(function (a, b) { return a.nNew - b.nNew || a.worst - b.worst || a.id - b.id; });
      return { wada: { i: nw.i, name: w.name, hex: w.hex, d: nw.d, near: nw.d <= NEAR, count: w.sets.length }, sets: sets };
    }
    // The ramps a set asks for: yours, the palette ramps it uses (each once, its steps marked), its new ramps.
    function ramps(p, set, yourRamp) {
      var rows = [], by = {};
      set.cols.forEach(function (c) {
        if (c.kind === 'yours') { rows.unshift({ kind: 'yours', name: 'Yours', steps: yourRamp.steps.map(String), hexes: yourRamp.labs.map(function (l) { return E.hex(l[0], l[1], l[2]).toUpperCase(); }), marks: [String(yourRamp.steps[yourRamp.anchor])], who: ['your color'] }); return; }
        if (c.kind === 'new') { rows.push({ kind: 'new', name: c.name, steps: c.ramp.map(function (x) { return x.step; }), hexes: c.ramp.map(function (x) { return x.hex; }), marks: [c.step], who: [c.book.name], was: c.was }); return; }
        var r = by[c.fam];
        if (!r) {
          var src = c.kind === 'neutral' ? p.neutrals[p.neutral] : p.ramps[c.fam], st = c.kind === 'neutral' ? ((p.neutralSteps && p.neutralSteps[p.neutral]) || p.steps) : p.steps;
          r = by[c.fam] = { kind: c.kind, name: c.name, steps: st.map(String), hexes: src.map(function (h) { var l = painted(h); return E.hex(l[0], l[1], l[2]).toUpperCase(); }), marks: [], who: [] };
          rows.push(r);
        }
        r.marks.push(c.step); r.who.push(c.book.name);
      });
      // your color is one of the palette's own steps: its ramp is yours, so show it once
      var y = rows[0] && rows[0].kind === 'yours' ? rows[0] : null;
      return y ? rows.filter(function (r) { if (r !== y && r.kind !== 'new' && r.hexes.join() === y.hexes.join()) { y.marks = y.marks.concat(r.marks); y.who = y.who.concat(r.who); return false; } return true; }) : rows;
    }
    return { plan: plan, ramps: ramps, steps: steps, resolve: resolve, nearestW: nearestW, colors: W, sets: SETS };
  }
  return { make: make, DATA: DATA, NEAR: NEAR, STEP_OK: STEP_OK, KEEP_C: KEEP_C, KEEP_H: KEEP_H, GRAY: GRAY, DISTINCT: DISTINCT };
});
