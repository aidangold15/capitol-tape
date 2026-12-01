/* Shared helpers, page chrome (header, notes, footer), tooltip and charts. */
(function () {
  'use strict';
  const DAY = 86400000;
  let D = { today: new Date().toISOString().slice(0, 10), members: [], trades: [], noLogo: [] };
  let TODAY = Date.parse(D.today);
  let byId = {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const STATES = { AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas', CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware', FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois', IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana', ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan', MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana', NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey', NM: 'New Mexico', NY: 'New York', NC: 'North Carolina', ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon', PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina', SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah', VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia', WI: 'Wisconsin', WY: 'Wyoming', DC: 'District of Columbia', PR: 'Puerto Rico', GU: 'Guam', VI: 'U.S. Virgin Islands', AS: 'American Samoa', MP: 'Northern Mariana Islands' };
  const PARTY = { D: 'Democrat', R: 'Republican', I: 'Independent' };

  // Company logos: logoapi.sh (no key, no credit required). Our initials tile is the fallback.
  const LOGOS_ON = !/[?&]logos=0/.test(location.search);

  // ---------- formatting ----------
  function money(n) {
    if (n >= 1e6) return '$' + (Math.round(n / 1e5) / 10).toString().replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  const range = (t) => t.amountLo == null ? 'Not stated' : t.amountHi == null ? 'Over ' + money(t.amountLo - 1) : t.amountLo === t.amountHi ? money(t.amountLo) : money(t.amountLo) + '–' + money(t.amountHi);
  const full = (n) => '$' + Number(n).toLocaleString('en-US');
  const fullRange = (t) => t.amountLo == null ? 'Amount not stated' : t.amountHi == null ? `Over ${full(t.amountLo - 1)}` : t.amountLo === t.amountHi ? `Exactly ${full(t.amountLo)}` : `${full(t.amountLo)} to ${full(t.amountHi)}`;
  function date(s, opt) {
    const [y, m, d] = s.split('-').map(Number);
    if (opt === 'long') return `${MONTH[m - 1]} ${d}, ${y}`;
    if (opt === 'my') return `${MON[m - 1]} ${y}`;
    return MON[m - 1] + ' ' + d + (opt === 'y' || y !== 2026 ? ', ' + y : '');
  }
  const ago = (s) => Math.round((TODAY - Date.parse(s)) / DAY);
  const agoText = (s) => { const n = ago(s); return n === 0 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago'; };
  const pad = (n) => String(n).padStart(2, '0');
  const seat = (m) => (m.chamber === 'House' ? `${m.party}-${m.state}-${m.district ? pad(m.district) : 'AL'}` : `${m.party}-${m.state}`);
  const title = (m) => (m.chamber === 'Senate' ? 'Sen.' : 'Rep.');
  const ord = (n) => n + (['th', 'st', 'nd', 'rd'][(n % 100 - 20) % 10] || ['th', 'st', 'nd', 'rd'][n % 100] || 'th');
  const place = (m) => (m.chamber === 'House' ? `${STATES[m.state] || m.state}, ${m.district ? ord(m.district) + ' District' : 'At-large'}` : `${STATES[m.state] || m.state}, U.S. Senate`);
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : Math.round((s[h - 1] + s[h]) / 2); };
  const plural = (n, w, p) => `${Number(n).toLocaleString('en-US')} ${n === 1 ? w : (p || w + 's')}`;
  const verb = (t) => (t.type === 'Buy' ? 'Bought' : t.type === 'Sell' ? 'Sold' : 'Exchanged');
  const OWNER = { Self: 'the member', Spouse: 'their spouse', Joint: 'the member and spouse jointly', Child: 'a dependent child' };

  // Amount brackets → 1–5 size steps.
  const BRACKETS = [[15000, 1, 'under $15K'], [50000, 2, '$15K–$50K'], [250000, 3, '$50K–$250K'], [1000000, 4, '$250K–$1M'], [Infinity, 5, 'over $1M']];
  const step = (t) => (t.amountLo == null ? 1 : BRACKETS.find((b) => (t.amountHi == null ? Infinity : t.amountHi) <= b[0])[1]);
  const meter = (n) => `<span class="meter" aria-hidden="true">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'f' : ''}"></i>`).join('')}</span>`;
  const amount = (t) => `<span class="amt" data-tip="${esc(`<span class='tip-h'>${fullRange(t)}</span>Members only report a range, not the exact amount. The bars show the size: ${step(t)} of 5.`)}">${meter(step(t))}<span class="num">${range(t)}</span></span>`;
  const sizeLegend = () => `<span>Amount size:</span>${BRACKETS.map((b) => `<span>${meter(b[1])}${b[2]}</span>`).join('')}`;

  // ---------- pictures ----------
  const SIL = 'assets/silhouette.svg';
  // Pictures: the initials / ticker tile shows at once; the real image fades in on top when it has loaded.
  // The first images on a page load eagerly with high priority (above the fold); the rest lazily.
  let imgCount = 0;
  const imgAttrs = () => (imgCount++ < 16 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"');
  const ONLOAD = `onload="this.classList.add('on');this.parentNode.classList.add('has-img')" onerror="this.remove()"`;
  function avatar(m, size) {
    const ini = m.name.replace(/[^A-Za-z ]/g, '').split(' ').filter((w) => w && !/^(Jr|Sr|II|III|IV)$/.test(w)).map((w) => w[0]).filter((_, i, a) => i === 0 || i === a.length - 1).join('').slice(0, 2);
    const src = m.bioguide ? `https://unitedstates.github.io/images/congress/225x275/${m.bioguide}.jpg` : SIL;
    const img = m.photo === false ? '' : `<img src="${src}" alt="" decoding="async" ${imgAttrs()} ${ONLOAD}>`;   // no official photo yet: initials only
    return `<span class="av av-${size} p-${m.party}" title="${esc(PARTY[m.party])}"><span class="ini" style="font-size:${Math.max(13, Math.round(size * .34))}px">${ini}</span>${img}</span>`;
  }
  const HUES = [210, 160, 30, 280, 350, 190, 120, 50, 240, 0];
  function logo(ticker, size) {
    if (!ticker) return `<span class="logo logo-${size}" aria-hidden="true" style="color:var(--text-3)">—</span>`;
    let h = 0; for (const c of ticker) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const hue = HUES[h % HUES.length];
    const letters = ticker.replace(/[^A-Z0-9]/gi, '').slice(0, size <= 24 || ticker.length > 3 ? 2 : 3);
    const img = !LOGOS_ON || (D.noLogo || []).includes(ticker) ? ''
      : `<img src="https://logoapi.sh/ticker/${encodeURIComponent(ticker)}.svg?shape=square" alt="" decoding="async" ${imgAttrs()} ${ONLOAD}>`;
    return `<span class="logo logo-${size}" aria-hidden="true" style="background:hsl(${hue} 18% 22%);color:hsl(${hue} 30% 82%)"><span>${letters}</span>${img}</span>`;
  }
  const SIDE_TIP = {
    Buy: 'Bought this asset.',
    Sell: 'Sold all of this holding.',
    Partial: 'Sold part of this holding, not all of it.',
    Exchange: 'Swapped one holding for another, for example shares received in a merger. Not a buy or a sell.',
  };
  const sideKey = (t) => (t.type === 'Sell' && t.partial ? 'Partial' : t.type);
  const side = (t) => `<span class="side ${t.type}" data-tip="${esc(SIDE_TIP[sideKey(t)] || '')}">${t.type === 'Sell' && t.partial ? 'Partial sale' : t.type}</span>`;
  const amended = (t) => {
    const latest = esc(t.filings ? t.filings[t.filings.length - 1] : t.url);
    if (t.addedInAmendment) {
      const tip = `This trade first appeared in an amendment filed ${date(t.disclosed, 'y')}. It may have been in the original report under different wording, so to be fair we count the days from the original report${t.origDate ? ` (${date(t.origDate, 'y')})` : ''}.`;
      return `<a class="badge amend" href="${latest}" target="_blank" rel="noopener" data-tip="${esc(tip)}">Added in an amendment</a>`;
    }
    if (!(t.amended || (t.filings && t.filings.length > 1))) return '';
    const tip = t.amended
      ? `The member filed an amendment for this trade${t.correction ? ` (${t.correction})` : ''}. We show the corrected version once and count days from the first report. The report date links to the original; this tag links to the amendment.`
      : `This trade was reported in ${t.filings.length} separate filings. We show it once and count days from the first report. The report date links to the first filing; this tag links to the ${t.filings.length > 2 ? 'latest' : 'second'}.`;
    return `<a class="badge amend" href="${latest}" target="_blank" rel="noopener" data-tip="${esc(tip)}">${t.amended ? 'Amended' : t.filings.length > 2 ? `Reported ${t.filings.length} times` : 'Reported twice'}</a>`;
  };
  const isTrade = (t) => t.kind !== 'paper';
  const hasDays = (t) => t.days != null;
  const sumRange = (ts) => {
    const lo = ts.reduce((a, t) => a + (t.amountLo || 0), 0), open = ts.filter((t) => t.amountLo != null && t.amountHi == null).length;
    const hi = ts.reduce((a, t) => a + (t.amountHi ?? t.amountLo ?? 0), 0);
    return { lo, hi, open, text: `${money(lo)} to ${open ? 'over ' : ''}${money(hi)}`,
      tip: `Members only report each trade as a range, so the true total is somewhere in between.${open ? ` ${plural(open, 'trade was', 'trades were')} reported as “over $50,000,000”, which has no upper limit, so the top figure is a minimum.` : ''}` };
  };
  function stock(t, size, opts = {}) {
    const name = t.ticker ? `<a class="tk" href="ticker.html?t=${t.ticker}">${t.ticker}</a>` : '';
    const co = (t.detail ? `${t.company} (${t.detail})` : t.company) || 'Asset not named in filing';
    const kind = t.asset !== 'Stock' ? `<span class="kind">${t.asset === 'Fund' ? 'Fund' : t.asset}</span>` : '';
    if (!t.ticker) {
      return `<div class="stock">${assetIcon(size || 28)}<div class="stock-t col"><span class="co noticker" title="${esc(co)}">${esc(co)}</span><span class="kind" data-tip="${esc('The filing names this asset but gives no ticker symbol (common for bonds, private companies, structured notes and some foreign shares).')}">No ticker in filing${opts.noKind || t.asset === 'Stock' ? '' : ' · ' + (t.asset === 'Fund' ? 'Fund' : t.asset)}</span></div></div>`;
    }
    return `<div class="stock">${logo(t.ticker, size || 28)}<div class="stock-t">${name}<span class="co" title="${esc(co)}">${esc(co)}</span>${opts.noKind ? '' : kind}</div></div>`;
  }
  // Neutral icon for assets with no ticker: a simple document shape.
  const assetIcon = (size) => `<span class="logo logo-${size} asset-ico" aria-hidden="true"><svg width="${Math.round(size * .5)}" height="${Math.round(size * .58)}" viewBox="0 0 12 14" fill="none" stroke="currentColor" stroke-width="1.3"><path d="M1.5 1h6l3 3v9h-9z"/><path d="M3.5 6.5h5M3.5 9h5"/></svg></span>`;
  // Search text for a member: name, official name, first name and nickname, state code and state name.
  const memberHay = (m) => [m.name, m.officialName, m.first, m.nickname, m.state, STATES[m.state], m.chamber].filter(Boolean).join(' ').toLowerCase();
  function matchesQuery(q, m, t) {
    if (!q) return true;
    if (/^[a-z]{2}$/.test(q) && STATES[q.toUpperCase()]) return m.state === q.toUpperCase() || (t && (t.ticker || '').toLowerCase() === q);
    return (memberHay(m) + ' ' + (t ? ((t.ticker || '') + ' ' + (t.company || '')) : '')).toLowerCase().includes(q);
  }
  function who(m, size, opts = {}) {
    const sub = opts.sub != null ? opts.sub : `${m.chamber} · <span class="party ${m.party}">${seat(m)}</span>${m.until ? ' · Former' : ''}`;
    return `<div class="who">${avatar(m, size || 36)}<div class="who-t"><a class="who-name" href="member.html?id=${m.id}">${opts.title ? title(m) + ' ' + esc(m.name) : esc(m.name)}</a><span class="who-sub">${sub}</span></div></div>`;
  }
  function rankStock(t, sub) {
    return `<div class="rk">${logo(t.ticker, 32)}<div class="rk-t"><a class="tk" href="ticker.html?t=${t.ticker}">${t.ticker}</a><span class="co">${esc(t.company)}${sub ? ' · ' + sub : ''}</span></div></div>`;
  }
  function days(t) {
    if (t.outsideTerm) return `<span class="c3" data-tip="${esc('This trade is dated outside the member’s time in office (for example, just before they took office), so the 45-day reporting rule may not apply. Not included in the 45-day counts.')}">Outside term</span>`;
    if (t.days == null) return `<span class="c3" data-tip="${esc("The trade date in this filing looks like a typo (for example, after the report date), so we can't count the days. Not included in the counts of trades reported after 45 days.")}">Date unclear</span>`;
    const cls = t.days > 45 ? 'late' : t.days >= 40 ? 'near' : '';
    const tip = t.days > 45 ? `Reported <b>${t.days} days</b> after the trade, which is more than 45 days after the trade. The STOCK Act asks for reports within 45 days.`
      : t.days >= 40 ? `Reported <b>${t.days} days</b> after the trade, close to 45 days. The STOCK Act asks for reports within 45 days.` : `Reported <b>${t.days} days</b> after the trade. The STOCK Act asks for reports within 45 days.`;
    return `<span data-tip="${esc(tip)}"><span class="num ${cls}">${t.days}</span>${t.days > 45 ? '<span class="late-tag">45+ days</span>' : ''}</span>`;
  }
  const info = (text) => `<i class="info" tabindex="0" role="img" aria-label="More info" data-tip="${esc(text)}">i</i>`;
  const tradeSentence = (t, m) => `<span class="tip-h">${verb(t)} ${esc(t.ticker ? t.company + ' (' + t.ticker + ')' : t.company)}</span>${m ? esc(title(m) + ' ' + m.name) + ' · ' : ''}${date(t.traded, 'y')}<br>${fullRange(t)}, owned by ${OWNER[t.owner]}.<br>${t.days == null ? 'Trade date in the filing looks like a typo.' : `Reported ${t.days} days later${t.days > 45 ? ' (more than 45 days)' : ''}.`}`;

  // ---------- tooltip ----------
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.setAttribute('role', 'tooltip');
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(tip));
  function showTip(html, x, y) {
    if (!tip.isConnected) document.body.appendChild(tip);
    tip.innerHTML = html; tip.classList.add('show');
    const r = tip.getBoundingClientRect();
    let l = x + 14, t = y + 16;
    if (l + r.width > innerWidth - 8) l = Math.max(8, x - r.width - 14);
    if (t + r.height > innerHeight - 8) t = Math.max(8, y - r.height - 14);
    tip.style.left = l + 'px'; tip.style.top = t + 'px';
  }
  const hideTip = () => tip.classList.remove('show');
  document.addEventListener('mouseover', (e) => { const el = e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); showTip(el.dataset.tip, e.clientX || r.right, e.clientY || r.bottom); } });
  document.addEventListener('mousemove', (e) => { const el = e.target.closest('[data-tip]'); if (el) showTip(el.dataset.tip, e.clientX, e.clientY); });
  document.addEventListener('mouseout', (e) => { if (e.target.closest('[data-tip]') && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('[data-tip]'))) hideTip(); });
  document.addEventListener('focusin', (e) => { const el = e.target.closest('[data-tip]'); if (el) { const r = el.getBoundingClientRect(); showTip(el.dataset.tip, r.left, r.bottom); } });
  document.addEventListener('focusout', hideTip);
  document.addEventListener('touchstart', (e) => { const el = e.target.closest('[data-tip]'); if (el) { const p = e.touches[0]; showTip(el.dataset.tip, p.clientX, p.clientY); setTimeout(hideTip, 2600); } }, { passive: true });
  addEventListener('scroll', hideTip, { passive: true });

  // ---------- chrome ----------
  const NAV = [['feed', 'index.html', 'Latest trades'], ['member', 'member.html', 'Members'], ['ticker', 'ticker.html', 'Stocks'], ['leaders', 'leaderboards.html', 'Leaderboards'], ['about', 'about.html', 'About the data']];
  function chrome() {
    const page = document.body.dataset.page;
    const links = NAV.map(([k, h, l]) => `<a href="${h}" class="${k === page ? 'on' : ''}">${l}</a>`).join('');
    document.body.insertAdjacentHTML('afterbegin', `
      <div class="mock">${window.SAMPLE ? 'Design mockup. Every member and trade shown here is made up.' : 'House and Senate trade filings from 2020 on, updated daily.'}</div>
      <header class="top"><div class="top-in">
        <a class="brand" href="index.html"><span class="brand-mark"></span><span>Capitol Tape</span></a>
        <nav class="nav" aria-label="Main">${links}</nav>
        <form class="search" role="search" action="index.html"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input id="q" name="q" type="search" placeholder="Search a member or stock" autocomplete="off" aria-label="Search a member or stock"></form>
        <button class="menu-btn" type="button" aria-expanded="false">Menu</button>
        <nav class="menu" aria-label="Main">${links}</nav>
      </div></header>
      <div class="notes"><span><b class="lg">Amounts are disclosed as ranges, not exact figures</b><b class="sm">Amounts are ranges</b></span><span><b class="lg">Trades can be reported up to 45 days after they happen</b><b class="sm">Up to 45 days late</b></span><span>Not financial advice</span><a href="about.html">How this works</a></div>`);
    document.body.insertAdjacentHTML('beforeend', `
      <footer class="foot"><div class="foot-in">
        <div><strong>Capitol Tape</strong>A free, non-commercial record of stock trades that members of Congress disclose under the STOCK Act. No ads, nothing for sale.</div>
        <div><strong>Read before you rely on it</strong>Amounts are disclosed as ranges. Trades can be reported up to 45 days late. Not financial advice. <a href="about.html">About the data</a></div>
        <div><strong>Sources</strong>House Clerk and Senate disclosure filings. Member photos: <a href="https://github.com/unitedstates/images">unitedstates/images</a> (public domain).</div>
      </div></footer>`);
    const btn = $('.menu-btn'), menu = $('.menu');
    btn.addEventListener('click', () => { const o = menu.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
    document.addEventListener('click', (e) => { if (!e.target.closest('.menu, .menu-btn')) { menu.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); } });
    const q = new URLSearchParams(location.search).get('q'); if (q) $('#q').value = q;
  }

  // ---------- charts ----------
  /* Timeline: two labelled lanes (buys, sells), one dot per trade, dot size = amount. */
  function timeline(box, trades, opts) {
    const from = Date.parse(opts.from), to = TODAY;
    const list = trades.filter((t) => t.traded && Date.parse(t.traded) >= from && t.kind !== 'paper');
    if (list.length > 150) return weeklyBars(box, list, from, opts);
    const al = !!opts.align;
    const W = Math.max(280, box.clientWidth), H = al ? 178 : 168, L = al ? 0 : 56, R = al ? Math.round(60 + W * 0.03) : 12, top = al ? 28 : 18, laneH = 54;
    const x = (s) => L + ((Date.parse(s) - from) / (to - from)) * (W - L - R);
    const lanes = { Buy: top + laneH / 2, Sell: top + laneH + laneH / 2 };
    const rad = (t) => [0, 3.5, 5, 6.5, 8, 10][step(t)];
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Timeline of trades">`;
    svg += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${top + laneH}" y2="${top + laneH}"/>`;
    if (al) svg += `<text x="${W - R + 24}" y="${lanes.Buy + 5}" style="fill:var(--buy);font-weight:600">Buys</text><text x="${W - R + 24}" y="${lanes.Sell + 5}" style="fill:var(--sell);font-weight:600">Sells</text>`;
    else svg += `<text x="0" y="${lanes.Buy + 5}" style="fill:var(--buy);font-weight:600">Buys</text><text x="0" y="${lanes.Sell + 5}" style="fill:var(--sell);font-weight:600">Sells</text>`;
    // x-axis ticks
    const span = (to - from) / DAY, years = span > 900;
    const d0 = new Date(from); d0.setUTCDate(1);
    for (let d = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + 1, 1)); d <= to; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const mo = d.getUTCMonth();
      const every = years ? (W < 560 ? 24 : 12) : (W < 560 ? 6 : 3);
      if (years ? (mo !== 0 || (d.getUTCFullYear() % (every / 12))) : mo % every !== 0) continue;
      const xx = x(d.toISOString().slice(0, 10));
      svg += `<line class="grid-l" x1="${xx}" x2="${xx}" y1="${top - 6}" y2="${top + laneH * 2}" stroke-dasharray="2 4"/>`;
      if (xx < W - 40) svg += `<text x="${xx}" y="${H - 8}" text-anchor="middle">${years ? d.getUTCFullYear() : MON[mo] + ' ' + String(d.getUTCFullYear()).slice(2).padStart(3, "'")}</text>`;
    }
    const sorted = [...list].sort((a, b) => step(b) - step(a));
    sorted.forEach((t, i) => {
      const cy = lanes[t.type] + ((i * 7) % 3 - 1) * 6;
      svg += `<circle class="dotm" data-i="${list.indexOf(t)}" cx="${x(t.traded).toFixed(1)}" cy="${cy}" r="${rad(t)}" fill="${t.type === 'Buy' ? 'var(--buy)' : 'var(--sell)'}" fill-opacity=".72" stroke="var(--bg)" stroke-width="1"/>`;
    });
    svg += `</svg>`;
    box.innerHTML = svg + `<div class="chart-legend"><span>Bigger dot = bigger amount:</span>${[1, 3, 5].map((s) => `<span><svg width="${[0, 8, 0, 14, 0, 21][s]}" height="21"><circle cx="${[0, 4, 0, 7, 0, 10.5][s]}" cy="10.5" r="${[0, 3.5, 5, 6.5, 8, 10][s]}" fill="var(--text-3)"/></svg>${BRACKETS[s - 1][2]}</span>`).join('')}<span>${plural(list.length, 'trade')} shown · hover a dot for details</span></div>`;
    const s = $('svg', box);
    s.addEventListener('mousemove', (e) => {
      const c = e.target.closest('.dotm');
      $$('.dotm.hl', s).forEach((d) => d !== c && d.classList.remove('hl'));
      if (!c) { s.classList.remove('dimmed'); return hideTip(); }
      c.classList.add('hl'); s.classList.add('dimmed');
      const t = list[+c.dataset.i];
      showTip(tradeSentence(t, opts.showMember ? byId[t.member] : null), e.clientX, e.clientY);
    });
    s.addEventListener('mouseleave', () => { s.classList.remove('dimmed'); hideTip(); });
    s.addEventListener('click', (e) => { const c = e.target.closest('.dotm'); if (c) { const t = list[+c.dataset.i]; showTip(tradeSentence(t, opts.showMember ? byId[t.member] : null), e.clientX, e.clientY); } });
  }

  /* Heavy traders: one bar per week, buys up (green), sells down (red). */
  function weeklyBars(box, list, from, opts) {
    const al = !!opts.align, to = TODAY;
    const W = Math.max(280, box.clientWidth), H = 220, L = al ? 0 : 52, R = al ? Math.round(60 + W * 0.03) : 12, T = 24, B = 30;
    const WEEK = 7 * DAY, n = Math.ceil((to - from) / WEEK);
    const wk = Array.from({ length: n }, (_, i) => ({ start: from + i * WEEK, b: 0, s: 0 }));
    for (const t of list) { const i = Math.min(n - 1, Math.floor((Date.parse(t.traded) - from) / WEEK)); if (t.type === 'Buy') wk[i].b++; else if (t.type === 'Sell') wk[i].s++; }
    const vals = wk.flatMap((w) => [w.b, w.s]).filter((v) => v > 0).sort((a, b) => a - b);
    const p95 = vals.length ? vals[Math.floor(vals.length * 0.95)] : 1, peak = Math.max(1, ...vals);
    const max = peak > p95 * 2 ? Math.max(4, Math.ceil(p95 * 1.4)) : peak;   // don't let one huge week flatten the rest
    const raw = max / 2, mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw))));
    const step = Math.max(1, [1, 2, 5, 10].map((k) => k * mag).find((v) => v >= raw));
    const top = Math.ceil(max / step) * step;
    const mid = T + (H - T - B) / 2, half = (H - T - B) / 2 - 2;
    const x = (ms) => L + ((ms - from) / (to - from)) * (W - L - R), bw = Math.max(1, (W - L - R) / n - 1);
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trades per week">`;
    const ax = al ? W - R + 8 : L - 8, anc = al ? 'start' : 'end';
    for (let v = step; v <= top; v += step) {
      const dy = (v / top) * half;
      svg += `<line class="grid-l" x1="${L}" x2="${W - R}" y1="${mid - dy}" y2="${mid - dy}" stroke-dasharray="2 4"/><line class="grid-l" x1="${L}" x2="${W - R}" y1="${mid + dy}" y2="${mid + dy}" stroke-dasharray="2 4"/>`;
      svg += `<text class="tn" x="${ax}" y="${mid - dy + 4}" text-anchor="${anc}">${v}</text><text class="tn" x="${ax}" y="${mid + dy + 4}" text-anchor="${anc}">${v}</text>`;
    }
    svg += `<line x1="${L}" x2="${W - R}" y1="${mid}" y2="${mid}" stroke="var(--line-2)"/>`;
    svg += `<text x="${al ? W - R + 8 : 0}" y="${T - 8}" text-anchor="start">Trades per week</text>`;
    const span = (to - from) / DAY, years = span > 900;
    for (let d = new Date(Date.UTC(new Date(from).getUTCFullYear(), new Date(from).getUTCMonth() + 1, 1)); d <= to; d.setUTCMonth(d.getUTCMonth() + 1)) {
      const mo = d.getUTCMonth(), every = years ? (W < 560 ? 24 : 12) : (W < 560 ? 6 : 3);
      if (years ? (mo !== 0 || (d.getUTCFullYear() % (every / 12))) : mo % every !== 0) continue;
      const xx = x(d.getTime());
      if (xx < W - R - 20) svg += `<text x="${xx}" y="${H - 8}" text-anchor="middle">${years ? d.getUTCFullYear() : MON[mo] + " '" + String(d.getUTCFullYear()).slice(2)}</text>`;
    }
    wk.forEach((w, i) => {
      const xx = x(w.start), hb = Math.min(w.b / top, 1) * half, hs = Math.min(w.s / top, 1) * half;
      svg += `<g class="wk" data-i="${i}">`;
      const lab = [];
      if (w.b > top) lab.push(`<text class="tn" x="${(xx + bw / 2).toFixed(1)}" y="${(mid - half + 12).toFixed(1)}" text-anchor="middle" style="fill:var(--bg);font-weight:600">${w.b}</text>`);
      if (w.s > top) lab.push(`<text class="tn" x="${(xx + bw / 2).toFixed(1)}" y="${(mid + half - 4).toFixed(1)}" text-anchor="middle" style="fill:var(--bg);font-weight:600">${w.s}</text>`);
      if (w.b) svg += `<rect x="${xx.toFixed(1)}" y="${(mid - hb).toFixed(1)}" width="${bw.toFixed(1)}" height="${hb.toFixed(1)}" fill="var(--buy)"/>`;
      if (w.s) svg += `<rect x="${xx.toFixed(1)}" y="${(mid + 1).toFixed(1)}" width="${bw.toFixed(1)}" height="${hs.toFixed(1)}" fill="var(--sell)"/>`;
      svg += lab.join('') + `<rect class="hit" x="${xx.toFixed(1)}" y="${T}" width="${Math.max(bw, 3).toFixed(1)}" height="${H - T - B}"/></g>`;
    });
    svg += `</svg>`;
    box.innerHTML = svg + `<div class="chart-legend"><span><i style="background:var(--buy)"></i>Buys (bars up)</span><span><i style="background:var(--sell)"></i>Sells (bars down)</span><span>Each bar is one week${peak > top ? ' · very busy weeks are cut short and labelled with their number' : ''} · ${plural(list.length, 'trade')} shown · hover a bar for details</span></div>`;
    const s = $('svg', box);
    s.addEventListener('mousemove', (e) => {
      const g = e.target.closest('.wk'); if (!g) return hideTip();
      const w = wk[+g.dataset.i], d = new Date(w.start).toISOString().slice(0, 10);
      showTip(`<span class="tip-h">Week of ${date(d, 'y')}</span><span style="color:var(--buy)">${plural(w.b, 'buy')}</span> and <span style="color:var(--sell)">${plural(w.s, 'sell')}</span> made that week.`, e.clientX, e.clientY);
    });
    s.addEventListener('mouseleave', hideTip);
  }

  /* Days-to-report histogram with y-axis and a labelled 45-day line. */
  function daysChart(box, trades, whoText) {
    trades = trades.filter((t) => t.days != null);
    const bins = [[0, 9, '0–9'], [10, 19, '10–19'], [20, 29, '20–29'], [30, 39, '30–39'], [40, 45, '40–45'], [46, 60, '46–60'], [61, 90, '61–90'], [91, 9999, '91+']].map(([a, b, l]) => ({ a, b, l, n: trades.filter((t) => t.days >= a && t.days <= b).length }));
    const W = Math.max(280, box.clientWidth), H = 236, L = 44, B = 46, T = 26;
    const max = Math.max(1, ...bins.map((b) => b.n));
    const raw = max / 5, mag = Math.pow(10, Math.floor(Math.log10(Math.max(1, raw))));
    const stepY = Math.max(1, [1, 2, 5, 10].map((k) => k * mag).find((v) => v >= raw));
    const top = Math.ceil(max / stepY) * stepY;
    const y = (v) => T + (H - T - B) * (1 - v / top);
    const bw = (W - L) / bins.length;
    let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="How many days trades took to be reported">`;
    for (let v = 0; v <= top; v += stepY) svg += `<line class="grid-l" x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}"/><text class="tn" x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${v.toLocaleString('en-US')}</text>`;
    svg += `<text x="0" y="12">Trades</text>`;
    bins.forEach((b, i) => {
      const col = b.a > 45 ? 'var(--brass)' : b.a >= 40 ? 'var(--amber)' : 'var(--neutral)';
      const h = y(0) - y(b.n);
      svg += `<g class="bin" data-i="${i}"><rect x="${L + i * bw + 4}" y="${y(b.n)}" width="${bw - 8}" height="${Math.max(b.n ? 2 : 0, h)}" rx="2" fill="${col}"/><rect class="hit" x="${L + i * bw}" y="${T}" width="${bw}" height="${H - T - B}"/>`;
      svg += `<text class="tn" x="${L + i * bw + bw / 2}" y="${H - B + 18}" text-anchor="middle">${bw < 50 ? (b.b > 900 ? '91+' : b.a) : b.l}</text></g>`;
    });
    const lx = L + 5 * bw;
    svg += `<line x1="${lx}" x2="${lx}" y1="${T - 10}" y2="${H - B}" stroke="var(--brass)" stroke-width="1.5" stroke-dasharray="4 3"/><text x="${lx + 6}" y="${T - 2}" style="fill:var(--brass);font-weight:500">45 days</text>`;
    svg += `<text x="${L + (W - L) / 2}" y="${H - 4}" text-anchor="middle">Days between the trade and the public report</text></svg>`;
    box.innerHTML = svg + `<div class="chart-legend"><span><i style="background:var(--neutral)"></i>Within 40 days</span><span><i style="background:var(--amber)"></i>40–45 days</span><span><i style="background:var(--brass)"></i>More than 45 days</span></div>`;
    const s = $('svg', box);
    s.addEventListener('mousemove', (e) => {
      const g = e.target.closest('.bin'); if (!g) return hideTip();
      const b = bins[+g.dataset.i];
      const span = b.b > 900 ? `more than 90 days` : `${b.a} to ${b.b} days`;
      showTip(`<span class="tip-h">${plural(b.n, 'trade')}</span>${b.n === 1 ? 'was' : 'were'} reported ${span} after ${whoText} made ${b.n === 1 ? 'it' : 'them'}.${b.a > 45 ? '<br><span class="late">That is more than 45 days after the trade.</span>' : ''}`, e.clientX, e.clientY);
    });
    s.addEventListener('mouseleave', hideTip);
  }

  function setData(d) {
    D = d; TODAY = Date.parse(d.today); byId = Object.fromEntries(d.members.map((m) => [m.id, m]));
    Object.assign(window.CT, { D, TODAY, byId });
  }
  /* Load the published JSON (or use the mockup's sample data). need: e.g. ['recent'], ['m/A000370'], ['t/NVDA']. */
  async function ready(need = []) {
    if (window.SAMPLE) { setData(window.SAMPLE); return D; }
    const get = (p) => fetch('data/' + p + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [meta, mem, tks, ...rest] = await Promise.all([get('meta'), get('members'), get('tickers'), ...need.map(get)]);
    const members = Object.values(mem || {}).map((m) => ({ ...m, bioguide: m.id, committees: (m.committees || []).map((c) => c.name), subcommittees: (m.committees || []).map((c) => c.subs[0] || null) }));
    const trades = [].concat(...rest.map((x) => x || []));
    setData({ today: (meta && meta.today) || new Date().toISOString().slice(0, 10), members, trades, meta, tickers: tks || {}, noLogo: Object.keys(tks || {}).filter((k) => !tks[k].logo) });
    if (meta && meta.updated) {
      const age = (Date.now() - Date.parse(meta.updated)) / DAY;
      if (age > 2) {
        const bar = $('.mock');
        if (bar) { bar.classList.add('stale'); bar.textContent = `Heads up: this data was last updated ${Math.floor(age)} days ago (${new Date(meta.updated).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}). The daily update may be delayed; newer filings may be missing.`; }
      }
    }
    const st = $('.stamp'); if (st && meta) st.innerHTML = `<i></i>Updated ${new Date(meta.updated).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`;
    return D;
  }

  function onResize(fn) { let t; addEventListener('resize', () => { clearTimeout(t); t = setTimeout(fn, 150); }); }

  // ---------- track record (behind a switch) ----------
  const trackOn = () => !!((window.CT_CONFIG && window.CT_CONFIG.trackRecord) || /[?&]preview=track-record/.test(location.search));
  const trCache = {};
  const loadTR = (p) => (trCache[p] = trCache[p] || fetch('data/tr/' + p + '.json').then((r) => (r.ok ? r.json() : null)).catch(() => null));
  const pct = (v, digits = 1) => (v == null ? '—' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}%`);
  function trBanner(synthetic) {
    const bar = $('.mock');
    if (bar && synthetic && !bar.classList.contains('stale')) { bar.classList.add('preview'); bar.textContent = 'Preview: the track record uses made-up prices while we find a price source we’re allowed to use. These are not real results.'; }
  }
  window.CT = { D, DAY, TODAY, byId, ready, trackOn, loadTR, pct, trBanner, $, $$, esc, money, range, full, fullRange, date, ago, agoText, seat, title, place, median, plural, verb, PARTY, OWNER, STATES,
    step, meter, amount, rankStock, matchesQuery, memberHay, amended, isTrade, hasDays, sumRange, sideKey, sizeLegend, avatar, logo, side, stock, who, days, info, tradeSentence, showTip, hideTip, chrome, timeline, daysChart, onResize };
  chrome();
})();
