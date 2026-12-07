// Color Ramp v3 prototype: grade model and consequence diffs.
// Pure functions only (no DOM, no Engine), so check.js can test them in Node.
// Loaded as a classic script in the page (window.RampDiffs) or required in Node.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.RampDiffs = factory();
})(this, function () {
  'use strict';

  // Ascending tiers. r = WCAG 2 contrast ratio; lc = APCA |Lc| that v2's "Standard plus APCA" rule also requires.
  // Index 0 means "below every tier". Same thresholds as v2's checkView tiers.
  var TIERS = [
    null,
    { id: '3', label: '3:1', long: '3:1 (large text and UI)', r: 3, lc: 60 },
    { id: 'AA', label: 'AA', long: 'AA', r: 4.5, lc: 75 },
    { id: 'AAA', label: 'AAA', long: 'AAA', r: 7, lc: 90 }
  ];
  // Near a threshold, 8-bit rounding of the exported hex (or a browser's color management) can tip the result.
  var EDGE_R = 0.05, EDGE_LC = 1.5;

  // True grade. Never softened by hysteresis: a badge is a compliance claim, so it must match the number.
  function grade(r, lc, rule) {
    var g = 0;
    for (var i = 1; i < TIERS.length; i++) {
      var t = TIERS[i];
      if (r >= t.r && (rule !== 'both' || Math.abs(lc) >= t.lc)) g = i; else break;
    }
    return g;
  }

  // Which threshold, if any, the value sits within rounding distance of.
  function edge(r, lc, rule) {
    for (var i = 1; i < TIERS.length; i++) {
      var t = TIERS[i];
      if (Math.abs(r - t.r) < EDGE_R) return { tier: i, by: 'ratio' };
      if (rule === 'both' && Math.abs(Math.abs(lc) - t.lc) < EDGE_LC) return { tier: i, by: 'apca' };
    }
    return null;
  }

  // Display-only hysteresis for use WHILE DRAGGING. Steps often sit within a few hundredths of 4.5:1 (the engine
  // lands steps near thresholds), so 8-bit rounding flips them back and forth as the seed moves. While the pointer
  // is moving, a badge keeps its previous grade if the new value is within hR (ratio) or hLc (APCA) of the boundary
  // it would cross. Once the gesture settles the page repaints with true grades, so a held badge never stays wrong.
  var HOLD_R = 0.06, HOLD_LC = 2;
  function sticky(prev, r, lc, rule) {
    var g = grade(r, lc, rule);
    if (prev == null || g === prev || Math.abs(g - prev) !== 1) return g;
    var t = TIERS[Math.max(g, prev)];
    var near = Math.abs(r - t.r) < HOLD_R || (rule === 'both' && Math.abs(Math.abs(lc) - t.lc) < HOLD_LC);
    return near ? prev : g;
  }

  function label(g) { return g ? TIERS[g].label : '—'; }
  function longLabel(g) { return g ? TIERS[g].long : 'below 3:1'; }

  // prev, next: { key: { g, r, lc, step, ramp } }. Only keys present in both are compared.
  function diff(prev, next) {
    var out = [];
    if (!prev) return out;
    Object.keys(next).forEach(function (k) {
      var a = prev[k], b = next[k];
      if (!a || a.g === b.g) return;
      out.push({ key: k, ramp: b.ramp, step: b.step, from: a.g, to: b.g, r: b.r, lc: b.lc, rFrom: a.r, lost: b.g < a.g });
    });
    // Losses first (they are what breaks a design), then by ramp order and step order as given in next.
    var order = Object.keys(next);
    out.sort(function (x, y) { return (y.lost - x.lost) || (order.indexOf(x.key) - order.indexOf(y.key)); });
    return out;
  }

  function fmt(r) { return r.toFixed(2) + ':1'; }

  function phrase(c, rule) {
    var who = c.ramp + ' ' + c.step, lc = Math.round(Math.abs(c.lc)), num = ' (' + fmt(c.r) + (rule === 'both' ? ', Lc ' + lc : '') + ')';
    // Under the APCA rule a step can clear the ratio and still fail on Lc; say which test it failed.
    var t = c.lost ? TIERS[c.from] : null;
    if (t && rule === 'both' && c.r >= t.r && Math.abs(c.lc) < t.lc) num = ' (' + fmt(c.r) + ', but Lc ' + lc + ' is under ' + t.lc + ')';
    if (c.lost) return who + ' no longer passes ' + TIERS[c.from].label + (c.to ? ', now ' + TIERS[c.to].label : '') + num;
    return who + ' now passes ' + TIERS[c.to].label + num;
  }

  // One line for people, also sent to aria-live. bgName like "white" or "the dark background".
  function describe(changes, bgName, rule, note) {
    if (!changes.length) return '';
    var on = ' on ' + bgName, tail = note ? ' ' + note : '';
    if (changes.length === 1) return phrase(changes[0], rule) + on + '.' + tail;
    if (changes.length === 2) return phrase(changes[0], rule) + ', and ' + phrase(changes[1], rule) + on + '.' + tail;
    var lost = changes.filter(function (c) { return c.lost; }).length, gained = changes.length - lost;
    var head = changes.length + ' grades changed' + on + (lost && gained ? ' (' + lost + ' lost, ' + gained + ' gained)' : lost ? ', all lost' : ', all gained');
    return head + '. ' + phrase(changes[0], rule) + '; ' + phrase(changes[1], rule) + '; and ' + (changes.length - 2) + ' more.' + tail;
  }

  // The step where a tier starts: the passing step with the lowest ratio. Used when steps can't be matched by name.
  function boundary(cells, tier) {
    var best = null;
    cells.forEach(function (c) { if (c.g >= tier && (!best || c.r < best.r)) best = c; });
    return best;
  }

  return { boundary: boundary, TIERS: TIERS, EDGE_R: EDGE_R, EDGE_LC: EDGE_LC, grade: grade, sticky: sticky, HOLD_R: HOLD_R, HOLD_LC: HOLD_LC, edge: edge, label: label, longLabel: longLabel, diff: diff, describe: describe, phrase: phrase };
});
