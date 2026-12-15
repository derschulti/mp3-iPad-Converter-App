// Erzeugt die PNG-Icons aus icons/icon.svg (benötigt Playwright). Aufruf: node tests/make-icons.js
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
(async () => {
  const svg = fs.readFileSync(path.join(__dirname, '../icons/icon.svg'), 'utf8');
  const b = await chromium.launch(); const p = await b.newPage();
  for (const s of [180, 192, 512]) {
    await p.setViewportSize({ width: s, height: s });
    await p.setContent(`<body style="margin:0">${svg.replace('<svg', `<svg width="${s}" height="${s}"`)}</body>`);
    await p.screenshot({ path: path.join(__dirname, `../icons/icon-${s}.png`) });
  }
  await b.close();
})();
