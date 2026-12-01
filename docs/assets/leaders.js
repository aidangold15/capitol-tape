/* Leaderboards page. */
(function () {
  'use strict';
  window.CT.ready(['recent']).then(function () {
  const C = window.CT, D = C.D, $ = C.$;
  const bar = (v, max, col) => `<span class="lbar"><i style="width:${(v / max * 100).toFixed(1)}%;${col ? 'background:' + col : ''}"></i></span>`;
  function draw(days) {
    const list = D.trades.filter((t) => C.isTrade(t) && C.byId[t.member] && C.ago(t.disclosed) < days);
    const by = {}; for (const t of list) (by[t.member] = by[t.member] || []).push(t);
    const act = Object.entries(by).sort((a, b) => b[1].length - a[1].length).slice(0, 8);
    const amax = act.length ? act[0][1].length : 1;
    $('#b-active').innerHTML = act.map(([id, ts], i) => `<li><span class="rank">${i + 1}</span><div class="grow">${C.who(C.byId[id], 36)}</div>${bar(ts.length, amax)}<span class="val"><b>${ts.length}</b>trades</span></li>`).join('') || '<li class="empty">No trades in this period.</li>';
    const lt = Object.entries(by).filter(([, ts]) => ts.length >= 3).map(([id, ts]) => [id, ts.filter((t) => t.days > 45).length, ts.filter(C.hasDays).length]).filter((x) => x[1] > 0).sort((a, b) => b[1] / b[2] - a[1] / a[2]).slice(0, 8);
    $('#b-late').innerHTML = lt.map(([id, l, n], i) => `<li><span class="rank">${i + 1}</span><div class="grow">${C.who(C.byId[id], 36)}</div>${bar(l, n, 'var(--brass)')}<span class="val"><b class="late">${Math.round(l / n * 100)}%</b>${l} of ${n} trades</span></li>`).join('') || '<li class="empty">No late reports in this period.</li>';
    for (const [el, side] of [['#b-buy', 'Buy'], ['#b-sell', 'Sell']]) {
      const g = {}; for (const t of list) if (t.type === side && t.asset === 'Stock') { (g[t.ticker] = g[t.ticker] || { t, n: 0, m: new Set() }).n++; g[t.ticker].m.add(t.member); }
      const r = Object.values(g).sort((a, b) => b.n - a.n || b.m.size - a.m.size).slice(0, 8), mx = r.length ? r[0].n : 1;
      $(el).innerHTML = r.map((x, i) => `<li><span class="rank">${i + 1}</span><div class="grow">${C.rankStock(x.t, 'by ' + C.plural(x.m.size, 'member'))}</div>${bar(x.n, mx, side === 'Buy' ? 'var(--buy)' : 'var(--sell)')}<span class="val"><b>${x.n}</b>${side === 'Buy' ? 'buys' : 'sells'}</span></li>`).join('');
    }
  }
  $('#period').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $('#period').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); draw(+b.dataset.d); });
  draw(90);
  const fil = new Map();
  for (const t of D.trades) { if (!C.byId[t.member]) continue; const k = t.member + t.disclosed; if (!fil.has(k)) fil.set(k, { m: C.byId[t.member], d: t.disclosed, n: 0, late: 0 }); const f = fil.get(k); f.n++; if (t.days > 45) f.late++; }
  $('#b-latest').innerHTML = [...fil.values()].slice(0, 8).map((f) => `<a class="mcard" href="member.html?id=${f.m.id}">${C.avatar(f.m, 44)}<div class="who-t"><span class="who-name">${C.title(f.m)} ${C.esc(f.m.name)}</span><span class="who-sub">${C.plural(f.n, 'trade')} · filed ${C.date(f.d)}${f.late ? ` · <span class="late">${f.late} late</span>` : ''}</span></div></a>`).join('');
  // ---- track record boards (behind the switch) ----
  if (C.trackOn()) C.loadTR('leaders').then((L) => {
    if (!L || !L.members || !L.members.length) return;
    C.trBanner(L.synthetic);
    const rows = L.members.filter((x) => C.byId[x.member]);
    const li = (x, i) => `<li><span class="rank">${i + 1}</span><div class="grow">${C.who(C.byId[x.member], 36)}</div><span class="lbar"><i style="width:${x.rate}%"></i></span><span class="val"><b>${Math.round(x.rate)}%</b>of ${x.n} buys</span></li>`;
    const board = (title, sub, list) => `<section class="board"><div class="sec-head"><div><h2>${title}${L.synthetic ? ' <span class="badge preview">Preview · made-up prices</span>' : ''}</h2><p class="sec-sub">${sub}</p></div></div><ol class="list">${list.map(li).join('')}</ol></section>`;
    const sub = `Share of stock buys that beat the S&P 500 over the next 6 months, from the trade date. Members with at least ${L.minBuys} buys old enough to measure. ${C.info('Every trade counts the same (amounts are ranges). Past results don’t predict future ones. Not financial advice.')}`;
    const html = board('Best track record', sub, rows.slice(0, 8)) + board('Worst track record', sub, rows.slice(-8).reverse());
    document.querySelector('.boards').insertAdjacentHTML('afterbegin', html);
  });
  });
})();
