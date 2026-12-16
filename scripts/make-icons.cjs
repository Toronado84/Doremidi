// Renders public/icon.svg to the PNG sizes Android needs for install.
// Run once after changing the icon: node scripts/make-icons.cjs (uses the pre-installed Playwright).
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

(async () => {

const svg = readFileSync('public/icon.svg', 'utf8');
const browser = await chromium.launch();
for (const [name, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512]]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>html,body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  await page.screenshot({ path: `public/${name}`, omitBackground: false });
  await page.close();
}
await browser.close();
})();
