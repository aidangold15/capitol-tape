/* Member page. */
(function () {
  'use strict';
  const C = window.CT, D = C.D, $ = C.$;
  const id = new URLSearchParams(location.search).get('id') || 'whitcombe';
  const m = C.byId[id] || C.byId.whitcombe;
  const mine = D.trades.filter((t) => t.member === m.id);
  const nm = m.name, last = m.name.split(' ').slice(-1)[0];
  document.title = `${m.name} · Capitol Tape (mockup)`;
  $('#crumb').textContent = m.name;

  // ---- header ----
  const served = m.until ? `In office ${m.since}–${m.until}` : `In office since ${m.since}`;
  $('#mhead').innerHTML = `
    ${C.avatar(m, 128)}
    <div>
      <span class="badge ${m.until ? 'former' : 'current'}">${m.until ? 'Former member' : 'Current member'}</span>
      <h1 class="mname">${C.title(m)} ${C.esc(nm)}</h1>
      <div class="mline"><span class="party ${m.party}">${C.PARTY[m.party]}</span><span class="dot">·</span>${C.place(m)}<span class="dot">·</span>${served}</div>
      <div class="comms"><b>Committees:</b> ${m.committees.map((c, i) => C.esc(c) + (m.subcommittees && m.subcommittees[i] ? ` <span class="c3">(${C.esc(m.subcommittees[i])} subcommittee)</span>` : '')).join(' · ')}</div>
    </div>
    <div class="acts"><a class="btn" href="#">Original filings ↗</a></div>`;

  // ---- at a glance ----
  const tick = {};
  for (const t of mine) if (t.ticker && t.asset === 'Stock') { (tick[t.ticker] = tick[t.ticker] || { t, b: 0, s: 0 }); t.type === 'Buy' ? tick[t.ticker].b++ : tick[t.ticker].s++; }
  const tops = Object.values(tick).sort((a, b) => (b.b + b.s) - (a.b + a.s));
  const late = mine.filter((t) => t.days > 45).length;
  const first = mine.reduce((a, t) => (t.traded < a ? t.traded : a), '9999-12-31');
  const nb = mine.filter((t) => t.type === 'Buy').length;
  const short = (co) => co.replace(/ (Inc|Corp|Co|Corporation|Holdings|Platforms|Technologies|Group|Class A|Inc Class A)\b.*$/, '');
  $('#glance').innerHTML = `<span class="glance-l">At a glance</span>${C.esc(nm)} has disclosed <b>${C.plural(mine.length, 'trade')}</b> since ${C.date(first, 'my')}, most often in ${tops.slice(0, 2).map((x) => short(x.t.company)).join(' and ')}. ${Math.round(nb / mine.length * 100)}% were buys. ${late ? `<b class="late">${late} ${late === 1 ? 'was' : 'were'} reported late</b>, more than 45 days after the trade.` : 'Every trade was reported within the 45-day limit.'}`;

  // ---- stat cards ----
  const lo = mine.reduce((s, t) => s + t.amountLo, 0), hi = mine.reduce((s, t) => s + t.amountHi, 0);
  const perf = mine.filter((t) => t.vsSp !== null);
  const beat = perf.filter((t) => t.vsSp > 0).length;
  $('#stats').innerHTML = [
    ['Trades disclosed', `${mine.length}`, `since ${C.date(first, 'my')}`],
    [`Estimated value traded ${C.info('Members only report each trade as a range (for example $1,001 to $15,000), so the true total is somewhere between these two numbers.')}`, `${C.money(lo)}<small>to</small> ${C.money(hi)}`, 'all trades added up'],
    ['Late filings', `<span class="${late ? 'late' : ''}">${late}</span><small>of ${mine.length}</small>`, 'reported more than 45 days after the trade'],
    [`${C.esc(last)}’s buys vs the S&P 500 ${C.info('The S&P 500 tracks the 500 largest US companies. It is a common way to measure “the market”. Made-up numbers in this mockup.')} <span class="badge preview">Preview</span>`, perf.length ? `${beat}<small>of ${perf.length} buys</small>` : '—', perf.length ? 'beat the market, 6 months after purchase' : 'no buys to measure yet'],
  ].map(([l, v, s]) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-v">${v}</div><div class="stat-s">${s}</div></div>`).join('');

  // ---- timeline ----
  $('#tl-title').textContent = `When did ${nm} trade?`;
  let range = '2y';
  const fromFor = (r) => (r === '2y' ? new Date(C.TODAY - 730 * C.DAY).toISOString().slice(0, 10) : first.slice(0, 8) + '01');
  const drawTl = () => C.timeline($('#tl'), mine, { from: fromFor(range) });
  $('#tl-toggle').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; range = b.dataset.r; $('#tl-toggle').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); drawTl(); });
  drawTl();

  // ---- days to report ----
  $('#days-title').textContent = `How quickly does ${nm} report trades?`;
  $('#days-sub').textContent = `Half of ${last}’s trades were reported within ${C.median(mine.map((t) => t.days))} days. The law allows 45.`;
  const drawDays = () => C.daysChart($('#days'), mine, nm);
  drawDays();

  // ---- beat the market (preview) ----
  $('#beat-title').textContent = `Did ${nm}’s buys beat the market?`;
  if (perf.length) {
    const lose = perf.length - beat;
    const sorted = [...perf].sort((a, b) => b.vsSp - a.vsSp);
    const li = (t) => `<li><div class="grow">${C.rankStock(t, 'bought ' + C.date(t.traded, 'y'))}</div><span class="pct ${t.vsSp >= 0 ? 'up' : 'dn'}" data-tip="${C.esc(`Six months after this purchase, ${t.ticker} had done <b>${Math.abs(t.vsSp).toFixed(1)}% ${t.vsSp >= 0 ? 'better' : 'worse'}</b> than the S&P 500 (the 500 largest US companies).`)}">${t.vsSp >= 0 ? '+' : '−'}${Math.abs(t.vsSp).toFixed(1)}%</span></li>`;
    $('#beat').innerHTML = `
      <p class="sec-sub" style="margin:0">We compare each stock with the S&P 500 (the 500 largest US companies) over the 6 months after ${last} bought it.</p>
      <div class="beat-labels"><span>Beat the market<b>${beat}</b></span><span>Trailed the market<b>${lose}</b></span></div>
      <div class="beatbar" role="img" aria-label="${beat} buys beat the S&P 500, ${lose} trailed it"><div class="w" style="width:${beat / perf.length * 100}%"></div><div class="l" style="flex:1"></div></div>
      <div class="bw"><div><h3>Best ${Math.min(3, Math.ceil(perf.length / 2))} buys</h3><ul class="list">${sorted.slice(0, Math.min(3, Math.ceil(perf.length / 2))).map(li).join('')}</ul></div><div><h3>Worst ${Math.min(3, Math.floor(perf.length / 2))} buys</h3><ul class="list">${sorted.slice(-Math.min(3, Math.floor(perf.length / 2))).reverse().map(li).join('')}</ul></div></div>
      <p class="preview-note">Preview of a possible later feature, with made-up numbers. It needs a price data source whose terms allow showing this, so it won't be in the first version.</p>`;
  } else $('#beat').innerHTML = '<div class="empty">No stock buys in the period we can measure yet.</div>';

  // ---- most traded ----
  const max = Math.max(1, ...tops.map((x) => x.b + x.s));
  $('#tops').innerHTML = tops.slice(0, 6).map((x, i) => `<li><div class="grow">${C.rankStock(x.t)}</div>
    <div class="bar" role="img" aria-label="${x.b} buys, ${x.s} sells" style="width:${Math.max(16, (x.b + x.s) / max * 120)}px"><i style="width:${x.b / (x.b + x.s) * 100}%;background:var(--buy);animation-delay:${i * 50}ms"></i><i style="flex:1;background:var(--sell);animation-delay:${i * 50}ms"></i></div>
    <span class="counts"><span style="color:var(--buy)">${C.plural(x.b, 'buy')}</span> · <span style="color:var(--sell)">${C.plural(x.s, 'sell')}</span></span></li>`).join('');

  // ---- trade table ----
  const st = { side: 'all', asset: 'stocks', shown: 20 };
  $('#tt-filters').addEventListener('change', (e) => { st[e.target.name] = e.target.value; st.shown = 20; table(); });
  function table() {
    const rows = mine.filter((t) => (st.side === 'all' || t.type === st.side) && (st.asset === 'all' || t.asset === 'Stock'));
    $('#tt-count').textContent = C.plural(rows.length, 'trade');
    $('#trows').innerHTML = rows.slice(0, st.shown).map((t, i) => {
      let p;
      if (t.vsSp !== null) p = `<span class="pct ${t.vsSp >= 0 ? 'up' : 'dn'}" data-tip="${C.esc(`Preview (made-up number). Six months after purchase, ${t.ticker} did <b>${Math.abs(t.vsSp).toFixed(1)}% ${t.vsSp >= 0 ? 'better' : 'worse'}</b> than the S&P 500.`)}">${t.vsSp >= 0 ? '+' : '−'}${Math.abs(t.vsSp).toFixed(1)}%</span>`;
      else if (t.type === 'Buy' && t.asset === 'Stock') p = Date.parse(t.traded) > C.TODAY - 183 * C.DAY ? '<span class="c3" data-tip="Bought less than 6 months ago, so it is too early to measure.">Too soon</span>' : '<span class="c3" data-tip="Price data starts in November 2024, so older buys can’t be measured.">No data</span>';
      else p = '<span class="c3" data-tip="Only buys of stocks are measured.">—</span>';
      return `<div class="row enter" style="animation-delay:${Math.min(i, 12) * 16}ms">
        <div class="date" data-l="Trade date"><span class="num">${C.date(t.traded, 'y')}</span></div>
        <div class="date" data-l="Reported"><span class="num">${C.date(t.disclosed, 'y')}</span></div>
        <div class="full">${C.stock(t)}</div>
        <div>${C.side(t)}</div>
        <div data-l="Amount">${C.amount(t)}</div>
        <div data-l="Owner" data-tip="${C.esc('Owned by ' + C.OWNER[t.owner] + '.')}">${t.owner}</div>
        <div class="r" data-l="Days to report">${C.days(t)}</div>
        <div class="r" data-l="vs S&P 500 (preview)">${p}</div></div>`;
    }).join('') || '<div class="empty">No trades match.</div>';
    $('#tmore').hidden = rows.length <= st.shown;
    $('#tmore').textContent = `Show ${Math.min(20, rows.length - st.shown)} more trades`;
  }
  $('#tmore').addEventListener('click', () => { st.shown += 20; table(); });
  table();

  C.onResize(() => { drawTl(); drawDays(); });
})();
