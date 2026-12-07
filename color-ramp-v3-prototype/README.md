# Color Ramp v3 prototype: consequence diffs (idea 3)

This is a working prototype of idea 3 from the v3 ideas page. Every swatch shows its contrast grade all the time. When the seed, palette, mode or rule changes, the swatches ease to their new colors, each badge whose grade changed is outlined (showing "↓ was AA" or "↑ was 3:1"), and one line names what changed. The same line goes to an `aria-live` region, and an Undo sits next to it.

Status: prototype for review. Nothing is committed. Nothing outside this folder was modified.

## How to run

The page loads the engine through relative paths (`../assets/palette-dna/`), so serve it from the repo root:

```sh
cd chriswillis.github.io
python3 -m http.server 8000
# open http://localhost:8000/color-ramp-v3-prototype/
node color-ramp-v3-prototype/check.js      # engine-level checks, no browser needed
```

URL state works the same way as in the undertone prototype: `?color=%23D0A215&pal=flexoki&mode=through&bg=light&rule=both`.

## Files

New, all in this folder:

| File | What it is |
|---|---|
| `index.html` | Page, keyed renderer, consequence layer, undo, copy |
| `diffs.js` | Pure grade model: `grade`, `sticky` (hysteresis), `edge`, `diff`, `describe`, `boundary`. It has no DOM or Engine dependency, so Node can test it. |
| `check.js` | Node checks. It loads the real `palettes.js` and `engine.js` read-only. |
| `README.md` | This file |

Read and not modified: `assets/palette-dna/engine.js`, `assets/palette-dna/palettes.js`. Not touched at all: `color-ramp-v2.html`, `color-ramp-undertone.html`, `assets/palette-dna/undertone.js`, and the rest of the engine.

## Design decisions

1. **Keyed renderer.** The page has one DOM node per ramp (`yours`, `neutral`) and one per step name. They are created once and then updated in place, and only the text or attributes that differ are written. New steps are inserted without moving the nodes already in place, because moving a node drops its focus. Result: a focused swatch keeps focus while you drag the picker (verified in headless Chrome: it is the same element before and after). When a palette switch removes the focused step, focus moves to the swatch at the same relative position in the row. v2 rebuilds the whole pane with `innerHTML` on every change.
2. **Badges always show the true grade at rest.** The tiers match v2's checkView: AAA 7:1, AA 4.5:1 and 3:1, and under "WCAG 2 plus APCA" each tier also needs |Lc| of 90, 75 or 60. A dashed badge means the value is within 0.05 of a ratio threshold, or 1.5 of an Lc threshold, so that rounding to 8-bit hex or a browser's color management could tip it.
3. **Hysteresis applies only while dragging. This departs from the brief, deliberately.** A badge is a compliance claim. Hysteresis on a resting badge would let it show "AA" at 4.47:1, so I didn't put it there. During a continuous gesture (picker drag, typing, arrow nudges), a badge keeps its previous grade when the new value is within 0.06 ratio or 2 Lc of the boundary it would cross. A held badge is shown in italics. When the gesture settles (350 ms after the last pointer input, 900 ms after the last keystroke, or immediately on Enter or blur), the page repaints with true grades. The band is 0.06 rather than the 0.02 the ideas page suggested, because measured jitter reached about 0.06 (e.g. 4.501 to 4.447 in Material 3).
4. **Diffs compare settled states, not frames.** The outline and the announcement compare the new settled state with the previous one. A drag that crosses AA and comes back produces nothing, which is correct. Engine sweeps showed why this matters: dragging seed lightness one way through ±0.1 gives Flexoki gold 16 grade changes, 14 of them back-and-forth flips. With drag hysteresis it gives 2. (These counts are on the raw values in `check.js`; settle-only diffing then removes the rest from the announcement.)
5. **Your color moving to another step is announced.** Most large grade jumps in the sweeps were not jitter. The engine had reassigned the seed to a different step, for example from 600 to 500, which shifts the whole ramp. The line now leads with "Your color moved from step 600 to 500."
6. **Palette switches report where AA starts.** Step names often don't match between palettes (Tailwind's 500 against Radix's 9), so the page doesn't pretend to match them. It says, for example, "AA text on white now starts at your step 10 (was 700 in Tailwind v4)." When names do match, as between Tailwind v3 and v4, the per-step diff runs.
7. **The reason for an APCA failure is named.** "Your 500 no longer passes 3:1 (3.13:1, but Lc 58 is under 60)". Without the "but", the line read as a contradiction.
8. **A background switch resets the comparison instead of diffing.** Going from white to black changes nearly every grade, and that is a different view, not a consequence. Changing the rule is diffed, because "turning on APCA cost 4 steps their AA" is a real consequence.
9. **No knobs.** The only "nudge" is ArrowUp/ArrowDown in the color field, which moves OKLab L by 0.01 (0.04 with Shift) and pulls chroma back into sRGB. The other controls are the existing seed, palette, mode and background controls.
10. **Kept from the undertone prototype:** full-width ramp rows, click a swatch to copy its hex, and per-ramp "Copy CSS" and "Copy @theme" buttons. Copy payloads are built at click time from the current model rather than a stale index table.
11. **Motion.** Swatch background and text ease over 350 ms on discrete changes. While dragging they follow the pointer with no easing. Changed badges pop once. Under `prefers-reduced-motion` the page has no transitions and no pop, but the outlines stay.
12. **The stage is painted with the graded background,** so what you see is what the badges measure.

