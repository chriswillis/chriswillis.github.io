// Builds og-color-ramp-v3.png at the repository root from ramp-v3.html. Serve the repository root first:
//   python3 -m http.server 8000
// then, from a folder where Playwright is installed:
//   node reviews/color-tools/social/capture-v3.cjs http://localhost:8000
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://localhost:8000';
const root = path.join(__dirname, '../../..');
(async () => {
  const b = await chromium.launch();
  const q = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1, colorScheme: 'light' });
  await q.goto(`${base}/reviews/color-tools/social/ramp-v3.html`, { waitUntil: 'networkidle' });
  await q.waitForFunction(() => document.body.dataset.ready === '1', null, { timeout: 30000 });
  await q.waitForTimeout(500);
  await q.screenshot({ path: path.join(root, 'og-color-ramp-v3.png') });
  await b.close();
})();
