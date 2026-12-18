# Color Ramp v3 prototype: consequence diffs (idea 3) and hue compass (idea 1)

Each swatch says what text it can carry on the page background, measured with APCA, along with the smallest size from APCA's own font table. When you change your color, palette, mode or background, the swatches ease to their new colors. The line under the controls says what happened to **your color** first, then names any other swatch whose band changed; each of those is also outlined, for example "↓ was body text". The line goes to an `aria-live` region, and Undo sits beside it.

Status: prototype for review. Nothing is committed. Chris committed revision 1 himself (`02b65c2`), so `git diff` shows revisions 2 and 3. Nothing outside this folder was modified.

## History

- **Revision 1:** WCAG and APCA tiers, drag hysteresis. Backup: project files `v1-before-review/`.
- **Revision 2:** after the first Fable review. APCA size bands with a smallest-size rule, and a step pin while dragging. Backup: `v2-before-rereview/`.
- **Revision 3, this one:** after the re-review (https://claude.ai/artifact/5yiZtFFs3RxzE4exmdorsn, section "Revision 2 re-review"). On 7 December 2026 Chris picked two things:
  - Bands follow APCA's table, with no Small band.
  - The drag shows the true preview with eased step hops, and there is no pin.

## How to run

```sh
cd chriswillis.github.io
python3 -m http.server 8000
# open http://localhost:8000/color-ramp-v3-prototype/
node color-ramp-v3-prototype/check.js      # engine-level checks and the drag measurement, about 8 s
```

URL state: `?color=%23D0A215&pal=flexoki&mode=through&bg=light`. Bad values fall back to defaults.

## Files

| File | What it is |
|---|---|
| `index.html` | Page, keyed renderer, consequence layer, hop easing, nudge, undo, copy |
| `diffs.js` | Pure model: `band`, `wcag`, `diff`, `change`, `describe`, `boundary`. It touches neither the DOM nor the Engine. |
| `apca-font-lookup.js` | `fontLookupAPCA` from Myndex's apca-w3 0.1.9, copied verbatim with its notice. Only `export` was removed. The reviewer confirmed it is identical to the npm release. |
| `compass.js` | Hue compass model: `ring`, `locate`, `factor`. It has no DOM code and reads only what the engine already computes. |
| `check.js` | Node checks against the real `palettes.js` and `engine.js`, which it reads without changing |
| `README.md` | This file |

## The badge (finding R1)

The badge shows a word, APCA's px at regular weight, the bold px for Body on its own line, and a small WCAG mark. For example: **Body** / 16px+ / bold 14px+ · WCAG AAA.

| Band | APCA Lc | px shown (APCA table, weight 400) |
|---|---|---|
| Body text | 75 and up | 14.5 to 18px, plus the bold (700) size |
| Large text | 45 to 74 | about 18.5 to 42px |
| Icons and UI only | 30 to 44 | none; not for text |
| Too faint (—) | under 30 | none; borders and dividers at most |

- **The px is always the table's real value**, rounded up to the half pixel. The smallest-size rule from revision 2 is gone.
- **There is no Small band.** Black on white is Lc 106 and white on black is Lc 108, and both give 14.5px at weight 400. Regular 12–14px needs Lc 110 to 117, which no screen pair reaches. Small text needs bold, so Body badges print the bold size. The legend says this too.
- **The tooltip** gives the Lc, both sizes and the WCAG 2 ratio, and notes that the table is a public beta. Revision 2's wrong "short non-body text" claim is removed.
- **WCAG 2 stays as a separate mark,** because audits still test it and WCAG 3 has not adopted APCA. APCA results are never called AA or AAA.
- **Every badge is measured on the painted 8-bit hex.**
- **One boundary to know about:** at Lc 73–74 the table interpolates to 18.5px, so a "Large 18.5px+" can sit next to a "Body 17.5px+". This is the agreed mapping applied faithfully: below Lc 75, APCA does not support body text at any size.

## Drag behavior (findings R2 and R3)

- **There's no pin anywhere.** Picker drags, typing and nudges all show the true ramp on every frame, so the preview is always the result.
- **Step hops are eased.** When your color moves to another step mid-gesture, the swatches ease for 180 ms instead of snapping, and the ease runs again for each hop. Under `prefers-reduced-motion` it is off: the computed transition is 0s, verified.
- **There's no hysteresis, and diffs run only on settle.** That is 350 ms after the last picker input, 600 ms after typing six hex digits, or Enter or blur. A step move is announced once, at settle, in the same line as the band change: "Your color can now carry body text (16px+) on white. It moved from step 600 to 900."
- **How often hops happen:** in `check.js`'s sweep (16 palettes × 4 seeds × both directions, seed L 0 to 0.1, 10,368 frames) there are 169 step hops, and 121 of 128 drags hop at least once. Hops are normal, which is why they are eased rather than hidden.

## Hue compass (idea 1), added 7 December 2026

Chris said "agree and continue to next additions" after the idea-3 review passed, so this is the next item in his order. It was reviewed once; see revision 2 below. The pre-compass files are backed up in project files under `v3-before-compass/`.

**What it shows.** Below the ramps, a ring carries one dot per authored ramp of the chosen palette, placed at the engine's own hue angle (`M.thetaU`). Your color is a larger dot on a spoke, and the gap it falls in is shaded. Beside the ring:

- **Where you are:** "Between purple and fuchsia … the gap is 20° wide, and your color is 8° from fuchsia."
- **Typical gap error:** "about 1.2 ΔE, and 9 in 10 within 4.0", followed by a plain verdict against ΔE 2, which is about the smallest visible difference.
- **How it's measured,** ending "read it as typical, not as a promise".

**Where the numbers come from.** `Engine.calAt('med' | 'p90', gap)` gives the pooled leave-one-out error for a gap that wide. It is multiplied by the palette's own factor, `Engine.summarise(loft.map(looOne)).factor`. The factor takes up to about 0.15 s (Radix), so it is computed once per palette after first paint and cached. Until it arrives, the text says the palette adjustment is still being measured.

**Design decisions**

1. **It's called "typical gap error", never confidence or a guarantee.** The calibration describes authored ramps hidden and regenerated, not arbitrary brand colors. The page says so.
2. **Clamped factors are said out loud.** The engine caps the factor at 0.25 and 2.5. Material 3 hits the floor and reads "or less". Meridian hits the ceiling and reads "or more … has few ramps to learn from, so this estimate is rough".
3. **Snap is a suggestion only.** It is offered when your hue is within 5° of an authored ramp and within a quarter of the gap. The box names the step, its hex and the ΔE from your color, and says it changes your color. It happens only on click, Undo reverses it, and the consequence line reports it like any other change. The ΔE is measured to the 8-bit hex you'd actually get.
4. **On an authored hue** (under 1°), the text says your ramp tracks that ramp and the gap error barely applies.
5. **No knob.** The ideas-page sketch had a hue slider, but that was only for the demo. The compass is read-only apart from the snap button.
6. **Labels:** every ramp is labeled when the palette has 12 or fewer. Otherwise only the two neighbors are labeled, and every dot has a hover title. All text is 12px or larger.
7. **The compass updates live during a drag** (about 1 ms). It makes no announcements of its own.

**Verified.** `check.js` section 5 covers all 16 palettes × 120 hues:
- gaps sum to 360°
- factors stay in range
- one dot per ramp
- typical ≤ p90
- the near ramp is always one of the gap's two ends
- snaps are well-formed
- gray has no compass position

In headless Chrome: the text is right for Tailwind v4, Radix, Meridian, Material 3 and Primer; snap then Undo round-trips; focus isn't stranded when the snap box hides; there's no sideways scroll at 390px; the console is clean.

**Known gaps for the compass**

- After a snap, your hue can read 1–2° off the ramp, because a ramp's steps drift in hue around the ramp's angle.
- p3 palettes (Tailwind v4, Meridian): the snap gives the sRGB-clipped hex of the authored step.
- Only lightness-fixed seeds (L 0.6) were swept in the check.
- The verdict sentences are my wording and my ΔE 2 threshold, which is the engine's "2 is about one just-noticeable difference".
- The ring is drawn fresh each frame (it's a non-interactive SVG), unlike the keyed swatches.

## Hue compass, revision 2 (after the first compass review, 7 December 2026)

The review ("Hue compass review (idea 1)" in the review doc) said not ready to commit. This revision fixes the two high findings and the two snap-behaviour findings. The copy findings (C3, C4, C7) are **deliberately untouched**: the reviewer has asked Chris what decision the compass should help him make, and the wording waits for that. Where this section disagrees with the one above, this one is current. Pre-fix files are in project files under `v4-before-shuffle/`.

| Finding | What changed |
|---|---|
| **C1** ring left out authored ramps | The ring now has one dot for every ramp in `p.ramps`. The ramps the engine sets aside (`M.interior`: Radix bronze, gold, brown; USWDS orange-warm; Material 2 brown, amber; USWDS vivid red-warm, gold; Spectrum 2 brown, cinnamon) are drawn just inside the ring with a dashed edge. The text never says "no ramp of its own". It says which two hues the ramp is worked out from, and when a set-aside ramp is the closest authored hue it names it and says it does not shape your ramp. |
| **C2** snap promised an authored ramp and delivered one half the time | A snap now takes the palette's ramp **as written**; nothing is regenerated. The reviewer's suggested fix (seed the engine with the authored step itself) does not work: `check.js` measures that the engine returns the authored ramp for only 1,112 of 2,288 authored steps. So the page stores the ramp's name (`snap=` in the URL) and shows `p.ramps[name]` directly, for as long as your color is one of that ramp's steps. Any color edit or palette switch ends it. `check.js` asserts hex-for-hex equality for all 617 snaps offered in the sweep. |
| **C6** snap not announced, line said "No change" | The line and the live region now say "Your color changed from #A24DEE to #AD46FF, purple 500. Your ramp is now Tailwind v4's own purple ramp, as written." Focus moves to Undo. Undoing a snap says "Back to #A24DEE and a ramp worked out by the engine." |
| **C8** snap box flickered and moved the page | The box is always present with a reserved height, and it does not update during a drag (it dims, then updates on settle). In a 120-frame hue sweep it changed 0 times (was 33). |
| C5 (partly) | The snap box shows your color and the suggested one as two chips side by side. The ΔE wording is unchanged pending the copy decision. |
| C9 | A failed palette factor now reads "could not be measured". Ring labels are 12px or more at 390px. |

**Decisions in this revision that a reviewer should challenge**

1. **Snap bypasses the engine.** It is the only way to keep the promise, but it means a snapped ramp ignores "Keep it exact / Blend", and for p3 palettes the hexes are the sRGB-clipped authored values.
2. **A new offer when your color already is an authored step.** The generated ramp can still differ from the authored one (up to ΔE 15 in Material 3 in my measurement), so the box offers "Use the purple ramp as written" with the color unchanged.
3. **Interior ramps are compared at your color's own lightness.** Their hue drifts with lightness, so a single ring angle misplaced them by up to 12° (a Radix brown read as nearer bronze). `locate` now asks the engine where the nearest point of that ramp sits, and the dashed dot is drawn there, so it moves a little as lightness changes.
4. **Snaps to interior ramps are offered** under the same rule (within 5° and a quarter of the gap).
5. The compass text block still changes height by a line or two as its sentences change; it is the last section, so only the footer moves.

**Verified.** `check.js` passes (section 5 extended: ring size equals ramp count, 109 interior-ramp steps recognised, every snap equals its authored ramp, unknown ramp names rejected). Headless Chrome: Radix #CEA37E names brown; snap, reload, nudge away and back, Undo, palette switch and an interior-ramp snap all behave as described; no console errors.

**Paused:** the dialect shuffle (idea 2) was started and is parked in project files under `wip-shuffle/` until the compass is settled. It is not in these files.

## Hue compass, revision 3: your color is one of the palette's own (7 December 2026)

After the revision 2 re-review. Chris picked the default: **when your color is exactly one of the palette's own steps, the palette's ramp is shown automatically, as written**, with a line saying so and a way to switch to the worked-out ramp. Where this section disagrees with revision 2, this one is current. Pre-change files: project files `v5-before-auto/`.

- **How it works.** `HueCompass.match(E, p, color)` looks the color's 8-bit hex up in every ramp of the palette (interior ramps included). On a match, `compute()` shows `p.ramps[name]` directly. The old opt-in `snap=<ramp>` URL key is gone; the only state is the opt-out `snap=off`, which lasts while the color stays on that step.
- **The button** in the compass box now has three jobs: "Use purple 500 instead" (near an authored hue: changes your color, and the authored ramp follows automatically), "Use the worked-out ramp instead" (on an authored step), and "Use the purple ramp as written" (after opting out). The revision 2 offer "Use the purple ramp as written" for an untouched authored color is replaced by the automatic behaviour.
- **D1.** "Keep it exact / Blend with the palette" is disabled while an authored ramp is shown, with a title saying why.
- **D2.** Arriving on and leaving an authored ramp are both said in the line and the live region ("Your color is Tailwind v4's own purple 500, so your ramp is now … as written." / "Your color is no longer one of Tailwind v4's own colors, so your ramp is worked out by the engine again."). A nudge away and back lands on the authored ramp again, and restores an opt-out if there was one.
- **D3.** When the color is an authored step, the compass text no longer gives a distance in degrees from that ramp.
- **Still held:** C3, C4, C7 (the compass copy).

**For the reviewer to challenge**

1. A hex shared by two ramps resolves to the first ramp listed. (Corrected in revision 4: 8 distinct hexes, three of them dark USWDS steps; the other ramp is now named.)
2. The match is on the 8-bit hex, so for p3 palettes a color that clips to an authored step's hex counts as that step.
3. A near-gray authored step now shows its authored ramp (before, it built nothing), but the compass has no position for it and keeps its last drawing.
4. On a fresh load with an authored color in the URL, the ramp is authored and the row label says so, but nothing is announced (the line stays at its opening text).

**Verified.** `check.js`: all 2,404 authored steps match a ramp that contains them; every one of the 617 snaps lands on an authored ramp shown hex for hex. Headless Chrome: snap, nudge away and back, opt out, reload, opt back in, Undo, a palette switch onto and off an authored color (#3B82F6: Tailwind v3's blue 500, not Tailwind v4's), and a Radix interior ramp (brown 9).

## Hue compass, revision 4: "nudge to a house hue" (7 December 2026)

Chris picked what the compass leads with: **nudging to a house hue**. This revision reworks the copy around that (review findings C3, C4, C7) and fixes E1 to E3 from the revision 3 re-review. Where it disagrees with the sections above, this one is current. Pre-change files: project files `v6-before-copy/`.

**What the panel says now, top to bottom**

1. **The lead box.** Two chips, yours on the left and the nearest house color on the right: the closest step (`M.nearestOnRamp`) of the nearest authored hue, interior ramps included. One of three plain sentences says how far apart they are: "Most people could not tell the two apart" (ΔE under 2), "The difference is small, but you can see it side by side" (under 5), "It is clearly a different color from yours". The button "Use purple 500 instead" changes your color, and the authored ramp follows automatically (revision 3). **The offer is now always there**, not only within 5°; `locate().house` carries it, and `locate().snap` survives only for the checks.
2. **Where the hue sits:** "Your hue falls between purple and fuchsia, closer to purple." No degrees. The gap is geometry on the ring only.
3. **Palette fit:** one phrase per palette, from that palette's own hold-out median (`HueCompass.fit`, `grade`): very regular (under ΔE 1: Material 3, Radix), fairly regular (under 2: nine palettes), uneven (under 4: Flexoki, Atlassian, Material 2), irregular (Meridian Light and Dark). It no longer pretends to vary with your color (C3).
4. **"How this is judged"** is a closed `<details>`: the method, the palette's median ΔE, the grade cut-offs, and "typical, not a promise". This is the only place ΔE appears. The "9 in 10" claim is gone (C4). `Engine.calAt` is no longer shown anywhere.

**E1.** The seven authored steps with no hue (Radix bronze 2 and 3, brown 2, gold 2; Material 2 brown 50; Spectrum 2 cinnamon 100 and brown 100) get their own state: the ring alone with your color at the center, text saying it is that palette's own step and too close to gray to place, and no button, because the engine cannot work out a ramp from it.
**E2.** A visible note beside Exact/Blend says "Not used: this ramp is Tailwind v4's own, as written", and the buttons point to it with `aria-describedby`.
**E3.** `match()` returns `also`; the box names the other ramp ("The same color is also orange 70 in USWDS; red-warm is listed first, so its ramp is the one shown"). The earlier README count was wrong: there are 8 shared hexes, and three are dark USWDS steps (`check.js` prints them).

**One more fix, found while testing.** Leaving the color field with nothing changed used to rewrite the line ("No change: …"). When that changed the line's height, the page moved under a click that was on its way to a button, and the click was lost. `acceptField` now commits only when something is pending or new.

**For the reviewer to challenge**

1. The closeness cut-offs (ΔE 2 and 5) and the fit cut-offs (1, 2, 4) are mine. ΔE 2 is the engine's own "about one just-noticeable difference"; the others are judgment.
2. The nearest house color is chosen by hue first, then the closest step on that ramp. A step on a different ramp can be closer overall; for the default #9D58BA in Tailwind v4 the offer is fuchsia 700, "clearly a different color".
3. With the offer always present, most seeds get a nudge that changes the color visibly (the reviewer measured 88% over ΔE 2 even within 5°). The chips and the sentence are what make that honest; there is no threshold below which the button hides.
4. The fit phrase for a ramp that sits on a house hue is the same as for one between hues.
5. `poss()` drops a trailing parenthetical, so "Meridian Light (charts)" reads "Meridian Light's".

**Verified.** `check.js`: every located seed has a house color that is one of the palette's own (so using it always lands on an authored ramp); fit and grade in range for all 16; 8 shared hexes listed. Headless Chrome: texts for Tailwind v4, Radix, Meridian, Material 3, Flexoki; the nudge then Undo; all seven near-gray steps; a shared USWDS hex; no ΔE or degree sign on the face; smallest text 12px; the box changes 0 times in a 120-frame drag; no sideways scroll at 390px; no page errors.

## Hue compass, revision 5 (after the revision 4 re-review, 7 December 2026)

Fixes F2, F3, F5 and F6. **F1 and F4 are held** for Chris (the offer is "clearly a different color" for most colors; the lead sentence is long). Pre-change files: project files `v7-before-f2/`.

- **F2.** The house color is now the **closest authored step of all**, on any ramp, not the closest step of the nearest hue. Radix #FF6600 is offered orange 9 (was bronze 8), #FFC72C amber 9, Material 2 #422616 brown 900; `check.js` pins those three and compares 6,999 seeds (five lightness levels, two chroma levels) against a brute-force search. Because the offer is no longer "the nearest hue", two phrases in the lead box changed to stay true: the heading reads "The nearest Radix Colors color" and the sentence "the closest of Radix Colors' own colors". No other lead wording was touched. `locate().snap` and the 5° rule are gone.
- **F3** (also in the committed diffs page). A color is taken up only if a ramp can be built from it (`canBuild`). Typing #808080 now leaves the page, the URL and Undo on the last good color, and the message "…too close to black, white or gray… Still showing #9D58BA" stays through Enter and blur until the field holds something usable. The picker follows the same rule.
- **F5.** If a change is still settling when the nudge button is pressed, the press settles it and shows the new offer, and does nothing else.
- **F6.** "the differences are usually hard to see".

**For the reviewer:** the hue sentence under the box can now name a different ramp from the box (Radix #FF6600: the box offers orange 9; the sentence says the hue is closest to orange, with bronze closer still). Both are true, but they are two different measures side by side.

## Hue compass, revision 6 (after the revision 5 re-review, 7 December 2026)

Fixes G1, G2, G4, G5, G6, and the reviewer's note on F2. **G3, F1 and F4 are held** for Chris's card. Pre-change files: project files `v8-before-g/`.

- **G1.** `render()` is now all-or-nothing, so the gray fault has no doors left. If the state cannot be built, by whichever control it came (field, picker, palette menu, Exact/Blend, Undo, the nudge), `S` returns to the last state that did build, the controls follow it, and one message goes to both the visible line and the alert region: "#69625D is too close to black, white or gray to build a ramp from in Tailwind v4. Still showing GitHub Primer." The URL and Undo never see the refused state. **Consequence to challenge:** with a muted color you cannot switch to a palette that has no place for it until you change the color; the page refuses and says why, it does not switch and show an empty ramp.
- **G2.** A press on the nudge within 350 ms of that offer first appearing is ignored, with a toast ("That suggestion just changed. Press again to use it."). This catches type-then-click regardless of whether blur settled first. The 350 ms is my number.
- **G4.** A link whose color cannot be read, or cannot be built in its palette, now says so ("The color in this link, #808080, is too close to … in Tailwind v4, so the page is showing #9D58BA.") in the message and the alert region.
- **G5.** One wording: `compute()` returns only the reason, and `refusal()` writes every message ("… Still showing X.").
- **G6.** The lead box reserves 17rem at 390px; measured 272px for ten palette and color pairs (was 216 to 265). At 1440px it measured 176 to 178px.
- **F2 follow-up.** The house-color search now runs over painted (8-bit sRGB) values, kept in a `WeakMap` beside the engine's ramp objects, not on them.

**Verified.** `check.js` passes. Headless Chrome: Primer #69625D and Radix #F6EDEA switched to Tailwind v4 (refused, selector and URL stay, alert set, reload consistent); Exact/Blend and Undo on a muted color; a gray link and an unreadable link; blur then instant press (ignored, toast), later press (works); all seven near-gray steps; earlier flows unchanged; no page errors.

## Hue compass, revision 7 (after the revision 6 re-review, 7 December 2026)

Fixes H1, H2, H3. **F1, F4 and G3 are still held** for Chris's card. Pre-change files: project files `v9-before-h/`.

- **H1.** The box's one button carries three meanings in turn (use the house color, use the worked-out ramp, use the ramp as written). A press within 350 ms of its meaning changing is now ignored, with a toast, whichever meaning it has; the earlier guard covered only the first. A double-click or Enter twice on "Use fuchsia 700 instead" now ends on fuchsia 700 with Tailwind v4's own fuchsia ramp. Focus also stays on the button after the nudge (it used to jump to Undo, where a second Enter undid the swap).
- **H2.** The palette menu marks and disables the palettes that cannot build the current color ("Tailwind v4 (not for this color)"), so the arrow keys skip them and the refusal is known before choosing. It is worked out 80 ms after each settle (it tries all 16). The revision 6 refusal stays underneath as the backstop.
- **H3.** `snap=off` with a color nothing can be worked out from (Radix #F6EDEA) now falls back to the palette's own ramp and drops `snap=off`, where it used to discard the color.

**I1 (after the revision 7 review).** The window is now 600 ms, because systems count clicks up to about 500 ms apart as a double-click. A separate control for the way out is the real fix and will ride with the wording pass.

**Verified.** `check.js` passes. Headless Chrome: double-click and Enter-twice on the nudge (one action, toast); a later press toggles; a double-click on the toggle toggles once; Primer #69625D marks ten palettes and ArrowDown walks only the usable ones; a vivid color marks none; the H3 link; `snap=off` on Tailwind's purple 500 still works; no page errors.

**Note for the dialect shuffle (paused).** Muted colors are refused by several palettes (the reviewer counted 4 for Tailwind gray 500 and 10 for a taupe), so the shuffle needs a rule for them: skip and say so, or show that palette's neutral. That is Chris's decision.

## Hue compass, revision 8: the wording pass (7 December 2026)

Chris answered the F1 card: **"Say it is a swap, keep the button."** This revision does F1, F4, G3 and the separate control for the way out (the real fix for H1 and I1). Pre-change files: project files `v10-before-wording/`.

- **F1.** The lead box's words follow the closeness grade, and the button is there in every case.
  - Hard to tell apart (ΔE under 2): "Orange 9 is the closest of Radix Colors' own colors. Most people could not tell it from yours." Button: "Use orange 9 instead".
  - Small but visible (under 5): "… The difference from yours is small, but you can see it side by side." Same button.
  - Clearly different: "Nothing in Tailwind v4 is close to your color. The closest is fuchsia 700, a clearly different color. You can swap to it." Button: "Swap to fuchsia 700". The line under it says "Swapping replaces your color with …".
- **F4.** The two chips are labeled underneath ("Yours #9D58BA", "Fuchsia 700 #A800B7") and are no longer hidden from assistive technology. The sentence is the verdict (16 to 24 words); what using it does moved to a smaller second line.
- **G3.** When the box's ramp is not the hue sentence's ramp, one clause links them: "That is by hue alone. Brown 900 sits on another hue, but it is the closer color overall, because closeness also counts lightness and vividness."
- **The way out is its own control.** "Use the worked-out ramp instead" / "Use the fuchsia ramp as written" is now a button beside Exact/Blend in the top bar (`#ownsw`), next to the note that explains why Exact/Blend is off. The box button only ever swaps, and disappears after a swap, so a double-click or a second Enter has nothing to land on; focus goes to the color field. The 600 ms guard stays on the swap button for type-then-click.
- **Box height** is fixed again with the new content: 224px at 1440, 304px at 390 (ten palette and color pairs each).

**For the reviewer to challenge**

1. "Nothing in Tailwind v4 is close to your color" is said for a ΔE of 5 or more to the closest house color. For a saturated purple against Tailwind's purple family that may read as too strong.
2. The G3 clause gives a reason ("closeness also counts lightness and vividness") that is true by construction but not measured per color.
3. After a swap, focus lands in the color field. It is safe, but it is a jump.
4. The switch sits in the sticky top bar, so the box points to it in words ("the switch beside Keep it exact at the top").

**Verified.** `check.js` passes. Headless Chrome: the three grades (Tailwind v4 #9D58BA and #A24DEE, Radix #FF6600); the G3 clause on Material 2 #422616; double-click and Enter-twice on the swap (one swap, authored ramp, no snap=off); the switch off, on, and double-clicked; near-gray own step (no switch, no button); no ΔE or degree sign on the face; smallest text 13px in the panel; no sideways scroll at 390px; no page errors.

## After the revision 8 review: J1 to J3 (7 December 2026)

The reviewer has no objection to committing. Three non-blocking findings:

- **J2.** A press that arrives while a typed color is still settling now shows the same toast as the guarded press.
- **J3.** The box names the button by its label ("press “Use the worked-out ramp instead” beside “Keep it exact” at the top") where it used to say "the switch".
- **J1, partly fixed, and a decision for Chris.** The page's own secondary text failed the page's own badge. Contrast is fixed: `--tx-2` goes from Lc 73 to 93 in light (#403E3C on #FFFCF0) and from Lc 37 to 76 in dark (#CECDC3 on #100F0F); dark primary text goes from Lc 76 to 90 (#E6E4D9). **Size is not fixed.** By APCA's table, Lc 93 carries regular text from 16px and Lc 76 from 18px, and this page sets its notes at 12 to 14px and its body at 16px in weight 300, as v2 does. The swatch labels are 12px on every swatch, and the page's own legend says no color pair reaches 12 to 14px at regular weight. Passing its own rule fully means larger, heavier type across the page, which changes how dense the ramps can be. That is a design decision, so it is flagged here and not patched.

## The page's own type (J1), decided 7 December 2026

Chris picked **"Fix notes and body text only"**. Pre-change files: project files `v11-before-type/`.

- Everything outside a swatch is now 16px or larger at weight 400 (it was 12 to 16px at weight 300): lede, notes, control labels and buttons, the consequence line, ramp row labels and Copy buttons, legend, compass text and chip labels, the "How this is judged" line, footer, toast. Ring labels are 16 units in a 300-unit drawing that is never rendered narrower than 300px.
- Colors, by APCA's table at regular weight: light `--tx` #100F0F is Lc 104 (needs 15px), `--tx-2` #403E3C is Lc 93 (needs 16px); dark `--tx` #FFFCF0 is Lc 105 (needs 14.5px), `--tx-2` #F2F0E5 is Lc 97 (needs 15.5px).
- The error message is no longer red text. The red is Lc 79 in light and Lc 32 in dark, so the text is `--tx` with a red bar beside it.
- The 0.9 and 0.85 opacities on the ramp row labels and Copy buttons are gone, since they lowered contrast.
- **Swatch labels stay 12px**, by the same decision, so ramps keep up to 16 steps in a row. The legend still says, truthfully, that 12 to 14px regular text passes at no contrast.
- The lead box reserves 244px at 1440 and 340px at 390 for the larger type.

**Not covered:** disabled controls (dimmed on purpose), the placeholder dash in too-faint badges, and anything inside a swatch.

**Verified.** A headless Chrome audit of every visible text element outside swatches at 1440 (light and dark), 1024 and 390: none under 16px or under weight 400; no sideways scroll; no page errors. `check.js` passes.

## After the type review: K1 to K3 (7 December 2026)

- **K1.** After a swap, focus rests on the box's own sentence (`#snapt`, `tabindex="-1"`, `preventScroll`), at every width. Nothing scrolls, no keyboard opens on a phone, and Enter twice stays harmless. Because the top bar is not sticky on a phone, the box also has a link, "Go to that button", which scrolls to and focuses the button it names beside Exact/Blend; it changes nothing by itself.
- **K2.** The palette menu can no longer grow wider than the page ("Flexoki (not for this color)" at 390px).
- **K3.** The "prototype" pill no longer breaks in two.
- **K4, noted, not changed:** the sticky bar is 106px, and 153px when the color is one of the palette's own.

Verified at 390px with touch: a tap on Swap keeps the box on screen and focus on its sentence; the link reaches the button; no sideways scroll with a muted color. Desktop: Enter twice ends on the house color with focus on the sentence.

## Final low fixes (after the revision 3 re-review)

- **Unchanged start step:** when a palette switch leaves body text starting at the same step, the line says "still starts at your step 700, as in Tailwind v4" instead of "now starts at 700 (was 700)".
- **Typed colors:** a typed color is a replacement, not a move, so the line says "Your new color sits at step 500." Picker drags and nudges still say "moved from step X to Y".
- **Body badge layout:** the regular and bold sizes each get their own line, "17.5px+" then "bold 14px+", and wrap only in very narrow columns. Verified: no overflow at 1440px, at 1024px with 16-step Polaris, or at 390px.
- **Legend:** it now explains the bands in plain words and sizes, with no Lc numbers. The Lc is in the tooltip only.

## Other fixes in this revision

- **R4 wording:**
  - "icons and UI" keeps its capitals.
  - Losses read "is now large text only (19px+), was body text", which adds the missing verb.
  - The legend no longer claims 14px.
- **R4 nudge clamp:** the nudge counter stops at the lightness limits, so after 80 presses up, one press down responds at once (verified: #FCF6FF → #FAF1FF). Nudges still remember their origin.
- **Finding 7:** a palette switch never compares steps one to one, even when the names match (Open Color and Primer are both 0–9). Only your color is compared, and the line says where body text now starts. Verified for Open Color → Primer: "Body text on white now starts at your step 6 (was 8 in Open Color)", with no outlines.
- **Finding 12:** the badge pill can wrap. At 1024px with 16-step Polaris, no swatch content overflows (verified). At 390px nothing overflows and the page doesn't scroll sideways.

## Verification done

- **`check.js` passes.**
  - The table values are as published.
  - The bands come out as in the table above, including polarity and the 14.5px black-on-white case.
  - The band px equals the table px across the reachable range (Lc 0 to 108).
  - The sentences match exactly, including the "is now" wording.
  - All 64 builds succeed with an anchor.
  - The drag sweep runs.
- **Headless Chrome (playwright-core):**
  - A 12-frame darkening drag shows the tag hop 600 → 700 → 800 → 900, with the 0.18s ease active on hop frames.
  - After settle, the line leads with your color.
  - Undo announces the reverse change.
  - The nudge clamp, Open Color → Primer, reduced motion, 1024px Polaris and the 390px layout all behave as described above.
  - The console shows no errors, apart from a missing favicon on the test server.

## Known gaps, for the reviewer

- **Licence:** APCA's W3 licence allows non-commercial contrast prediction for web content, and requires the notice to be kept and the table to be used unaltered. LICENSE.md lines 87–92 prohibit commercial use without a signed Myndex licence. Chris hasn't yet said whether v3 could be commercial. That needs deciding before it is sold or bundled into a paid product.
- **APCA's size table is a public beta,** so badges will move if Myndex revises it.
- **The ease is my own choice of 180 ms ease-out.** It has not been watched with a real native picker, because input events were scripted.
- **Bands assume the swatch is text on the page background.** Fills with text on top aren't graded separately, and APCA is polarity-sensitive.
- **Still missing:** the audit grid, a real screen-reader pass, Safari and Firefox testing, and sweeps along hue and chroma.
- **Non-numeric step names** still read oddly ("starts at your step bold").

## Compass revision 9: the ring no longer moves (Chris, 2026-12-07)

Chris reported that the ring jumped up and down in its column as the color or palette changed. Cause: the section
centered its two columns vertically (`align-items: center`) while the text column changed height with the two
paragraphs under the lead box (hue position, palette fit), which run from zero to five lines.

- `#cmp1` (where the hue sits) and `#cmp2` (palette fit) now live inside the closed "How this is judged" details,
  above the method paragraph. The details is always shown, including for near-gray colors and authored ramps.
- `.compass` is `align-items: start`, so the ring is pinned to the top of the section and cannot move even when the
  details is opened.
- Measured in headless Chrome over 16 palettes x 10 colors x details closed/open at 1440, 1024 and 390 wide (960
  states): the ring's offset inside the section is 21px in every state; the closed text column is 318px in every
  state at 1440 and 1024. No text under 16px regular, no ΔE on the face.

For the reviewer:
- The G3 linking clause ("That is by hue alone…") is now inside the details, so the face can show a box naming one
  ramp while the ring bolds two others, with the explanation one click away.
- At 390 wide the lead box is 340, 363 or 387px tall depending on the sentence, so text below the box still shifts
  by up to 47px there. The ring sits above the box at that width and does not move.
- Assumption: Chris's message said "the highlighted text" with no image attached; it was read as those two paragraphs.

## Palette shuffle (idea 2), first build (2026-12-07)

New file `dialects.js` (model, no DOM), a section in `index.html` between the ramps and the compass, two buttons
beside the palette menu, and `check.js` section 6. The paused `wip-shuffle/` patches were rebuilt against the current
page, not applied.

What it does
- "Your color in every palette": 16 keyed rows, one per palette in menu order. Each strip is the ramp the page would
  show if you chose that palette, on that palette's own light or dark background. A dot marks your color; a line
  under the strip marks steps that carry body text (band 3, the same APCA band as the badges). Two short lines say
  where your color lands and how many steps carry body text. No Lc, no ΔE.
- A row is a button: click, or Enter/Space, selects that palette. The list is one tab stop; arrow keys, Home and End
  move between rows.
- `‹` and `Next ›` beside the palette menu step through the palettes, wrapping round. The consequence line opens with
  "Now in the style of X." Undo steps back.
- When your color is one of a palette's authored steps, that row shows the palette's own ramp as written (same rule
  as the page, Chris 7 Dec), and says "Its own blue ramp, step 500".
- A palette that cannot build the color keeps its place with an empty dashed strip and "No ramp for this color
  here"; Next steps past it and a click gives a toast. These are the same palettes the menu marks "(not for this
  color)" (0 mismatches over 320 states). This is the builder's default; the rule is with Chris on a decision card
  (skip and say so, or show that palette's gray ramp).
- Rows keep one size (143px) in every state, so the compass below never moves: shuffle section 738px at 1440,
  1043px at 1024, 2637px at 390.

Checked
- `check.js` section 6: 704 rows (4 vivid seeds, 5 muted, 2 authored steps x 2 modes x 2 backgrounds x 16 palettes)
  match the page's own build step for step and band for band; own rows match the authored ramp hex for hex; Next
  visits every buildable palette once in both directions. Slowest full pass of 16 palettes: 5 ms.
- Headless Chrome, 16 palettes x 10 colors x light/dark at 1440, 1024 and 390: no text under 16px regular in the
  section or the buttons, no sideways scroll, pressed row always equals the menu. Next x16 returns to the start;
  Prev, Undo, row click, arrow + Enter, muted color, own color and a nudge all behave.

Also in this revision
- Ring labels that would run off the page edge ("ndigo" in Chris's screenshot) are slid back inside, with a halo in
  the page color (`fitLabels()`). 0 labels outside the viewport over 960 states.

For the reviewer
- The section is 2,637px tall at 390 wide and sits between the ramps and the compass. Should it collapse, or move
  below the compass, on phones?
- The sticky bar is 106 to 153px at 1440 (unchanged range) and up to 213px at 1024 with the two new buttons.
- A long ring label slid back inside can cover the dot it names (USWDS "indigo-warm" at 390).
- Meridian's steps are words, so its row reads "Yours is step base of 5".
- Not done: real screen reader, Safari and Firefox, a real pointer drag over the picker with 16 strips repainting.

## Palette shuffle revision 2: review fixes S2, S3, S4, S7 (2026-12-08)

The grid's layout is unchanged and on hold: S1 (strips look alike; what differs is the ladder) is with Chris on a
card in the review thread.

- S2 A row now gives the step's name and its position: "Yours is step 60, the 6th of 10" (Carbon), "step 7, the 8th
  of 10" (Open Color). `Dialects.where()`; checked for all 704 rows in `check.js`.
- S3 When Next or Previous steps past palettes that cannot build the color, the consequence line and the live
  region say so: "Now in the style of Shopify Polaris. Passed Atlassian, which has no ramp for this color."
  (`Dialects.passed()`; three or more are counted, not named).
- S4 Row text is no longer cut with an ellipsis. The first line may wrap to two lines and always reserves two, so
  rows are 167px in every state (was 143): section 834px at 1440 and 1280, 1,187px at 1024, 3,021px at 390. 0 cut
  lines over 40 states x 4 widths, including Blend mode.
- S7 Up and Down move by one visual row; the list's tab stop follows the palette on show unless focus is inside the
  list; an unselected row's edge is a 50% mix of text and page color (about 3:1 or better).

Not done (waiting on S1): S5 collapsing the section on phones, S6 bar height at 1024. C9-1 and C9-2 (compass) are
noted, not fixed.

## Mock: palettes as lines on one lightness scale (for review finding S1, 2026-12-08)

`shuffle-lines.html` is a standalone mock Chris asked to see; it is not wired into `index.html`, and the 16-card
grid there is unchanged. Same data as the cards (`Dialects.rows`), drawn as 16 lines with each step placed at
1 - OKLab L of its painted hex, lightest left. Your color is outlined; a bar covers the steps that carry body text.
Lines section: 769px at 1440 (cards: 834px), 1,604px at 390 (cards: 3,021px). Takes `?color=&mode=&bg=`.
Known limits: selecting a line only marks it; no keyboard roving, no live region, no easing; steps closer than a
tick's width overlap at the light end (Polaris, Radix); one Blend-mode label is cut at 1440.

## Palette shuffle revision 3: Next button only (Chris, card, 2026-12-07 5:57 PM MT)

Chris judged the 16-strip grid and the lines mock to be moving away from the simple approach ("get very close, then
nudge"). Decision: **Next button only.** This also settles review finding S1, and S4, S5 and S7 no longer apply.

- Removed from `index.html`: the "Your color in every palette" section, its styles, `paintDial()` and the list's
  click and key handlers. `shuffle-lines.html` is removed. Both are kept in project files `v14-with-grid/`.
- Kept: `‹ Back` and `Next ›` beside the palette menu. They step through the palettes that can build the color,
  wrapping round; the consequence line opens "Now in the style of X." and names any palettes passed (S3). Undo steps
  back. `dialects.js` is still loaded for `rows`, `next` and `passed`; `where`, `carries` and `summary` are now unused
  by the page but still covered by `check.js` section 6.
- Muted colors (Chris, same day): skip and say so.
- Checked: Next x16 visits all 16 and returns; with #6B7280, Next x12 visits the 12 buildable palettes; Back works;
  0 page errors; `check.js` passes.

## "Why your ramp looks like this" (ideas 6 and 7 merged; Chris, card, 2026-12-07 6:04 PM MT)

Chris chose the smallest form: **one closed line** under the ramps that opens to plain sentences and one small
chart. Nothing is added to the face of the page (the closed line is 24px tall in every state).

- New `why.js` (model, no DOM): `Why.measure(yours, a, b)` compares the ramp shown with the two palette ramps it was
  worked out between (the compass's `gap.a` and `gap.b`), step for step, which is possible because a worked-out ramp
  always has the palette's own steps (224 of 224 in `check.js`). It counts steps whose lightness lies between the two
  neighbors' (within 0.02 OKLab L) and takes the median chroma ratio, ends left out. `Why.sentences()` turns that
  into four sentences: hue, lightness, vividness (four grades: under 0.6, under 0.9, up to 1.1, above), your step.
- The chart is lightness per step: yours solid with dots in the step colors, the two neighbors dashed and dotted,
  drawn at true pixel size so labels stay 16px. It is drawn only when the line is open.
- An authored ramp says it is the palette's own and shows no chart; a near-gray color says there is nothing to
  compare.
- Evidence behind "the ramp bends near step S to pass through your color": over 2,304 ramps (16 palettes, 24 hues,
  3 lightnesses, 2 vividness levels), when any step falls outside its neighbors' lightness, your step is one of
  them in 791 of 803 ramps, and 85% of all such steps are within two steps of yours.
- Checked: `check.js` section 7 (224 ramps, sentences agree with the numbers); headless Chrome, 16 palettes x 5
  colors x 2 modes at 1440 and 390: no text under 16px, no clipped chart labels, no sideways scroll, 0 page errors.

Also: the shuffle's back button now reads "‹ Previous", matching its accessible name (review item T1).

For the reviewer
- "Because your color is" for vividness is a reading of the engine (`seedMap` carries the seed's chroma ratio), and
  the measured ratio tracks `sRaw` closely but not always (Carbon #D0A215 Blend: sRaw 0.98, measured 0.87).
- No ΔE and no numbers beyond step counts on the face. No jargon intended: check "vivid" and "muted".
- Not done: real screen reader; the chart has an aria-label but no data table.

## "Why" revision 2: chart is vividness against lightness; review fixes W1 to W4 (2026-12-07, Chris + Fable)

- Chart (Chris: "a lot less interesting than the first version"): the first sketch plotted chroma against lightness
  and the build had drifted to lightness per step, where neighbors differ by a median 0.008 L, so three lines lay on
  top of each other. Now each step is a dot at (lightness, chroma): your ramp solid, the two neighbors dashed and
  dotted with small dots in their own colors, a drop line and "yours, 600" under your step. "Lighter" and "Darker"
  sit on their own row, so labels cannot overlap (0 overlaps over 224 states x 2 widths, incl. #F1E4FA at 390).
- W1 Blend changes vividness only. The bend reason is given in both modes ("to keep your color's lightness"), and a
  blended color reads "Blend changed how vivid your color is, not how light: it became #1C2960 at step 950."
  `check.js` asserts a blended color's lightness moves under 0.005.
- W2 "a little more muted" is now "more muted". W3 "near step" is now "around step".
- W4 Removed the hue sentence (the compass says it) and the "your color is step S, unchanged" sentence (the ramp row
  says it). Two sentences normally, three when Blend changed the color.

## "Why" revision 3: review lows Y1 to Y3 (2026-12-08)

- Y1 The chart key no longer claims the ramp "takes its shape from those two, raised or lowered": false for 199 of
  12,016 ramps and whenever Blend moved the color. The key now only says what the marks are.
- Y2 "Blend changed how vivid your color is" is said only in Blend mode (the engine's 8-bit rounding triggered it in
  2 of 6,008 Exact ramps).
- Y3 The chart's aria-label no longer repeats the sentences printed above it.
- Y4 (Radix ramps can double back on the chart) noted, no action: Radix is parked.

## Chart colors (dusty.js), added 16 Dec

Chris liked the chart colors on OpenRouter's usage chart and chose "borrow the recipe, not the colors". The proposal, with the measurements behind it, is in project files `dusty-chart/` (page: "Dusty chart colors proposal"). He picked "6 + Others".

**What it is.** One closed line under the ramps, "Chart colors". Opened, it shows six series and Others on the background being measured, with a sentence on how many stay apart for color-blind viewers, a "blue-yellow" checkbox (off by default, as decided 7 Dec) and Copy CSS (`--chart-1` .. `--chart-6`, `--chart-others`). Each swatch copies its hex.

**Recipe** (`dusty.js`, no DOM, no engine change):
- Each series is one of the palette's own ramps read at a lightness of 0.72 (dark) or 0.60 (light), plus or minus 0.10, in five levels. Chroma is capped at 0.12. A ramp quieter than 0.06 at that lightness is skipped.
- Your color goes first: your ramp, as shown, read at the centre lightness.
- Then the farthest reading from those already chosen, one per ramp, then swaps while the closest pair improves, then farthest-first order again.
- Two series under 20 degrees apart in hue count as not distinct. Otherwise the closest pair is the smallest ΔE OK x100 over normal, protan and deutan vision (and tritan when the box is ticked), using builder.js's Machado simulation. 8 is distinct, the same bar as v2's ChartSeq.
- Others is the palette neutral read 0.24 toward the background, chroma at most 0.03.

**Why lightness may drift.** With every series at exactly one lightness, at most 4 stay apart under deuteranopia: it flattens the red-green axis, which leaves only blue-yellow. OpenRouter's own set spans L 0.60 to 0.77.

**check.js section 8** recounts each plan from its hexes. All 16 palettes x 4 seeds x Exact/Blend x light/dark (256 plans): six stay apart in 110 of 128 dark and 109 of 128 light. The rest reach 5 (one reaches 4), mostly Meridian, which has only 6 ramps; the page says how many. No series is under Lc 30. Others is too close to a series in 4 plans, all Meridian Light, and the page says so. Ticking blue-yellow lowers the count in 60 plans. Slowest plan about 30ms. The plan is worked out only while the line is open and not mid-drag.

**Not done:** no chart drawn (swatches only, the smallest form); not reviewed by Fable; not checked in Safari or with a screen reader.

## PaletteDNA Dusty, the original palette (added 16 Dec)

Chris chose an original palette in its own file, with these defaults (cards, 16 Dec). The draft review page is "PaletteDNA Dusty draft", and the generator is in project files `dusty-palette/orig.js`.

- `palettes-original.js` is loaded after `palettes.js` and appends one entry, `dna-dusty`, if it isn't already there. `palettes.js` and live v2 are untouched.
- It has 12 fixed-hue OKLCH ramps (h 10, 45, 70, 110, 142, 172, 202, 236, 260, 285, 318, 346) with steps 50 to 950. Lightness is the same on every ramp at each step (0.975 down to 0.21, with 400 at 0.72). Chroma peaks at 0.12. The neutral is slate (h 250, C 0.010). Backgrounds are #FBFBFC and #090A0B. Text steps are 700 on light and 200 on dark, which reach Lc 82+ and 81+ on every ramp.
- `status` holds a livelier red, green and yellow for UI states. The page shows them as extra rows under the neutral, only for this palette. They are kept OUT of `ramps` on purpose. Inside, the hold-out fit drops from 0.20 to 0.37, and Blend takes #E5484D to chroma 0.16 instead of 0.12, which breaks the dusty look.
- check.js runs every palette, so it covers this one automatically. Section 9 checks that it is added once and that the other 16 are byte-identical, plus its steps, chroma, hue spacing, text steps, fit and the Blend chroma.
- Hues were tuned so 6 chart series stay apart. Eight series held for only 77 of 240 untuned colors, so 8 is not claimed.
- `showRamps: true` makes the page show all 12 Dusty ramps as rows (Chris, 16 Dec), between Slate and the status rows, each with its hue and copy buttons. When you switch to a palette without these rows, the page hides them (`sec.hidden`).

## Wada pairings (wada.js), added 18 Dec

Chris, 17-18 Dec: "Love the Ramps from Wada", then "Go for it". One closed line, **Wada pairings**, under Chart colors. It is only worked out while open.

- Data: Sanzo Wada, *A Dictionary of Color Combinations* (1933-34): 159 colors, 348 sets of 2, 3 and 4. Taken from mattdesl/dictionary-of-colour-combinations (MIT, notice in wada.js), which forks dblodorn/sanzo-wada and converts CMYK through SWOP v2. Wada died in 1967, so his own work is public domain in Japan from 2018. Japan's life+70 extension was not retroactive. The names come from Ridgway (1912). Nothing from Seigensha's edition is used.
- Your color is the anchor step of your ramp. The page finds the nearest Wada color and shows every set that holds it, using Back and Next. Sets the palette already covers come first, then the ones closest to the book. Past ΔE 8 the line says these are sets for a nearby color.
- Each other color is the nearest palette step (color ramps and the default neutral, no step used twice), but only if that step is within ΔE 6 **and keeps Wada's color**: at least 60% of his chroma and within 25° of his hue. Grays under chroma 0.03 are exempt. Otherwise it gets a **new ramp** built from Wada's color the way the page builds yours (seedMap -> genAnchors, "Through your color"), in the palette's style. Example: Radix's Artemesia Green was Gray 9 (ΔE 4, green lost). It is now its own sage ramp, ΔE 0.
- Under the set: a thin strip as printed in the book, then the ramps the set asks for. Yours comes first, and a palette ramp shows once with its steps outlined. A new ramp says which step it replaced. The line has Copy hex list and Copy ramps as CSS.
- Red-green note: the chart's bar (ΔE 8 under protan and deutan). Sets that fail are still shown, because Wada pairs complements on purpose, and the note says not to rely on color alone.
- check.js section 10: data counts, Artemesia in Radix, every color is a painted step or its new ramp's anchor, no step used twice, ramps mark real steps. The section fails if the keep-his-color rule is removed. Measured: 32% of colors get a new ramp, median match ΔE 2.4, 67% of sets pass red-green.
- Study and prototype: project files wada/ (proposal page, wada/proto/). Backup before this change: v27-before-wada/.
- 18 Dec, Chris: "add below the reference ramps with Wada added before them". While Wada pairings is open, the new ramps of the set shown also join the stage as full rows named "Wada <color>", with badges, Copy CSS and @theme. They sit after the palette's ramps and before any status rows, and follow Back/Next. Closing the line removes them. Chart colors don't use them. Backup: v28-before-wada-rows/.
- 18 Dec, Chris: "instead of back next, can we show n to 10 options in color?" Back and Next are replaced by up to 10 sets shown at once, each a small strip of its colors labeled "Set N", with "· k new" when it needs new ramps. They're ordered palette-covered first, then closest. Clicking one selects it, which updates the line and the Wada rows in the stage. When a Wada color has more than 10 sets, the intro says the ten closest are shown.
- 18 Dec, Chris: the Wada rows "should stay". Once Wada pairings has been opened, the picked set's new ramps stay in the stage after the line closes. A new color or palette falls back to that color's first set. A reload starts without them, since there's no URL state yet.
- 18 Dec, Chris: keep the pick in the link. S.wada holds the picked set's book number (for example ?wada=75). A link with it shows that set's Wada rows on load, with no need to open the line. When the color changes and its sets don't include it, it follows the new color's first set. Undo restores it along with the color.
