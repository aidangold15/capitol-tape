/* Stock (ticker) page. */
(function () {
  'use strict';
  const TK = (new URLSearchParams(location.search).get('t') || 'NVDA').toUpperCase();
  window.CT.ready(['t/' + TK.replace('/', '_')]).then(function () {
  const C = window.CT, D = C.D, $ = C.$;
  const counts = {};
  if (D.tickers) for (const [k, v] of Object.entries(D.tickers)) counts[k] = v.n; else for (const t of D.trades) if (t.asset === 'Stock') counts[t.ticker] = (counts[t.ticker] || 0) + 1;
  const popular = Object.keys(counts).sort((a, b) => counts[b] - counts[a]).slice(0, 8);
  const tk = TK;
  const all = D.trades.filter((t) => t.ticker === tk);
  const ref = all[0] || { ticker: tk, company: tk };
  const short = ref.company.replace(/,?\s+(Inc|Corp|Co|Corporation|Company|Holdings|Platforms|Technologies|Group|Ltd|plc|Wholesale|Class [A-C])\b.*$/i, '').replace(/[,.\s]+$/, '') || ref.company;
  document.title = `${short} (${tk}) · Capitol Tape (mockup)`;

  $('#chips').innerHTML = '<span class="c3" style="align-self:center;margin-right:4px;font-size:14px">Most traded:</span>' + popular.map((p) => `<a class="chip ${p === tk ? 'on' : ''}" href="ticker.html?t=${p}">${C.logo(p, 24)}<span class="tk" style="font-size:13px">${p}</span></a>`).join('');
  $('#thead').innerHTML = `${C.logo(tk, 64)}<div><h1>${C.esc(ref.company)}</h1><div class="mline" style="margin-top:6px"><span class="tk" style="font-size:16px">${tk}</span><span class="dot">·</span>Stock</div></div>`;

  const yr = all.filter((t) => C.ago(t.traded) < 365);
  const mem = new Set(yr.map((t) => t.member));
  const b = yr.filter((t) => t.type === 'Buy').length, s = yr.length - b;
  const bm = new Set(yr.filter((t) => t.type === 'Buy').map((t) => t.member)).size, sm = new Set(yr.filter((t) => t.type === 'Sell').map((t) => t.member)).size;
  $('#glance').innerHTML = all.length ? `<span class="glance-l">At a glance</span>${yr.length ? `<b>${C.plural(mem.size, 'member')}</b> of Congress traded ${C.esc(short)} in the last 12 months: <b style="color:var(--buy)">${bm} bought</b> and <b style="color:var(--sell)">${sm} sold</b> (some did both).` : `No member traded ${C.esc(short)} in the last 12 months.`} ${C.plural(all.length, 'trade')} in total since 2020.` : `<span class="glance-l">At a glance</span>No member has disclosed a trade in ${tk}.`;
  $('#stats').innerHTML = [
    ['Trades in the last 12 months', `${yr.length}`, `${C.plural(all.length, 'trade')} since 2020`],
    ['Members who traded it', `${mem.size}`, 'in the last 12 months'],
    ['Buys vs sells', yr.length ? `${Math.round(b / yr.length * 100)}%<small>buys</small>` : '—', yr.length ? `<div class="split"><i style="width:${b / yr.length * 100}%;background:var(--buy)"></i><i style="flex:1;background:var(--sell)"></i></div><div style="margin-top:8px">${b} buys · ${s} sells</div>` : ''],
    ['Most recent trade', all.length ? `<span style="font-size:24px">${C.date(all[0].traded)}</span>` : '—', all.length ? `${all[0].type === 'Buy' ? 'bought' : 'sold'} by ${C.esc(C.byId[all[0].member].name)}` : ''],
  ].map(([l, v, x]) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-v">${v}</div><div class="stat-s">${x}</div></div>`).join('');

  $('#tl-title').textContent = `${short}’s price, and when members traded it`;
  let r = '12M';
  function tv() {
    const box = $('#tv'); box.innerHTML = '<div class="tradingview-widget-container__widget" style="height:100%;width:100%"></div>';
    const sc = document.createElement('script');
    sc.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'; sc.async = true;
    sc.innerHTML = JSON.stringify({ autosize: true, symbol: tk, interval: 'D', range: r, timezone: 'America/New_York', theme: 'dark', style: '2', locale: 'en',
      backgroundColor: '#12161b', gridColor: 'rgba(36,43,51,0.6)', hide_top_toolbar: true, hide_legend: false, hide_volume: true, allow_symbol_change: false,
      save_image: false, calendar: false, support_host: 'https://www.tradingview.com' });
    box.appendChild(sc);
  }
  const days = { '12M': 367, '60M': 1864 }; // matches the span TradingView draws for each range
  const drawTl = () => C.timeline($('#tl'), all, { from: new Date(C.TODAY - days[r] * C.DAY).toISOString().slice(0, 10), showMember: true, align: true });
  $('#tl-toggle').addEventListener('click', (e) => { const btn = e.target.closest('button'); if (!btn || btn.dataset.r === r) return; r = btn.dataset.r; $('#tl-toggle').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === btn)); tv(); drawTl(); });
  tv(); drawTl(); C.onResize(drawTl);

  const per = {}; for (const t of all) { (per[t.member] = per[t.member] || { b: 0, s: 0, last: t.traded }); t.type === 'Buy' ? per[t.member].b++ : per[t.member].s++; }
  $('#who-title').textContent = `Who traded ${short}`;
  $('#who').innerHTML = Object.entries(per).sort((a, b2) => (b2[1].b + b2[1].s) - (a[1].b + a[1].s)).map(([id, x]) => {
    const m = C.byId[id];
    return `<a class="mcard" href="member.html?id=${id}">${C.avatar(m, 44)}<div class="who-t"><span class="who-name">${C.title(m)} ${C.esc(m.name)}</span><span class="who-sub">${[x.b ? `<span style="color:var(--buy)">${C.plural(x.b, 'buy')}</span>` : '', x.s ? `<span style="color:var(--sell)">${C.plural(x.s, 'sell')}</span>` : ''].filter(Boolean).join(' · ')} · last ${C.date(x.last)}</span></div></a>`;
  }).join('') || '<div class="empty">Nobody yet.</div>';

  $('#trows').innerHTML = all.slice(0, 20).map((t) => `<div class="row">
    <div class="full">${C.who(C.byId[t.member], 36)}</div>
    <div>${C.side(t)}</div>
    <div data-l="Amount">${C.amount(t)}</div>
    <div class="date" data-l="Trade date"><span class="num">${C.date(t.traded, 'y')}</span></div>
    <div class="date" data-l="Reported"><span class="num">${C.date(t.disclosed, 'y')}</span></div>
    <div class="r" data-l="Days to report">${C.days(t)}</div></div>`).join('');
  });
})();
