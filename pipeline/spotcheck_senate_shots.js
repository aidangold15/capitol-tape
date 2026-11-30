// Helper for spotcheck_senate.py: opens each saved Senate report page in a browser,
// reads the requested table row as displayed, and screenshots it.
const fs = require('fs');
const { chromium } = require('playwright');

const items = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  const results = [];
  for (const it of items) {
    await page.goto('file://' + it.file);
    let found = null;
    for (const row of await page.$$('table tr')) {
      const cells = await row.$$eval('td', (tds) => tds.map((td) => td.innerText.replace(/\s+/g, ' ').trim()));
      if (cells.length >= 8 && cells[0] === String(it.row)) {
        await row.screenshot({ path: it.png });
        found = { cells };
        break;
      }
    }
    results.push({ id: it.id, cells: found ? found.cells : null });
  }
  fs.writeFileSync(process.argv[3], JSON.stringify(results));
  await browser.close();
})();
