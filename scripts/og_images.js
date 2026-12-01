// Link-preview images (1200x630) for Open Graph / Twitter cards.
//   docs/og/home.jpg         the site
//   docs/og/m/{bioguide}.jpg one per member (photo, name, seat, trade count)
// Only members whose displayed details changed are re-rendered (docs/og/manifest.json).
// Usage: node scripts/og_images.js            (run from the repo root, after pipeline.site_data)
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { chromium } = require('playwright');

const D = 'docs/data';
const OUT = 'docs/og';
const meta = JSON.parse(fs.readFileSync(`${D}/meta.json`, 'utf8'));
const members = JSON.parse(fs.readFileSync(`${D}/members.json`, 'utf8'));
const recent = JSON.parse(fs.readFileSync(`${D}/recent.json`, 'utf8'));
const tickers = JSON.parse(fs.readFileSync(`${D}/tickers.json`, 'utf8'));
const manifestPath = `${OUT}/manifest.json`;
const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : {};
const only = process.argv[2]; // optional: one bioguide id, for testing

const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia', PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands', AS: 'American Samoa', MP: 'Northern Mariana Islands' };
const PARTY = { D: 'Democrat', R: 'Republican', I: 'Independent' };
const PC = { D: '#7f9fd6', R: '#d58a80', I: '#a3aab2' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const num = (n) => Number(n).toLocaleString('en-US');
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const my = (iso) => `${MON[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
const money = (n) => (n >= 1e6 ? '$' + (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M' : '$' + Math.round(n / 1e3) + 'K');
const initials = (name) => name.replace(/[^A-Za-z ]/g, '').split(' ').filter((w) => w && !/^(Jr|Sr|II|III|IV)$/.test(w)).filter((_, i, a) => i === 0 || i === a.length - 1).map((w) => w[0]).join('');

const BASE = `<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@500;600&family=IBM+Plex+Sans:wght@400;500;600&display=block" rel="stylesheet">
<style>
*{box-sizing:border-box;margin:0}
body{width:1200px;height:630px;background:#0b0e11;color:#eef1f4;font-family:'IBM Plex Sans',sans-serif;position:relative;overflow:hidden}
.mono{font-family:'IBM Plex Mono',monospace}
.top{position:absolute;left:64px;top:52px;display:flex;align-items:center;gap:14px;font-weight:600;font-size:26px;letter-spacing:.02em}
.mark{width:30px;height:30px;border:3.5px solid #d9b46a;position:relative}
.mark:before,.mark:after{content:'';position:absolute;left:5px;right:5px;height:3.5px;background:#d9b46a}
.mark:before{top:6px}.mark:after{top:14px}
.foot{position:absolute;left:64px;right:64px;bottom:44px;display:flex;justify-content:space-between;color:#959fa9;font-size:20px}
.rule{position:absolute;left:64px;right:64px;bottom:96px;height:1px;background:#242b33}
</style></head><body>`;

function homeHTML() {
  const seen = new Set();
  const rows = recent.filter((t) => t.kind !== 'paper' && t.asset === 'Stock' && t.ticker && members[t.member] && !seen.has(t.member) && seen.add(t.member)).slice(0, 4);
  const row = (t) => {
    const m = members[t.member];
    const logo = tickers[t.ticker] && tickers[t.ticker].logo ? `<img src="https://logoapi.sh/ticker/${encodeURIComponent(t.ticker)}.svg?shape=square" style="width:34px;height:34px;border-radius:6px;background:#fff;padding:2px">` : `<span class="mono" style="width:34px;height:34px;border-radius:6px;background:#1f252c;display:grid;place-items:center;font-size:13px">${esc(t.ticker.slice(0, 3))}</span>`;
    return `<div style="display:flex;align-items:center;gap:16px;padding:14px 0;border-bottom:1px solid #242b33">
      <div style="width:44px;height:44px;border-radius:50%;padding:2px;background:${PC[m.party]}"><img src="https://unitedstates.github.io/images/congress/225x275/${t.member}.jpg" style="width:100%;height:100%;border-radius:50%;object-fit:cover;border:2px solid #0b0e11;background:#1f252c"></div>
      <div style="flex:1;min-width:0"><div style="font-size:21px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(m.name)}</div><div style="font-size:16px;color:#959fa9">${m.chamber} · ${m.state}</div></div>
      ${logo}<span class="mono" style="font-size:20px;font-weight:600;width:72px">${esc(t.ticker)}</span>
      <span style="font-size:16px;font-weight:600;padding:4px 10px;border-radius:4px;${t.type === 'Buy' ? 'color:#43c595;background:rgba(67,197,149,.13)' : 'color:#f0715f;background:rgba(240,113,95,.13)'}">${t.type === 'Buy' ? 'Buy' : 'Sell'}</span></div>`;
  };
  return `${BASE}<div class="top"><span class="mark"></span>Capitol Tape</div>
  <div style="position:absolute;left:64px;top:150px;width:560px">
    <div style="font-size:56px;line-height:1.08;font-weight:600;letter-spacing:-.02em">Every stock trade Congress discloses.</div>
    <div style="margin-top:22px;font-size:24px;color:#bcc4cc;line-height:1.4">House and Senate filings since 2020, read from the official reports and updated daily.</div>
    <div style="margin-top:30px;display:flex;gap:40px"><div><div class="mono" style="font-size:40px;font-weight:500">${num(meta.trades)}</div><div style="color:#959fa9;font-size:18px">trades</div></div><div><div class="mono" style="font-size:40px;font-weight:500">${num(meta.members)}</div><div style="color:#959fa9;font-size:18px">members</div></div></div>
  </div>
  <div style="position:absolute;right:64px;top:132px;width:470px"><div style="color:#959fa9;font-size:18px;margin-bottom:4px">Latest disclosed</div>${rows.map(row).join('')}</div>
  <div class="rule"></div><div class="foot"><span>Amounts are disclosed as ranges · Not financial advice</span><span>aidangold15.github.io/capitol-tape</span></div></body></html>`;
}

function memberHTML(id, m, stats) {
  const seat = m.chamber === 'House' ? `${STATES[m.state] || m.state}${m.district ? `, District ${m.district}` : ', at-large'}` : `${STATES[m.state] || m.state}, U.S. Senate`;
  const title = m.chamber === 'Senate' ? 'Sen.' : 'Rep.';
  const photo = m.photo === false ? '' : `<img src="https://unitedstates.github.io/images/congress/450x550/${id}.jpg" onerror="this.remove()" style="position:absolute;inset:6px;width:calc(100% - 12px);height:calc(100% - 12px);border-radius:50%;object-fit:cover;border:5px solid #0b0e11">`;
  return `${BASE}<div class="top"><span class="mark"></span>Capitol Tape</div>
  <div style="position:absolute;left:64px;top:150px;width:300px;height:300px;border-radius:50%;padding:6px;background:${PC[m.party] || '#5f6b77'}">
    <div style="width:100%;height:100%;border-radius:50%;border:5px solid #0b0e11;background:#1f252c;display:grid;place-items:center;font-size:96px;font-weight:600;color:#bcc4cc">${esc(initials(m.name))}</div>${photo}</div>
  <div style="position:absolute;left:420px;right:64px;top:150px">
    <div style="font-size:22px;color:#bcc4cc">${m.until ? 'Former member' : m.chamber === 'Senate' ? 'U.S. Senator' : 'U.S. Representative'}</div>
    <div style="font-size:${m.name.length > 22 ? 54 : 64}px;line-height:1.05;font-weight:600;letter-spacing:-.02em;margin-top:8px">${title} ${esc(m.name)}</div>
    <div style="font-size:24px;color:#bcc4cc;margin-top:14px"><span style="color:${PC[m.party]}">${PARTY[m.party] || ''}</span> · ${esc(seat)}</div>
    <div style="display:flex;gap:48px;margin-top:40px">
      <div><div class="mono" style="font-size:52px;font-weight:500">${num(stats.n)}</div><div style="color:#959fa9;font-size:19px">trades disclosed${stats.since ? ` since ${stats.since}` : ''}</div></div>
      ${stats.top ? `<div><div class="mono" style="font-size:52px;font-weight:500">${esc(stats.top)}</div><div style="color:#959fa9;font-size:19px">most traded stock</div></div>` : ''}
    </div>
  </div>
  <div class="rule"></div><div class="foot"><span>From official STOCK Act filings · amounts are ranges · not financial advice</span><span>Capitol Tape</span></div></body></html>`;
}

function memberStats(id) {
  const f = `${D}/m/${id}.json`;
  const ts = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).filter((t) => t.kind !== 'paper') : [];
  const c = {};
  for (const t of ts) if (t.ticker && t.asset === 'Stock') c[t.ticker] = (c[t.ticker] || 0) + 1;
  const top = Object.keys(c).sort((a, b) => c[b] - c[a])[0] || null;
  const first = ts.reduce((a, t) => (t.disclosed < a ? t.disclosed : a), '9999');
  return { n: ts.length, top, since: first < '9999' ? my(first) : null };
}

(async () => {
  fs.mkdirSync(`${OUT}/m`, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  const render = async (html, file) => {
    await page.setContent(html, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file, type: 'jpeg', quality: 84 });
  };
  if (!only) await render(homeHTML(), `${OUT}/home.jpg`);
  let made = 0;
  for (const [id, m] of Object.entries(members)) {
    if (only && id !== only) continue;
    const stats = memberStats(id);
    const key = crypto.createHash('sha1').update(JSON.stringify([m.name, m.party, m.state, m.district, m.chamber, m.until, m.photo, stats, 3])).digest('hex');
    const file = `${OUT}/m/${id}.jpg`;
    if (!only && manifest[id] === key && fs.existsSync(file)) continue;
    await render(memberHTML(id, m, stats), file);
    manifest[id] = key;
    made++;
  }
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  await browser.close();
  console.log(`preview images: home${only ? ' skipped' : ''}, ${made} member image(s) rendered`);
})();
