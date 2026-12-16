// Builds og-color-ramp-v3.png (1200x630) at the repository root: a crop of the live v3 page in dark mode,
// #E5484D in PaletteDNA Dusty, showing the hue compass and the nearest-color chips beside the ramps and their text bands.
// Serve the repository root first:
//   python3 -m http.server 8000
// then, from a folder where Playwright is installed:
//   node reviews/color-tools/social/capture-v3.cjs http://localhost:8000
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8000';
const root = path.join(__dirname, '../../..');
const W = 1200, H = 630, PAD = 14;
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  await ctx.addInitScript(() => { try { localStorage.setItem('theme', 'dark'); } catch (e) {} });
  const url = `${base}/color-ramp-v3-prototype/index.html?pal=dna-dusty&bg=dark&color=%23E5484D`;
  // Measure the crop at scale 1: from the left column's edge to the result panel's right edge, starting at the compass.
  let p = await ctx.newPage();
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  const box = await p.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    const side = r('.side'), res = r('#result'), cmp = r('.compass');
    return { x: side.left, right: res.right, y: cmp.top + window.scrollY };
  });
  await ctx.close();
  const x = box.x - PAD, w = box.right + PAD - x, h = w * H / W, y = box.y - PAD;
  // Render again at the scale that makes the crop exactly 1200 px wide.
  const c2 = await b.newContext({ viewport: { width: 1400, height: Math.ceil(y + h + 40) }, deviceScaleFactor: W / w, colorScheme: 'dark' });
  await c2.addInitScript(() => { try { localStorage.setItem('theme', 'dark'); } catch (e) {} });
  p = await c2.newPage();
  await p.goto(url, { waitUntil: 'networkidle' });
  await p.waitForTimeout(800);
  await p.screenshot({ path: path.join(root, 'og-color-ramp-v3.png'), clip: { x, y, width: w, height: h } });
  await b.close();
})();