## Verification done

- `check.js`: all checks pass. Grade tiers and APCA gating, `sticky` band edges, diff ordering (losses first), exact sentence text, `boundary`, all 16 palettes × 2 modes × 2 backgrounds build (64 of 64), and unique step keys per ramp.
- Headless Chrome (playwright-core), with the engine served the same way the site serves it:
  - No console errors, apart from a missing `/favicon.ico` on the test server only.
  - Focus survives a picker drag. Focus is relocated on Radix (12 steps) and Meridian (5 steps).
  - Undo works and Ctrl/Cmd+Z works.
  - Invalid hex shows the error and is never committed to history or the URL.
  - No held badges remain after settle.
  - Reduced motion gives a 0 s transition.
  - Render per input event: median 1.7 ms, max 5.4 ms.
  - Narrow layout at 390 px.

## Known gaps, for the reviewer

- **The full grid is not one click away yet.** The ideas page promised the audit grid stays reachable. v2's `checkView` was not ported.
- **The page shows only two ramps, yours and the default neutral.** v2's added hues, roles and chart tabs are out of scope. The renderer is keyed by ramp id, so more ramps should drop in. That hasn't been tested.
- **Undo is a linear history with no redo.** Undoing announces the reversal as a change, which is honest but chatty.
- **Grades are measured against the background only.** There is no text-on-swatch grade for, say, white on a 600 fill. On a white pole that is the same number, but on Flexoki paper (#FFFCF0) or a dark pole it isn't.
- **Swatch easing interpolates in sRGB**, so mid-transition colors can look slightly muddy. It lasts 350 ms. An OKLab tween would need JS.
- **The hysteresis band (0.06, Lc 2) is calibrated on four seeds** (tailwind4, radix, flexoki, material3). It should be re-measured across all 16 palettes before shipping.
- **A Lighthouse audit hasn't been run, and the page hasn't been tested with a real screen reader.** The aria-live behavior is verified only by reading the DOM.
- **Non-numeric step names** (Meridian's "bold", "subtler") read a little oddly in sentences ("starts at your step bold").
- **On narrow screens the controls stop being sticky,** so the consequence line can scroll out of view. It is still announced.
- **Engine naming:** `Engine.gradeOf` is a USWDS lightness grade (0 to 100), not a WCAG pass level. The ideas page implied otherwise. This prototype computes WCAG and APCA tiers itself in `diffs.js`.
