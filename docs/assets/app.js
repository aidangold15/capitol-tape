/* Capitol Tape mockup — rendering for the feed and member pages. Plain JS, no libraries. */
(function () {
  'use strict';
  const D = window.SAMPLE;
  const DAY = 86400000;
  const TODAY = Date.parse(D.today);
  const byId = Object.fromEntries(D.members.map((m) => [m.id, m]));
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  // ---------- formatting ----------
  function money(n) {
    if (n >= 1e6) return '$' + Math.round(n / 1e6) + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  function moneyLong(n) {
    if (n >= 1e6) return '$' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return '$' + Math.round(n / 1e3) + 'K';
    return '$' + n;
  }
  const rangeText = (t) => money(t.amountLo) + '–' + money(t.amountHi);
  function date(s, withYear) {
    const [y, m, d] = s.split('-').map(Number);
    return MONTHS[m - 1] + ' ' + d + (withYear || y !== 2026 ? ', ' + y : '');
  }
  const ago = (s) => Math.round((TODAY - Date.parse(s)) / DAY);
  const pad = (n) => String(n).padStart(2, '0');
  function seat(m) {
    return m.chamber === 'House' ? `${m.party}-${m.state}-${pad(m.district)}` : `${m.party}-${m.state}`;
  }
  const title = (m) => (m.chamber === 'Senate' ? 'Sen.' : 'Rep.');
  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; };
  const isStockish = (t) => t.asset === 'Stock';

  // ---------- tooltip ----------
  const tip = document.createElement('div');
  tip.className = 'tip';
  document.body.appendChild(tip);
  function showTip(html, x, y) {
    tip.innerHTML = html;
    tip.classList.add('show');
    const r = tip.getBoundingClientRect();
    let left = x + 14, top = y + 14;
    if (left + r.width > innerWidth - 8) left = x - r.width - 14;
    if (top + r.height > innerHeight - 8) top = y - r.height - 14;
    tip.style.left = Math.max(8, left) + 'px';
    tip.style.top = Math.max(8, top) + 'px';
  }
  const hideTip = () => tip.classList.remove('show');

  // ---------- shared pieces ----------
  const LOG_LO = Math.log10(1000), LOG_HI = Math.log10(5e7);
  function rangeBar(t) {
    const a = (Math.log10(t.amountLo) - LOG_LO) / (LOG_HI - LOG_LO) * 100;
    const b = (Math.log10(t.amountHi) - LOG_LO) / (LOG_HI - LOG_LO) * 100;
    return `<span class="range" data-tip="range" data-lo="${t.amountLo}" data-hi="${t.amountHi}"><i style="left:${a.toFixed(1)}%;width:${Math.max(3, b - a).toFixed(1)}%"></i></span>`;
  }
  function assetCell(t) {
    const chip = t.asset !== 'Stock' ? `<span class="asset-chip">${t.asset}</span>` : '';
    const tk = t.ticker ? `<a class="tk" href="#" data-soon="ticker">${t.ticker}</a>` : `<span class="tk faint">—</span>`;
    const co = t.detail ? `${esc(t.company)} · ${esc(t.detail)}` : esc(t.company);
    return `${tk}${chip}<span class="co" title="${co}">${co}</span>`;
  }
  const side = (t) => `<span class="side ${t.type}">${t.type.toUpperCase()}</span>`;
  function daysCell(t) {
    return t.days > 45
      ? `<span class="num late">${t.days}</span><span class="late-tag">LATE</span>`
      : `<span class="num">${t.days}</span>`;
  }
  function weeklySpark(list, weeks, color) {
    const counts = new Array(weeks).fill(0);
    for (const t of list) {
      const w = Math.floor(ago(t.disclosed) / 7);
      if (w < weeks) counts[weeks - 1 - w]++;
    }
    const max = Math.max(1, ...counts), W = 60, H = 16, bw = W / weeks;
    const bars = counts.map((c, i) => {
      const h = c ? Math.max(2, (c / max) * H) : 1;
      return `<rect x="${(i * bw + .5).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 1.5).toFixed(1)}" height="${h.toFixed(1)}" fill="${c ? color : 'var(--line-2)'}" opacity="${c ? .55 + .45 * (i / weeks) : 1}"/>`;
    }).join('');
    return `<svg class="spark" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${bars}</svg>`;
  }

  // Delegated tooltips for range bars and "coming soon" links.
  document.addEventListener('mousemove', (e) => {
    const r = e.target.closest('[data-tip="range"]');
    if (r) {
      showTip(`<h4>Disclosed amount</h4><div class="row"><span class="dim">Range</span><span>${moneyLong(+r.dataset.lo)} – ${moneyLong(+r.dataset.hi)}</span></div><div class="faint" style="margin-top:6px;font-size:11px;max-width:210px;white-space:normal">Members report a range, not an exact amount. Bar shows where it sits from $1K to $50M (log scale).</div>`, e.clientX, e.clientY);
    } else if (!e.target.closest('[data-chart]')) hideTip();
  });
  document.addEventListener('click', (e) => {
    const s = e.target.closest('[data-soon]');
    if (s) { e.preventDefault(); e.stopPropagation(); showTip('<h4>Mockup</h4><div class="dim">Ticker pages arrive in the full build.</div>', e.clientX, e.clientY); setTimeout(hideTip, 1400); }
  }, true);

  // Ticker tape across the top (latest disclosures).
  function buildTape() {
    const el = $('.tape-track'); if (!el) return;
    const items = D.trades.filter((t) => t.ticker && t.asset === 'Stock').slice(0, 26).map((t) => {
      const m = byId[t.member];
      const arrow = t.type === 'Buy' ? '<span style="color:var(--buy)">▲</span>' : '<span style="color:var(--sell)">▼</span>';
      return `<span class="tape-item">${arrow}<b>${t.ticker}</b><span class="dim">${rangeText(t)}</span><span class="faint">${esc(m.name.split(' ').slice(-1)[0])} <span class="party ${m.party}">${seat(m).split('-').slice(0, 2).join('-')}</span></span></span>`;
    }).join('');
    el.innerHTML = items + items;
  }

  // Search box: "/" focuses it.
  document.addEventListener('keydown', (e) => {
    const s = $('#q');
    if (e.key === '/' && s && document.activeElement !== s) { e.preventDefault(); s.focus(); }
    if (e.key === 'Escape' && s === document.activeElement) s.blur();
  });

  // =================================================================
  // FEED PAGE
  // =================================================================
  function feedPage() {
    const st = { chamber: 'All', party: 'All', side: 'All', asset: 'Stocks', min: 0, period: 90, q: '' , shown: 40 };
    const params = new URLSearchParams(location.search);
    if (params.get('q')) { st.q = params.get('q'); $('#q').value = st.q; }

    // KPIs: last 30 days vs the 30 before.
    const in30 = D.trades.filter((t) => ago(t.disclosed) < 30);
    const prev30 = D.trades.filter((t) => ago(t.disclosed) >= 30 && ago(t.disclosed) < 60);
    const buys = in30.filter((t) => t.type === 'Buy').length;
    const late = in30.filter((t) => t.days > 45).length;
    const members = new Set(in30.map((t) => t.member)).size;
    const delta = in30.length - prev30.length;
    const buyPct = Math.round((buys / in30.length) * 100);
    $('#kpis').innerHTML = [
      ['Trades disclosed · 30D', `${in30.length}`, `<span class="${delta >= 0 ? 'pos' : 'neg'}">${delta >= 0 ? '+' : ''}${delta}</span> vs prior 30 days`],
      ['Members filing · 30D', `${members}`, `of ${D.members.filter((m) => !m.until).length} with trades on record`],
      ['Buy / sell mix', `${buyPct}<small>% buys</small>`, `<span style="display:flex;height:4px;margin-top:3px"><i style="width:${buyPct}%;background:var(--buy)"></i><i style="flex:1;background:var(--sell)"></i></span>`],
      ['Median days to disclose', `${median(in30.map((t) => t.days))}<small>days</small>`, 'trade date → public filing'],
      ['Filed late · over 45 days', `<span class="late">${late}</span><small>${Math.round(late / in30.length * 100)}% of trades</small>`, 'the STOCK Act limit is 45 days'],
    ].map(([l, v, f]) => `<div class="kpi"><div class="kpi-label">${l}</div><div class="kpi-value">${v}</div><div class="kpi-foot">${f}</div></div>`).join('');

    // Filters.
    const segs = {
      chamber: ['All', 'House', 'Senate'],
      party: ['All', 'D', 'R', 'I'],
      side: ['All', 'Buy', 'Sell'],
      asset: ['Stocks', 'All assets'],
    };
    const labels = { chamber: 'Chamber', party: 'Party', side: 'Type', asset: 'Assets' };
    const f = $('#filters');
    f.innerHTML = Object.entries(segs).map(([k, opts]) =>
      `<span class="flabel">${labels[k]}</span><span class="seg" data-k="${k}">${opts.map((o) => `<button type="button" data-v="${o}" class="${st[k] === o ? 'on' : ''}">${o === 'D' ? 'Dem' : o === 'R' ? 'Rep' : o === 'I' ? 'Ind' : o}</button>`).join('')}</span>`
    ).join('') +
      `<span class="flabel">Amount</span><select class="select" id="fmin"><option value="0">Any</option><option value="15001">$15K+</option><option value="50001">$50K+</option><option value="250001">$250K+</option><option value="1000001">$1M+</option></select>` +
      `<span class="flabel">Disclosed</span><select class="select" id="fper"><option value="30">Last 30 days</option><option value="90" selected>Last 90 days</option><option value="365">Last 12 months</option><option value="99999">Since 2020</option></select>` +
      `<span class="count" id="count"></span>`;
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const k = b.parentElement.dataset.k; st[k] = b.dataset.v; st.shown = 40;
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      renderTable(true);
    });
    $('#fmin').addEventListener('change', (e) => { st.min = +e.target.value; st.shown = 40; renderTable(true); });
    $('#fper').addEventListener('change', (e) => { st.period = +e.target.value; st.shown = 40; renderTable(true); });
    $('#q').addEventListener('input', (e) => { st.q = e.target.value.trim().toLowerCase(); st.shown = 40; renderTable(true); });
    $('#more').addEventListener('click', () => { st.shown += 40; renderTable(false); });

    function filtered() {
      return D.trades.filter((t) => {
        const m = byId[t.member];
        if (st.chamber !== 'All' && m.chamber !== st.chamber) return false;
        if (st.party !== 'All' && m.party !== st.party) return false;
        if (st.side !== 'All' && t.type !== st.side) return false;
        if (st.asset === 'Stocks' && !isStockish(t)) return false;
        if (t.amountHi < st.min) return false;
        if (ago(t.disclosed) >= st.period) return false;
        if (st.q) {
          const hay = (m.name + ' ' + (t.ticker || '') + ' ' + t.company + ' ' + m.state).toLowerCase();
          if (!hay.includes(st.q.toLowerCase())) return false;
        }
        return true;
      });
    }

    let lastCount = 0;
    function renderTable(reset) {
      const rows = filtered();
      $('#count').textContent = `${rows.length} trade${rows.length === 1 ? '' : 's'}`;
      const body = $('#feed tbody');
      const start = reset ? 0 : lastCount;
      const slice = rows.slice(start, st.shown);
      const html = slice.map((t, i) => {
        const m = byId[t.member];
        return `<tr class="clickable enter" style="animation-delay:${Math.min(i, 20) * 14}ms" data-href="member.html?id=${m.id}">
          <td><span class="num">${date(t.disclosed)}</span><span class="co faint" style="margin-top:4px">${ago(t.disclosed) === 0 ? 'today' : ago(t.disclosed) + 'd ago'}</span></td>
          <td><div class="who"><span class="pbar ${m.party}"></span><div><a class="who-name" href="member.html?id=${m.id}">${title(m)} ${esc(m.name)}</a><div class="tag" style="margin-top:4px"><span class="party ${m.party}">${seat(m)}</span> · ${m.chamber}${m.until ? ' · Former' : ''}</div></div></div></td>
          <td>${assetCell(t)}</td>
          <td>${side(t)}</td>
          <td><div class="amt"><span class="amt-text">${rangeText(t)}</span>${rangeBar(t)}</div></td>
          <td><span class="num dim">${date(t.traded)}</span></td>
          <td class="r">${daysCell(t)}</td>
          <td><span class="owner">${t.owner}</span></td>
        </tr>`;
      }).join('');
      if (reset) body.innerHTML = html; else body.insertAdjacentHTML('beforeend', html);
      lastCount = Math.min(rows.length, st.shown);
      $('#feed-empty').hidden = rows.length > 0;
      $('#more').hidden = rows.length <= st.shown;
      $('#more').textContent = `SHOW ${Math.min(40, rows.length - st.shown)} MORE`;
    }
    $('#feed tbody').addEventListener('click', (e) => {
      if (e.target.closest('a')) return;
      const tr = e.target.closest('tr[data-href]'); if (tr) location.href = tr.dataset.href;
    });
    renderTable(true);

    // Rail.
    function tickerRank(sideName, days) {
      const list = D.trades.filter((t) => t.type === sideName && t.ticker && t.asset === 'Stock' && ago(t.disclosed) < days);
      const g = {};
      for (const t of list) (g[t.ticker] = g[t.ticker] || { t: t.ticker, co: t.company, n: 0, mem: new Set(), list: [] }).n++, g[t.ticker].mem.add(t.member), g[t.ticker].list.push(t);
      return Object.values(g).sort((a, b) => b.n - a.n || b.mem.size - a.mem.size).slice(0, 6);
    }
    function renderRank(el, sideName, days) {
      const color = sideName === 'Buy' ? 'var(--buy)' : 'var(--sell)';
      el.innerHTML = tickerRank(sideName, days).map((r, i) =>
        `<li><span class="i">${i + 1}</span><span class="nm"><a class="tk" href="#" data-soon="ticker">${r.t}</a><small>${esc(r.co)} · ${r.mem.size} member${r.mem.size > 1 ? 's' : ''}</small></span>${weeklySpark(r.list, days > 30 ? 13 : 5, color)}<span class="n">${r.n}</span></li>`
      ).join('');
    }
    document.querySelectorAll('[data-rank]').forEach((panel) => {
      const sideName = panel.dataset.rank;
      const list = $('.rank', panel);
      const tabs = $('.tabs', panel);
      tabs.addEventListener('click', (e) => {
        const b = e.target.closest('button'); if (!b) return;
        tabs.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
        renderRank(list, sideName, +b.dataset.d);
      });
      renderRank(list, sideName, 30);
    });

    // Most active members (90D) and latest filers.
    const act = {};
    for (const t of D.trades) if (ago(t.disclosed) < 90) (act[t.member] = act[t.member] || []).push(t);
    $('#active').innerHTML = Object.entries(act).sort((a, b) => b[1].length - a[1].length).slice(0, 6).map(([id, list], i) => {
      const m = byId[id];
      return `<li><span class="i">${i + 1}</span><span class="nm"><a class="who-name" href="member.html?id=${id}">${esc(m.name)}</a><small><span class="party ${m.party}">${seat(m)}</span> · ${m.chamber}</small></span>${weeklySpark(list, 13, 'var(--text-2)')}<span class="n">${list.length}</span></li>`;
    }).join('');

    const filings = {};
    for (const t of D.trades) { const k = t.member + t.disclosed; (filings[k] = filings[k] || { m: t.member, d: t.disclosed, n: 0, late: 0 }).n++; if (t.days > 45) filings[k].late++; }
    $('#filers').innerHTML = Object.values(filings).sort((a, b) => (a.d < b.d ? 1 : -1)).slice(0, 7).map((f) => {
      const m = byId[f.m];
      return `<li style="grid-template-columns:minmax(0,1fr) auto auto"><span class="nm"><a class="who-name" href="member.html?id=${m.id}">${esc(m.name)}</a><small><span class="party ${m.party}">${seat(m)}</span> · ${f.n} trade${f.n > 1 ? 's' : ''}${f.late ? ' · <span class="late">' + f.late + ' late</span>' : ''}</small></span><span></span><span class="n dim" style="min-width:52px">${date(f.d)}</span></li>`;
    }).join('');
  }

  // =================================================================
  // MEMBER PAGE
  // =================================================================
  function memberPage() {
    const id = new URLSearchParams(location.search).get('id') || 'whitcombe';
    const m = byId[id] || byId.whitcombe;
    const mine = D.trades.filter((t) => t.member === m.id);
    document.title = `${m.name} · Capitol Tape`;

    const initials = m.name.split(' ').map((w) => w[0]).join('').slice(0, 2);
    const served = m.until ? `${m.since}–${m.until}` : `Since ${m.since}`;
    $('#mhead').innerHTML = `
      <div class="photo ${m.party}"><span>${initials}</span><em>Photo · congress-legislators</em></div>
      <div>
        <span class="status ${m.until ? '' : 'cur'}">${m.until ? 'Former member' : 'Current member'}</span>
        <div class="mname">${title(m)} ${esc(m.name)}</div>
        <div class="mline">
          <span class="party ${m.party}" style="font-weight:500">${{ D: 'Democrat', R: 'Republican', I: 'Independent' }[m.party]}</span><span class="sep"></span>
          <span>${m.chamber === 'House' ? `${m.state} · District ${m.district}` : `${m.state} · U.S. Senate`}</span><span class="sep"></span>
          <span class="num">${served}</span>
        </div>
        <div class="comms">${m.committees.map((c, i) => `<span class="comm"><b>${esc(c)}</b>${m.subcommittees && m.subcommittees[i] ? ' · ' + esc(m.subcommittees[i]) : ''}</span>`).join('')}</div>
      </div>
      <div class="mactions"><button class="btn" type="button">Original filings ↗</button><button class="btn" type="button">Copy link</button></div>`;

    // Stats.
    const lo = mine.reduce((s, t) => s + t.amountLo, 0), hi = mine.reduce((s, t) => s + t.amountHi, 0);
    const tick = {};
    for (const t of mine) if (t.ticker) { const k = t.ticker; (tick[k] = tick[k] || { t: k, co: t.company, b: 0, s: 0 }); t.type === 'Buy' ? tick[k].b++ : tick[k].s++; }
    const topT = Object.values(tick).sort((a, b) => (b.b + b.s) - (a.b + a.s)).slice(0, 8);
    const lates = mine.filter((t) => t.days > 45).length;
    const perf = mine.filter((t) => t.vsSpy !== null);
    const avg = perf.length ? perf.reduce((s, t) => s + t.vsSpy, 0) / perf.length : null;
    const beat = perf.filter((t) => t.vsSpy > 0).length;
    const first = mine.reduce((a, t) => (t.traded < a ? t.traded : a), '9999');
    $('#kpis').innerHTML = [
      ['Trades disclosed', `${mine.length}`, `since ${date(first, true)}`],
      ['Disclosed volume', `${moneyLong(lo)}<small>–</small>${moneyLong(hi)}`, 'sum of reported ranges'],
      ['Most traded', topT[0] ? `<span>${topT[0].t}</span><small>${topT[0].b + topT[0].s} trades</small>` : '—', topT[0] ? esc(topT[0].co) : ''],
      ['Late filer', `<span class="${lates ? 'late' : ''}">${lates}</span><small>of ${mine.length} over 45 days</small>`, `median ${median(mine.map((t) => t.days))} days to disclose`],
      ['Buys vs SPY · 6M', avg === null ? '<span class="na">NOT AVAILABLE</span>' : `${avg >= 0 ? '+' : ''}${avg.toFixed(1)}<small>pts avg</small>`, avg === null ? 'no buys since Nov 2024' : `${beat} of ${perf.length} buys beat SPY · since Nov 2024`],
    ].map(([l, v, f]) => `<div class="kpi"><div class="kpi-label">${l}</div><div class="kpi-value">${v}</div><div class="kpi-foot">${f}</div></div>`).join('');

    // Top tickers.
    const maxT = Math.max(1, ...topT.map((x) => x.b + x.s));
    $('#toptk').innerHTML = topT.map((x, i) => `<div class="toprow"><a class="tk" href="#" data-soon="ticker">${x.t}</a>
      <div class="stack" style="width:${((x.b + x.s) / maxT * 100).toFixed(1)}%"><i style="width:${(x.b / (x.b + x.s) * 100).toFixed(1)}%;background:var(--buy);animation-delay:${i * 40}ms"></i><i style="flex:1;background:var(--sell);animation-delay:${i * 40}ms"></i></div>
      <span class="num r" style="text-align:right">${x.b + x.s}</span></div>`).join('') || '<div class="empty">No ticker trades</div>';

    // Activity chart (monthly buys up, sells down).
    function activityChart() {
      const box = $('#activity');
      const W = box.clientWidth - 28, H = 210, padL = 28, padB = 22, padT = 8;
      const start = new Date(Date.UTC(+first.slice(0, 4), +first.slice(5, 7) - 1, 1));
      const months = [];
      for (let d = new Date(start); d <= new Date(TODAY); d.setUTCMonth(d.getUTCMonth() + 1)) months.push({ y: d.getUTCFullYear(), m: d.getUTCMonth(), b: 0, s: 0, bl: 0, sl: 0 });
      const idx = (s) => (+s.slice(0, 4) - months[0].y) * 12 + (+s.slice(5, 7) - 1 - months[0].m);
      for (const t of mine) { const k = idx(t.traded); if (months[k]) { if (t.type === 'Buy') { months[k].b++; months[k].bl += t.amountLo; } else { months[k].s++; months[k].sl += t.amountLo; } } }
      const max = Math.max(1, ...months.map((x) => Math.max(x.b, x.s)));
      const iw = W - padL, mid = padT + (H - padT - padB) / 2, half = (H - padT - padB) / 2 - 2;
      const bw = iw / months.length;
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-chart>`;
      // grid + axis
      const step = max <= 4 ? 1 : Math.ceil(max / 4);
      svg += `<g class="axis">`;
      for (let v = step; v <= max; v += step) {
        const dy = (v / max) * half;
        svg += `<line x1="${padL}" x2="${W}" y1="${mid - dy}" y2="${mid - dy}" stroke-dasharray="2 3"/><line x1="${padL}" x2="${W}" y1="${mid + dy}" y2="${mid + dy}" stroke-dasharray="2 3"/>`;
        svg += `<text x="${padL - 8}" y="${mid - dy + 3}" text-anchor="end">${v}</text><text x="${padL - 8}" y="${mid + dy + 3}" text-anchor="end">${v}</text>`;
      }
      svg += `<line x1="${padL}" x2="${W}" y1="${mid}" y2="${mid}" style="stroke:var(--line-2)"/>`;
      months.forEach((mo, i) => { if (mo.m === 0) svg += `<line x1="${padL + i * bw}" x2="${padL + i * bw}" y1="${padT}" y2="${H - padB}"/><text x="${padL + i * bw + 4}" y="${H - 6}">${mo.y}</text>`; });
      svg += `</g>`;
      // perf-data boundary
      const pk = idx(D.perfStart);
      if (pk > 0 && pk < months.length) svg += `<g class="axis"><line x1="${padL + pk * bw}" x2="${padL + pk * bw}" y1="${padT}" y2="${H - padB}" style="stroke:var(--accent);opacity:.45"/><text x="${padL + pk * bw + 4}" y="${padT + 9}" style="fill:var(--accent);opacity:.8">PRICE DATA FROM HERE</text></g>`;
      months.forEach((mo, i) => {
        const x = padL + i * bw + Math.max(.5, bw * .14), w = Math.max(1, bw * .72);
        const hb = (mo.b / max) * half, hs = (mo.s / max) * half;
        svg += `<g class="col" data-i="${i}">`;
        if (mo.b) svg += `<rect class="vis" x="${x.toFixed(1)}" y="${(mid - hb).toFixed(1)}" width="${w.toFixed(1)}" height="${hb.toFixed(1)}" fill="var(--buy)" style="transform-origin:0 ${mid}px;animation:growy .5s var(--ease) ${Math.min(i * 6, 400)}ms both"/>`;
        if (mo.s) svg += `<rect class="vis" x="${x.toFixed(1)}" y="${mid.toFixed(1)}" width="${w.toFixed(1)}" height="${hs.toFixed(1)}" fill="var(--sell)" style="transform-origin:0 ${mid}px;animation:growy .5s var(--ease) ${Math.min(i * 6, 400)}ms both"/>`;
        svg += `<rect class="bar-hit" x="${(padL + i * bw).toFixed(1)}" y="${padT}" width="${bw.toFixed(1)}" height="${H - padT - padB}"/></g>`;
      });
      svg += `</svg>`;
      box.innerHTML = svg;
      const s = $('svg', box);
      s.addEventListener('mousemove', (e) => {
        const g = e.target.closest('.col');
        s.querySelectorAll('.col.hover').forEach((x) => x !== g && x.classList.remove('hover'));
        if (!g) return hideTip();
        g.classList.add('hover');
        const mo = months[+g.dataset.i];
        showTip(`<h4>${MONTHS[mo.m]} ${mo.y}</h4>
          <div class="row"><span style="color:var(--buy)">Buys</span><span>${mo.b}</span></div>
          <div class="row"><span style="color:var(--sell)">Sells</span><span>${mo.s}</span></div>
          <div class="row"><span class="dim">Min. disclosed</span><span>${moneyLong(mo.bl + mo.sl)}</span></div>`, e.clientX, e.clientY);
      });
      s.addEventListener('mouseleave', () => { hideTip(); s.querySelectorAll('.col.hover').forEach((x) => x.classList.remove('hover')); });
    }
    const styleEl = document.createElement('style');
    styleEl.textContent = '@keyframes growy{from{transform:scaleY(0)}}';
    document.head.appendChild(styleEl);
    activityChart();
    let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(activityChart, 120); });

    // Days-to-disclose histogram.
    function lateChart() {
      const box = $('#latechart');
      const W = box.clientWidth - 28, H = 120, padB = 20, padT = 6;
      const edges = [0, 10, 20, 30, 40, 45, 60, 90, 120, Infinity];
      const lbl = ['0', '10', '20', '30', '40', '45', '60', '90', '120+'];
      const bins = edges.slice(0, -1).map((a, i) => ({ a, b: edges[i + 1], n: 0 }));
      for (const t of mine) for (const bn of bins) if (t.days >= bn.a && t.days < bn.b) { bn.n++; break; }
      const max = Math.max(1, ...bins.map((b) => b.n)), bw = W / bins.length;
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-chart><g class="axis">`;
      bins.forEach((bn, i) => svg += `<text x="${i * bw}" y="${H - 5}">${lbl[i]}</text>`);
      svg += `<line x1="${5 * bw}" x2="${5 * bw}" y1="0" y2="${H - padB}" style="stroke:var(--accent)" stroke-dasharray="3 3"/></g>`;
      bins.forEach((bn, i) => {
        const h = (bn.n / max) * (H - padB - padT - 10);
        svg += `<g class="col" data-i="${i}"><rect class="vis" x="${i * bw + 1}" y="${H - padB - h}" width="${bw - 3}" height="${Math.max(bn.n ? 2 : 0, h)}" fill="${bn.a >= 45 ? 'var(--accent)' : 'var(--text-3)'}" opacity="${bn.a >= 45 ? .9 : .6}"/><rect class="bar-hit" x="${i * bw}" y="0" width="${bw}" height="${H - padB}"/></g>`;
      });
      svg += `</svg>`;
      box.innerHTML = svg;
      const s = $('svg', box);
      s.addEventListener('mousemove', (e) => {
        const g = e.target.closest('.col'); if (!g) return hideTip();
        const bn = bins[+g.dataset.i];
        showTip(`<h4>${bn.b === Infinity ? bn.a + '+ days' : bn.a + '–' + (bn.b - 1) + ' days'}</h4><div class="row"><span class="dim">Trades</span><span>${bn.n}</span></div>${bn.a >= 45 ? '<div class="late" style="font-size:11px;margin-top:4px">Past the 45-day limit</div>' : ''}`, e.clientX, e.clientY);
      });
      s.addEventListener('mouseleave', hideTip);
    }
    lateChart();
    addEventListener('resize', () => setTimeout(lateChart, 130));

    // Buys vs SPY: one dot per buy, distance from the SPY line.
    function perfPlot() {
      const box = $('#perfplot');
      const W = box.clientWidth - 28, H = 150, padT = 22, padB = 22, lim = 25;
      if (!perf.length) { box.innerHTML = '<div class="empty">No buys since Nov 2024, so no comparison yet.</div>'; return; }
      const x = (v) => ((Math.max(-lim, Math.min(lim, v)) + lim) / (2 * lim)) * W;
      const rows = 5, rh = (H - padT - padB) / rows;
      let svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" data-chart><g class="axis">`;
      for (const v of [-20, -10, 10, 20]) svg += `<line x1="${x(v)}" x2="${x(v)}" y1="${padT}" y2="${H - padB}" stroke-dasharray="2 3"/><text x="${x(v)}" y="${H - 6}" text-anchor="middle">${v > 0 ? '+' : '−'}${Math.abs(v)}</text>`;
      svg += `<line x1="${x(0)}" x2="${x(0)}" y1="${padT - 8}" y2="${H - padB}" style="stroke:var(--text-2)"/><text x="${x(0)}" y="${padT - 12}" text-anchor="middle" style="fill:var(--text-2)">SPY</text>`;
      svg += `<text x="0" y="${padT - 12}">TRAILED SPY</text><text x="${W}" y="${padT - 12}" text-anchor="end">BEAT SPY</text></g>`;
      const avgX = x(avg);
      svg += `<line x1="${avgX}" x2="${avgX}" y1="${padT}" y2="${H - padB}" style="stroke:var(--accent)" stroke-width="1.5"/><text class="mono" x="${avgX + 5}" y="${H - padB - 4}" style="font:500 10px var(--mono);fill:var(--accent)">AVG ${avg >= 0 ? '+' : '−'}${Math.abs(avg).toFixed(1)}</text>`;
      perf.forEach((t, i) => {
        const cy = padT + rh * (i % rows) + rh / 2;
        svg += `<circle class="dot" data-i="${i}" cx="${x(t.vsSpy).toFixed(1)}" cy="${cy.toFixed(1)}" r="4" fill="var(--text)" fill-opacity=".6" style="animation:rowin .4s var(--ease) ${i * 12}ms both"/>`;
      });
      svg += `</svg>`;
      box.innerHTML = svg;
      const s = $('svg', box);
      s.addEventListener('mousemove', (e) => {
        const c = e.target.closest('.dot'); if (!c) return hideTip();
        const t = perf[+c.dataset.i];
        showTip(`<h4>${t.ticker} · bought ${date(t.traded, true)}</h4><div class="row"><span class="dim">vs SPY, 6M</span><span>${t.vsSpy >= 0 ? '+' : '−'}${Math.abs(t.vsSpy).toFixed(1)} pts</span></div><div class="row"><span class="dim">Amount</span><span>${rangeText(t)}</span></div><div class="row"><span class="dim">Owner</span><span>${t.owner}</span></div>`, e.clientX, e.clientY);
      });
      s.addEventListener('mouseleave', hideTip);
    }
    perfPlot();
    addEventListener('resize', () => setTimeout(perfPlot, 140));

    // Trades table.
    const st = { side: 'All', asset: 'Stocks', shown: 25 };
    const f = $('#mfilters');
    f.innerHTML = `<span class="flabel">Type</span><span class="seg" data-k="side"><button class="on" data-v="All">All</button><button data-v="Buy">Buys</button><button data-v="Sell">Sells</button></span>
      <span class="flabel">Assets</span><span class="seg" data-k="asset"><button class="on" data-v="Stocks">Stocks</button><button data-v="All assets">All assets</button></span><span class="count" id="mcount"></span>`;
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      st[b.parentElement.dataset.k] = b.dataset.v; st.shown = 25;
      b.parentElement.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
      render();
    });
    function render() {
      const rows = mine.filter((t) => (st.side === 'All' || t.type === st.side) && (st.asset !== 'Stocks' || isStockish(t)));
      $('#mcount').textContent = `${rows.length} trades`;
      $('#mtrades tbody').innerHTML = rows.slice(0, st.shown).map((t, i) => {
        let perfCell;
        if (t.vsSpy !== null) perfCell = `<span class="num ${t.vsSpy >= 0 ? 'pos' : 'neg'}">${t.vsSpy >= 0 ? '+' : '−'}${Math.abs(t.vsSpy).toFixed(1)}</span>`;
        else if (t.type === 'Sell' || !t.ticker || t.asset === 'Bond') perfCell = '<span class="faint">—</span>';
        else perfCell = '<span class="na" title="Price data starts Nov 2024">NOT AVAILABLE</span>';
        return `<tr class="enter" style="animation-delay:${Math.min(i, 20) * 14}ms">
          <td><span class="num">${date(t.disclosed, true)}</span></td>
          <td><span class="num dim">${date(t.traded, true)}</span></td>
          <td>${assetCell(t)}</td>
          <td>${side(t)}</td>
          <td><div class="amt"><span class="amt-text">${rangeText(t)}</span>${rangeBar(t)}</div></td>
          <td><span class="owner">${t.owner}</span></td>
          <td class="r">${daysCell(t)}</td>
          <td class="r">${perfCell}</td></tr>`;
      }).join('');
      $('#mmore').hidden = rows.length <= st.shown;
      $('#mmore').textContent = `SHOW ${Math.min(25, rows.length - st.shown)} MORE`;
    }
    $('#mmore').addEventListener('click', () => { st.shown += 25; render(); });
    render();

    $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') location.href = 'index.html?q=' + encodeURIComponent(e.target.value); });
  }

  buildTape();
  if (document.body.dataset.page === 'feed') feedPage();
  if (document.body.dataset.page === 'member') memberPage();
})();
