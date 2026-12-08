// Color Ramp v3 prototype: dialect shuffle model (idea 2). No DOM.
// Builds your color the way the page does in every reference palette at once, so the palettes can be compared side
// by side and stepped through. Nothing is pinned: each row is exactly the ramp you get when you choose that palette.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Dialects = factory();
})(this, function () {
  'use strict';

  // One row per palette, in menu order.
  //   model(p) returns the built engine model (cache it); band(lc) is RampDiffs.band;
  //   own(p) returns the palette's own ramp when the color is one of its authored steps ({ name, steps, labs, anchor },
  //   HueCompass.match) or null. The page shows that ramp as written, so the row does too.
  // row: { id, name, ok, own, n, steps:[{ step, hex, b }], anchor, step, hex, exact, body, bg }
  //   anchor: index of your color's step; hex: the color at that step; exact: it is your color unchanged;
  //   body: how many steps can carry body text on that palette's own light or dark background.
  function rows(E, palettes, model, band, color, mode, bgKey, own) {
    var lab = E.parse(color), seedHex = E.hex(lab[0], lab[1], lab[2]).toUpperCase();
    return palettes.map(function (p) {
      var row = { id: p.id, name: p.name, ok: false, own: '' };
      try {
        var o = own ? own(p) : null, list;
        if (o) { row.own = o.name; list = o.labs.map(function (l, k) { return { step: o.steps[k], lab: l, anchor: k === o.anchor }; }); }
        else {
          var M = model(p), g = M.genAnchors([{ lab: lab, map: M.seedMap(lab) }], { cap: mode === 'fit' });
          if (!g || !g.length) return row;
          list = g.map(function (x) { return { step: x.step, lab: [x.L, x.a, x.b], anchor: !!x.anchor }; });
        }
        var bg = E.parse(bgKey === 'dark' ? p.poles.dark : p.poles.light), ay = E.apcaY(bg[0], bg[1], bg[2]);
        row.anchor = -1; row.body = 0; row.bg = E.hex(bg[0], bg[1], bg[2]).toUpperCase();
        row.steps = list.map(function (x, k) {
          // measured on the painted 8-bit color, as the page's badges are
          var hex = E.hex(x.lab[0], x.lab[1], x.lab[2]).toUpperCase(), q = E.parse(hex), b = band(E.apca(E.apcaY(q[0], q[1], q[2]), ay)).b;
          if (x.anchor) row.anchor = k;
          if (b >= 3) row.body++;
          return { step: String(x.step), hex: hex, b: b };
        });
        if (row.anchor < 0) return row;
        row.n = row.steps.length; row.step = row.steps[row.anchor].step; row.hex = row.steps[row.anchor].hex;
        row.exact = row.hex === seedHex; row.ok = true;
      } catch (e) { row.ok = false; }
      return row;
    });
  }

  // The next palette that can build this color, wrapping round. dir is 1 or -1. Returns an id, or null if none can.
  function next(list, id, dir) {
    var n = list.length, i = -1, k;
    for (k = 0; k < n; k++) if (list[k].id === id) i = k;
    if (i < 0) i = dir > 0 ? -1 : 0;
    for (k = 1; k <= n; k++) { var r = list[(((i + dir * k) % n) + n) % n]; if (r.ok) return r.id; }
    return null;
  }

  function ordinal(n) { var t = n % 100, u = n % 10; return n + (t >= 11 && t <= 13 ? 'th' : u === 1 ? 'st' : u === 2 ? 'nd' : u === 3 ? 'rd' : 'th'); }
  // The palettes Next steps past on the way from one id to another (they cannot build the color).
  function passed(list, from, to, dir) {
    var n = list.length, i = -1, k, out = [];
    for (k = 0; k < n; k++) if (list[k].id === from) i = k;
    if (i < 0) return out;
    for (k = 1; k <= n; k++) { var r = list[(((i + dir * k) % n) + n) % n]; if (r.id === to) break; if (!r.ok) out.push(r.name); }
    return out;
  }
  // Two short lines for a row: where your color lands, and how much of the ramp carries body text.
  function where(r) {
    if (!r.ok) return 'No ramp for this color here';
    // a step's name is not its position ("60" is Carbon's 6th step, Open Color's "7" its 8th), so say both
    var pos = ', the ' + ordinal(r.anchor + 1) + ' of ' + r.n;
    if (r.own) return 'Its own ' + r.own + ' ramp. Yours is step ' + r.step + pos;
    return (r.exact ? 'Yours is step ' + r.step : 'Yours becomes ' + r.hex + ' at step ' + r.step) + pos;
  }
  function carries(r) {
    if (!r.ok) return '';
    return r.body === 0 ? 'No step carries body text' : r.body === 1 ? 'Body text on 1 step' : 'Body text on ' + r.body + ' of ' + r.n + ' steps';
  }
  function summary(r) { return r.ok ? where(r) + '. ' + carries(r) + '.' : where(r) + '.'; }

  return { rows: rows, next: next, passed: passed, ordinal: ordinal, where: where, carries: carries, summary: summary };
});
