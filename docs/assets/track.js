/* Track record add-on for member pages. Only runs when the switch is on (config.js) or with
   ?preview=track-record. Reads docs/data/tr/{bioguide}.json, which holds derived % figures only. */
(function () {
  'use strict';
  const PERIODS = [['1m', '1 month', 'month'], ['3m', '3 months', '3 months'], ['6m', '6 months', '6 months'], ['12m', '12 months', '12 months']];
  const BASES = [['trade', 'From trade date'], ['report', 'From report date']];
  const MIN_TRADES = 10;

  window.CT_TRACK = async function (m, mine) {
    const C = window.CT, $ = C.$;
    const data = await C.loadTR(m.id);
    if (!data) return;
    C.trBanner(data.synthetic);
    const tr = data.trades || {};
    const byId = Object.fromEntries(mine.map((t) => [t.id, t]));
    const nm = m.name, last = m.name.split(' ').filter((w) => !/^(Jr\.?|Sr\.?|II|III|IV)$/.test(w)).slice(-1)[0];

    // Per-trade cells in the main table: since the trade, and vs the S&P 500 since the trade.
    C.trCells = (t) => {
      const r = tr[t.id] && tr[t.id].trade && tr[t.id].trade.now;
      if (!r) return `<div class="r" data-l="Since trade"><span class="c3" data-tip="${C.esc('Not measured: only stocks with a ticker and price data are included (no options, bonds or funds).')}">—</span></div><div class="r" data-l="vs S&P 500"><span class="c3">—</span></div>`;
      const tip = (x) => C.esc(`<span class='tip-h'>${x}</span>From the trade date (${C.date(t.traded, 'y')}) to today. Every trade counts the same because amounts are only ranges.${data.synthetic ? '<br><b>Preview: made-up prices.</b>' : ''}`);
      return `<div class="r" data-l="Since trade"><span class="pct ${r[0] < 0 ? 'dn' : ''}" data-tip="${tip(`${t.ticker} ${r[0] >= 0 ? 'rose' : 'fell'} ${Math.abs(r[0]).toFixed(1)}% since the trade`)}">${C.pct(r[0])}</span></div>
        <div class="r" data-l="vs S&P 500"><span class="pct ${r[0] - r[1] < 0 ? 'dn' : ''}" data-tip="${tip(`${Math.abs(r[0] - r[1]).toFixed(1)}% ${r[0] - r[1] >= 0 ? 'better' : 'worse'} than the S&P 500 (which moved ${C.pct(r[1])})`)}">${C.pct(r[0] - r[1])}</span></div>`;
    };
    const head = document.querySelector('.rhead.trades-grid');
    if (head && !head.classList.contains('with-tr')) {
      head.classList.add('with-tr');
      head.insertAdjacentHTML('beforeend', `<span class="r">Since trade</span><span class="r">vs S&amp;P 500</span>`);
      $('#trows').classList.add('with-tr');
      if (window.CT_REDRAW_TABLE) window.CT_REDRAW_TABLE();
    }

    // Section
    const sec = document.createElement('section');
    sec.className = 'sec'; sec.id = 'track';
    $('#stats').insertAdjacentElement('afterend', sec);
    const st = { p: '6m', b: 'trade' };
    const ex = data.excluded || {};
    const exN = Object.values(ex).reduce((a, b) => a + b, 0);
    const measured = Object.keys(tr).length;
    const spouse = Object.keys(tr).filter((id) => byId[id] && byId[id].owner !== 'Self').length;

    function draw() {
      const s = data.summary[st.b][st.p];
      const pl = PERIODS.find((x) => x[0] === st.p);
      const recs = Object.entries(tr).map(([id, r]) => ({ t: byId[id], r: r[st.b] && r[st.b][st.p] })).filter((x) => x.t && x.r);
      const buys = recs.filter((x) => x.t.type === 'Buy').map((x) => ({ ...x, vs: x.r[0] - x.r[1] })).sort((a, b) => b.vs - a.vs);
      const enough = measured >= MIN_TRADES && s.buys.n + s.sells.n >= MIN_TRADES;
      const enoughAny = enough;
      const ctl = `<div class="tr-ctl"><div class="toggle" id="tr-p">${PERIODS.map(([k, l]) => `<button data-v="${k}" class="${k === st.p ? 'on' : ''}">${l}</button>`).join('')}</div>
        <div class="toggle" id="tr-b">${BASES.map(([k, l]) => `<button data-v="${k}" class="${k === st.b ? 'on' : ''}">${l}</button>`).join('')}</div></div>`;
      let body;
      if (!enough) {
        body = `<div class="tr-empty"><b>Not enough trades to judge</b>${C.esc(nm)} has ${C.plural(s.buys.n + s.sells.n, 'stock trade')} that can be measured over ${pl[1]} (we need at least ${MIN_TRADES}). Try a shorter period, or check back as more time passes.</div>`;
      } else {
        const li = (x) => `<li><div class="grow">${C.rankStock(x.t, `${x.t.type === 'Buy' ? 'bought' : 'sold'} ${C.date(x.t.traded, 'y')}`)}</div>${x.t.owner !== 'Self' ? `<span class="owner-chip" data-tip="${C.esc('Owned by ' + C.OWNER[x.t.owner] + '.')}">${x.t.owner}</span>` : ''}
          <span class="pct ${x.vs < 0 ? 'dn' : ''}" data-tip="${C.esc(`Over the ${pl[2]} after the ${st.b === 'trade' ? 'trade' : 'report'}, ${x.t.ticker} ${x.r[0] >= 0 ? 'rose' : 'fell'} ${Math.abs(x.r[0]).toFixed(1)}% while the S&P 500 moved ${C.pct(x.r[1])}: ${Math.abs(x.vs).toFixed(1)}% ${x.vs >= 0 ? 'better' : 'worse'} than the market.`)}">${C.pct(x.vs)}</span></li>`;
        const n = Math.min(5, Math.floor(buys.length / 2));
        body = `
          <p class="tr-head">Of ${C.esc(nm)}’s <b>${C.plural(s.buys.n, 'stock buy')}</b>, <b>${Math.round(s.buys.rate)}%</b> beat the S&P 500 over the next ${pl[2]}.${s.sells.n ? ` After <b>${Math.round(s.sells.rate)}%</b> of ${C.plural(s.sells.n, 'sale')}, the stock went on to do worse than the S&P 500.` : ''}</p>
          <p class="tr-basis">Now measured from the <b>${st.b === 'trade' ? 'trade date' : 'report date'}</b>. The trade date shows how the member’s own trade did; the report date shows how someone copying it the day it became public would have done.</p>
          <div class="stats">
            <div class="stat"><div class="stat-l">Buys that beat the S&P 500</div><div class="stat-v">${Math.round(s.buys.rate)}%</div><div class="stat-s">${s.buys.good} of ${C.plural(s.buys.n, 'buy')}, over ${pl[1]}</div></div>
            <div class="stat"><div class="stat-l">Average buy vs the S&P 500</div><div class="stat-v">${C.pct(s.buys.avg)}</div><div class="stat-s">per trade over ${pl[1]}, every trade counted equally</div></div>
            <div class="stat"><div class="stat-l">Sales followed by a weaker stock ${C.info('A sale looks well timed if the stock then did worse than the S&P 500. This doesn’t mean the member knew anything.')}</div><div class="stat-v">${s.sells.n ? Math.round(s.sells.rate) + '%' : '—'}</div><div class="stat-s">${s.sells.n ? `${s.sells.good} of ${C.plural(s.sells.n, 'sale')}` : 'no sales to measure'}</div></div>
            <div class="stat"><div class="stat-l">After a sale, stock vs the S&P 500</div><div class="stat-v">${s.sells.n ? C.pct(s.sells.avg) : '—'}</div><div class="stat-s">${s.sells.n ? (s.sells.avg < 0 ? 'on average the stock lagged after the sale' : 'on average the stock kept up or did better') : ''}</div></div>
          </div>
          ${n ? `<div class="tr-lists"><div><h3>Best ${n} buys vs the S&P 500</h3><ul class="list">${buys.slice(0, n).map(li).join('')}</ul></div><div><h3>Worst ${n} buys vs the S&P 500</h3><ul class="list">${buys.slice(-n).reverse().map(li).join('')}</ul></div></div>` : ''}`;
      }
      const LABEL = { option: ['option', 'options'], bond: ['bond', 'bonds'], 'fund or other': ['fund or other asset', 'funds or other assets'], 'no ticker': ['stock without a ticker', 'stocks without a ticker'], exchange: ['exchange', 'exchanges'], 'no price data': ['stock without price data', 'stocks without price data'] };
      const exParts = Object.entries(ex).filter(([, v]) => v).map(([k, v]) => `${v.toLocaleString('en-US')} ${(LABEL[k] || [k, k])[v === 1 ? 0 : 1]}`);
      sec.innerHTML = `<div class="sec-head"><div><h2>Did ${C.esc(nm)}’s trades beat the market? ${data.synthetic ? '<span class="badge preview">Preview · made-up prices</span>' : ''}</h2>
          <p class="sec-sub">Compared with the S&P 500 (the 500 largest US companies) ${C.info('Past results don’t predict future ones. Not financial advice.')}</p></div></div>
        <div style="margin-bottom:14px">${ctl}</div>
        ${body}
        <ul class="tr-notes">
          <li>Every trade counts the same: members only report amounts as ranges, so we can’t weight by dollars.</li>
          <li>Only stocks with a ticker are measured (${C.plural(measured, 'trade')}).${exN ? ` Not measured: ${exParts.join(', ')}.` : ''}</li>
          ${spouse ? `<li>Includes ${C.plural(spouse, 'trade')} made by a spouse, jointly or by a dependent child${enoughAny ? ' (labelled in the lists)' : ''}.</li>` : ''}
          <li>Past results don’t predict future ones. Not financial advice.</li>
        </ul>`;
      sec.querySelector('#tr-p').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.p = b.dataset.v; draw(); } });
      sec.querySelector('#tr-b').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { st.b = b.dataset.v; draw(); } });
    }
    draw();
  };
})();
