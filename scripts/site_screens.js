// Screenshots of the live site (used to check things this repo's dev box can't load, e.g. TradingView data).
const { chromium } = require('playwright');
(async () => {
  const base = 'https://aidangold15.github.io/capitol-tape/';
  const b = await chromium.launch();
  for (const [name, path, w] of [['ticker-1440', 'ticker.html?t=NVDA', 1440], ['ticker-390', 'ticker.html?t=NVDA', 390], ['ticker-5y-1440', 'ticker.html?t=MSFT', 1440]]) {
    const p = await b.newPage({ viewport: { width: w, height: 1000 }, deviceScaleFactor: w < 500 ? 2 : 1 });
    await p.goto(base + path + '&v=' + Date.now(), { waitUntil: 'networkidle' }).catch(() => {});
    if (name.includes('5y')) { await p.click('#tl-toggle [data-r="60M"]').catch(() => {}); }
    await p.waitForTimeout(8000);
    const el = await p.$('.tv-wrap');
    if (el) { await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: `shots/${name}.png` }); }
    await p.close();
  }
  await b.close();
})();
