/* Feed page: latest disclosed trades, grouped by filing. */
(function () {
  'use strict';
  window.CT.ready(['recent']).then(function () {
  const C = window.CT, D = C.D, $ = C.$;
  const st = { chamber: 'all', party: 'all', side: 'all', asset: 'stocks', min: 0, period: 90, q: '', shown: 25 };
  const qp = new URLSearchParams(location.search).get('q'); if (qp) st.q = qp.toLowerCase();

  // ---- stat cards (last 30 days) ----
  const trades = D.trades.filter(C.isTrade);
  if (D.meta && D.meta.chambers) { const lede = $('.lede'); if (lede && D.meta.chambers.length === 1) lede.textContent = `Every trade members of the ${D.meta.chambers[0]} have publicly disclosed since 2020, newest first. Click a filing to see each trade in it. Senate trades are coming next.`; }
  const in30 = trades.filter((t) => C.ago(t.disclosed) < 30);
  const prev = trades.filter((t) => C.ago(t.disclosed) >= 30 && C.ago(t.disclosed) < 60).length;
  const buys = in30.filter((t) => t.type === 'Buy').length, sells = in30.filter((t) => t.type === 'Sell').length;
  const dated = in30.filter(C.hasDays);
  const lateT = dated.filter((t) => t.days > 45), late = lateT.length;
  const byFiling = {}; for (const t of lateT) (byFiling[t.url] = byFiling[t.url] || []).push(t);
  const lateFilings = Object.keys(byFiling).length;
  const biggest = Object.values(byFiling).sort((a, b) => b.length - a.length)[0];
  const oneNote = biggest && late >= 10 && biggest.length / late >= 0.5 ? ` ${biggest.length} of these are from one filing by ${C.esc(C.byId[biggest[0].member].name)}.` : '';
  const mem = new Set(in30.map((t) => t.member)).size;
  const diff = in30.length - prev;
  $('#stats').innerHTML = [
    ['Trades disclosed', `${in30.length}`, `in the last 30 days. ${diff === 0 ? 'Same as' : diff > 0 ? `Up from ${prev}` : `Down from ${prev}`} the 30 days before.`],
    ['Members who traded', `${mem}`, 'reported at least one trade in the last 30 days'],
    ['Buys vs sells', `${Math.round(buys / Math.max(1, buys + sells) * 100)}%<small>buys</small>`, `<div class="split" title="${buys} buys, ${sells} sells"><i style="width:${buys / Math.max(1, buys + sells) * 100}%;background:var(--buy)"></i><i style="flex:1;background:var(--sell)"></i></div><div style="margin-top:8px">${buys} buys · ${sells} sells</div>`],
    [`Reported after 45 days ${C.info('The STOCK Act asks members to report a trade within 45 days of making it. We only show the dates in the filings; a later report can have legitimate reasons.')}`, `<span class="late">${late}</span><small>of ${dated.length}</small>`, `trades reported more than 45 days after the trade, ${lateFilings === 1 && biggest ? `all from one filing by ${C.esc(C.byId[biggest[0].member].name)}.` : `in ${C.plural(lateFilings, 'filing')}.${oneNote}`}${dated.length < in30.length ? ` ${in30.length - dated.length} with unclear dates not counted.` : ''}`],
  ].map(([l, v, s]) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-v">${v}</div><div class="stat-s">${s}</div></div>`).join('');

  // ---- filters ----
  const sel = (id, opts, val) => `<label class="sel"><span class="sr">${id}</span><select id="f-${id}">${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(val) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
  const oneChamber = D.meta && D.meta.chambers && D.meta.chambers.length === 1;
  $('#filters').innerHTML =
    (oneChamber ? '' : sel('chamber', [['all', 'House & Senate'], ['House', 'House only'], ['Senate', 'Senate only']], st.chamber)) +
    sel('party', [['all', 'All parties'], ['D', 'Democrats'], ['R', 'Republicans'], ['I', 'Independents']], st.party) +
    sel('side', [['all', 'Buys & sells'], ['Buy', 'Buys only'], ['Sell', 'Sells only']], st.side) +
    sel('asset', [['stocks', 'Stocks only'], ['all', 'All assets'], ['Option', 'Options'], ['Fund', 'Funds'], ['Bond', 'Bonds'], ['Crypto', 'Crypto']], st.asset) +
    sel('min', [[0, 'Any amount'], [15001, '$15K or more'], [50001, '$50K or more'], [250001, '$250K or more'], [1000001, '$1M or more']], st.min) +
    sel('period', [[30, 'Last 30 days'], [90, 'Last 90 days'], [365, 'Last 12 months']], st.period) +
    '';
  for (const k of ['chamber', 'party', 'side', 'asset', 'min', 'period']) {
    if (!$('#f-' + k)) continue;
    $('#f-' + k).addEventListener('change', (e) => { st[k] = ['min', 'period'].includes(k) ? +e.target.value : e.target.value; st.shown = 25; render(); });
  }
  $('#q').addEventListener('input', (e) => { st.q = e.target.value.trim().toLowerCase(); st.shown = 25; render(); });
  $('#q').closest('form').addEventListener('submit', (e) => e.preventDefault());
  $('#legend').innerHTML = C.sizeLegend() + '<span class="count" id="count"></span>';

  function match(t) {
    const m = C.byId[t.member];
    if (!m) return false;
    if (t.kind === 'paper') return st.side === 'all' && st.min === 0 && C.ago(t.disclosed) < st.period && (st.chamber === 'all' || m.chamber === st.chamber) && (st.party === 'all' || m.party === st.party) && C.matchesQuery(st.q, m);
    if (st.chamber !== 'all' && m.chamber !== st.chamber) return false;
    if (st.party !== 'all' && m.party !== st.party) return false;
    if (st.side !== 'all' && t.type !== st.side) return false;
    if (st.asset === 'stocks' && t.asset !== 'Stock') return false;
    if (!['stocks', 'all'].includes(st.asset) && t.asset !== st.asset) return false;
    if ((t.amountHi ?? Infinity) < st.min) return false;
    if (C.ago(t.disclosed) >= st.period) return false;
    if (!C.matchesQuery(st.q, m, t)) return false;
    return true;
  }
  function groups(list) {
    const g = new Map();
    for (const t of list) { const k = t.kind === 'paper' ? t.id : t.member + '|' + t.disclosed; if (!g.has(k)) g.set(k, []); g.get(k).push(t); }
    return [...g.values()];
  }

  const chev = '<span class="chev" aria-hidden="true"><svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m4.5 2.5 3.5 3.5-3.5 3.5"/></svg></span>';
  function single(t, m, kid) {
    return `<div class="row">
      ${kid ? '<div class="kid-lead" aria-hidden="true"></div>' : `<div class="full">${C.who(m, 36)}</div>`}
      <div class="full">${C.stock(t)}</div>
      <div>${C.side(t)}</div>
      <div data-l="Amount">${C.amount(t)}</div>
      <div class="date" data-l="Traded"><span class="num">${C.date(t.traded)}</span>${C.amended(t) ? `<small>${C.amended(t)}</small>` : ''}</div>
      <div class="date r" data-l="Days to report">${C.days(t)}</div>
      <div></div></div>`;
  }
  function paper(t, m) {
    return `<div class="row paper-row">
      <div class="full">${C.who(m, 36)}</div>
      <div class="full" style="grid-column: span 5"><span class="paper-tag"><i aria-hidden="true"></i><span>Paper filing · <a href="${C.esc(t.url)}" target="_blank" rel="noopener">view original ↗</a> <span class="c3" data-tip="This report was filed on paper and published as a scanned image, so we can’t read its trades automatically. Open the original to see them.">(not read automatically)</span></span></span></div>
      <div></div></div>`;
  }
  function row(g, i) {
    const m = C.byId[g[0].member];
    if (g[0].kind === 'paper') return paper(g[0], m);
    if (g.length === 1) return single(g[0], m).replace('<div class="date" data-l="Traded">', `<div class="date" data-l="Traded">`) ;
    const b = g.filter((t) => t.type === 'Buy').length, s = g.filter((t) => t.type === 'Sell').length, x = g.length - b - s;
    const tks = [...new Set(g.map((t) => t.ticker).filter(Boolean))];
    const tot = C.sumRange(g);
    const lateN = g.filter((t) => t.days > 45).length;
    const dd = g.map((t) => t.days).filter((x) => x != null); const dmin = dd.length ? Math.min(...dd) : null, dmax = dd.length ? Math.max(...dd) : null;
    const traded = g.map((t) => t.traded).sort();
    const id = 'k' + i;
    return `<div class="row grp" data-k="${id}" role="button" tabindex="0" aria-expanded="false">
      <div class="full">${C.who(m, 36)}</div>
      <div class="full"><div class="stock"><span class="logos">${tks.slice(0, 3).map((x) => C.logo(x, 24)).join('')}</span><div class="stock-t col"><b style="font-weight:600;white-space:nowrap">${g.length} trades</b><span class="co">${tks.slice(0, 3).join(', ')}${tks.length > 3 ? ` +${tks.length - 3} more` : ''}</span></div></div></div>
      <div class="mix">${b ? `<b class="b">${b}</b> buy${b > 1 ? 's' : ''}` : ''}${b && s ? '<br>' : ''}${s ? `<b class="s">${s}</b> sell${s > 1 ? 's' : ''}` : ''}${x ? `${b || s ? '<br>' : ''}<b>${x}</b> exchange${x > 1 ? 's' : ''}` : ''}</div>
      <div data-l="Total amount"><span class="amt" data-tip="${C.esc(`<span class='tip-h'>${tot.text} in total</span>The sum of the ranges for these ${g.length} trades. ${tot.tip}`)}"><span class="num">${tot.open ? tot.text.replace(' to ', '–') : C.money(tot.lo) + '–' + C.money(tot.hi)}</span></span></div>
      <div class="date" data-l="Traded"><span class="num">${C.date(traded[0])}</span>${traded[0] !== traded[traded.length - 1] ? `<small>to ${C.date(traded[traded.length - 1])}</small>` : ''}</div>
      <div class="date r" data-l="Days to report"><span class="num ${dmax > 45 ? 'late' : dmax >= 40 ? 'near' : ''}">${dmin == null ? 'Unclear' : dmin === dmax ? dmin : dmin + '–' + dmax}</span>${lateN ? `<small class="late">${lateN} over 45 days</small>` : ''}</div>
      ${chev}</div>
      <div class="kids" id="${id}">${g.map((t) => single(t, m, true)).join('')}</div>`;
  }

  function render() {
    const list = D.trades.filter(match), gs = groups(list);
    const np = list.filter((t) => t.kind === 'paper').length;
    $('#count').textContent = `${C.plural(list.length - np, 'trade')} in ${C.plural(gs.length - np, 'filing')}${np ? ` · ${C.plural(np, 'paper filing')}` : ''}`;
    const shown = gs.slice(0, st.shown);
    // date separators by filing day
    let html = '', last = '';
    shown.forEach((g, i) => {
      const d = g[0].disclosed;
      if (d !== last) { html += `<div class="dsep"><span>Filed ${C.date(d, 'long').replace(', 2026', '')}</span><span class="c3">${C.agoText(d)}</span></div>`; last = d; }
      html += row(g, i);
    });
    let empty = '<div class="empty">No trades match these filters. Try a longer time period or “All assets”.</div>';
    if (!html && st.q) {
      const ms = C.D.members.filter((m) => C.matchesQuery(st.q, m)).slice(0, 6);
      if (ms.length) empty = `<div class="empty">No trades in this time period match “${C.esc(st.q)}”. See all of their trades:<div class="members-grid" style="margin-top:16px;text-align:left">${ms.map((m) => `<a class="mcard" href="member.html?id=${m.id}">${C.avatar(m, 36)}<div class="who-t"><span class="who-name">${C.title(m)} ${C.esc(m.name)}</span><span class="who-sub">${C.plural(m.n || 0, 'trade')} since 2020</span></div></a>`).join('')}</div></div>`;
    }
    $('#rows').innerHTML = html || empty;
    $('#more').hidden = gs.length <= st.shown;
    $('#more').textContent = `Show ${Math.min(25, gs.length - st.shown)} more filings`;
  }
  $('#rows').addEventListener('click', (e) => {
    if (e.target.closest('a')) return;
    const r = e.target.closest('.row.grp'); if (!r) return;
    const k = document.getElementById(r.dataset.k); const o = k.classList.toggle('open');
    r.classList.toggle('open', o); r.setAttribute('aria-expanded', o);
  });
  $('#rows').addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.row.grp')) { e.preventDefault(); e.target.click(); } });
  $('#more').addEventListener('click', () => { st.shown += 25; render(); });
  render();

  // ---- rail ----
  function rank(sideName, days) {
    const g = {};
    for (const t of D.trades) {
      if (!C.isTrade(t) || t.type !== sideName || t.asset !== 'Stock' || C.ago(t.disclosed) >= days) continue;
      (g[t.ticker] = g[t.ticker] || { t, n: 0, m: new Set() }).n++; g[t.ticker].m.add(t.member);
    }
    return Object.values(g).sort((a, b) => b.n - a.n || b.m.size - a.m.size).slice(0, 5);
  }
  function drawRank(el, sideName, days) {
    el.innerHTML = rank(sideName, days).map((r, i) => `<li><span class="rank">${i + 1}</span><div class="grow">${C.rankStock(r.t, 'by ' + C.plural(r.m.size, 'member'))}</div><span class="val"><b>${r.n}</b>${r.n === 1 ? (sideName === 'Buy' ? 'buy' : 'sell') : (sideName === 'Buy' ? 'buys' : 'sells')}</span></li>`).join('');
  }
  document.querySelectorAll('[data-rank]').forEach((sec) => {
    const el = sec.querySelector('.list'), tg = sec.querySelector('.toggle');
    tg.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; tg.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); sec.querySelector('.sec-sub').textContent = `in the last ${b.dataset.d} days`; drawRank(el, sec.dataset.rank, +b.dataset.d); });
    drawRank(el, sec.dataset.rank, 30);
  });
  const fil = new Map();
  for (const t of D.trades) { if (!C.byId[t.member]) continue; const k = t.member + t.disclosed; if (!fil.has(k)) fil.set(k, { m: C.byId[t.member], d: t.disclosed, n: 0, p: 0 }); C.isTrade(t) ? fil.get(k).n++ : fil.get(k).p++; }
  $('#filers').innerHTML = [...fil.values()].slice(0, 5).map((f) => `<li><div class="grow">${C.who(f.m, 36, { sub: `${f.n ? C.plural(f.n, 'trade') : 'Paper filing'} · <span class="party ${f.m.party}">${C.seat(f.m)}</span>` })}</div><span class="val">${C.date(f.d)}</span></li>`).join('');
  });
})();
