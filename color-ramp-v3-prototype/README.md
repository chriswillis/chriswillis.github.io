# Color Ramp v3 prototype: consequence diffs (idea 3), revision 3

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
