/* Member page. */
(function () {
  'use strict';
  const MID = new URLSearchParams(location.search).get('id') || (window.SAMPLE ? 'whitcombe' : null);
  window.CT.ready(MID ? ['m/' + MID] : []).then(function () {
  const C = window.CT, D = C.D, $ = C.$;
  if (!MID || !C.byId[MID]) return directory(C);
  const m = C.byId[MID];
  const mine = D.trades.filter((t) => t.member === m.id && C.isTrade(t));
  const papers = D.trades.filter((t) => t.member === m.id && !C.isTrade(t));
  const dated = mine.filter(C.hasDays);
  const nFilings = m.filings || new Set(D.trades.filter((t) => t.member === m.id).map((t) => t.url)).size;
  const nm = m.name, last = m.name.split(' ').slice(-1)[0];
  document.title = `${m.name} · Capitol Tape`;
  $('#crumb').textContent = m.name;

  // ---- header ----
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const my = (iso) => `${MONTHS[+iso.slice(5, 7) - 1]} ${iso.slice(0, 4)}`;
  const served = m.until ? `In office ${m.since}–${m.until}`
    : m.appointed ? `Appointed ${my(m.appointed)} · serving through ${my(m.termEnd).replace(/^\w+/, (x) => x.slice(0, 3))}`
    : `In office since ${m.since}`;
  $('#mhead').innerHTML = `
    ${C.avatar(m, 128)}
    <div>
      <span class="badge ${m.until ? 'former' : 'current'}">${m.until ? 'Former member' : 'Current member'}</span>
      <h1 class="mname">${C.title(m)} ${C.esc(nm)}</h1>
      <div class="mline"><span class="party ${m.party}">${C.PARTY[m.party]}</span><span class="dot">·</span>${C.place(m)}<span class="dot">·</span>${served}</div>
      <div class="comms" aria-label="Committees">${m.committees.map((c, i) => `<span class="comm">${C.esc(c)}${m.subcommittees && m.subcommittees[i] ? `<span class="sub">${C.esc(m.subcommittees[i])}</span>` : ''}</span>`).join('')}</div>
    </div>
    <div class="acts"><button class="btn" type="button" id="share" data-url="https://aidangold15.github.io/capitol-tape/m/${m.id}.html">Copy link</button> <a class="btn" href="${m.chamber === 'Senate' ? 'https://efdsearch.senate.gov/search/' : 'https://disclosures-clerk.house.gov/FinancialDisclosure'}" target="_blank" rel="noopener">Original filings ↗</a></div>`;
  const sh = $('#share');
  sh.addEventListener('click', async () => { try { await navigator.clipboard.writeText(sh.dataset.url); sh.textContent = 'Link copied'; } catch (e) { prompt('Copy this link:', sh.dataset.url); } setTimeout(() => (sh.textContent = 'Copy link'), 2000); });

  // ---- at a glance ----
  const tick = {};
  for (const t of mine) if (t.ticker && t.asset === 'Stock') { (tick[t.ticker] = tick[t.ticker] || { t, b: 0, s: 0 }); t.type === 'Buy' ? tick[t.ticker].b++ : tick[t.ticker].s++; }
  const tops = Object.values(tick).sort((a, b) => (b.b + b.s) - (a.b + a.s));
  const lateT = dated.filter((t) => t.days > 45), late = lateT.length;
  const lateBy = {}; for (const t of lateT) (lateBy[t.url] = lateBy[t.url] || []).push(t);
  const bigLate = Object.values(lateBy).sort((a, b) => b.length - a.length)[0];
  let lateNote = bigLate && late >= 20 && bigLate.length / late >= 0.5 ? ` ${bigLate.length.toLocaleString('en-US')} of these were reported in a single filing on ${C.date(bigLate[0].disclosed, 'y')}.` : '';
  if (lateNote) {
    const owners = new Set(bigLate.map((t) => t.owner));
    const notes = bigLate.map((t) => t.notified).filter(Boolean).sort();
    if (owners.size === 1 && !owners.has('Self')) lateNote += ` All were ${({ Spouse: 'spouse', Joint: 'joint', Child: 'dependent child' })[[...owners][0]]} trades.`;
    if (notes.length === bigLate.length && C.ago(notes[0]) - C.ago(bigLate[0].disclosed) <= 14) {
      const a = C.date(notes[0], 'y'), b = C.date(notes[notes.length - 1], 'y');
      const sameMonth = a.slice(0, 3) === b.slice(0, 3) && a.slice(-4) === b.slice(-4);
      lateNote += ` The filing says the member was notified of them on ${a === b ? a : sameMonth ? a.replace(/, \d{4}$/, '') + '–' + b.replace(/^\w+ /, '') : a.replace(/, \d{4}$/, '') + '–' + b}.`;
    }
  }
  const first = mine.reduce((a, t) => (t.traded < a ? t.traded : a), '9999-12-31');            // first trade (timeline)
  const firstFiled = D.trades.filter((t) => t.member === m.id).reduce((a, t) => (t.disclosed < a ? t.disclosed : a), '9999-12-31');
  const nb = mine.filter((t) => t.type === 'Buy').length;
  const short = (co) => co.replace(/,?\s+(Inc|Corp|Co|Corporation|Company|Holdings|Platforms|Technologies|Group|Ltd|plc|N\.V|Class [A-C])\b.*$/i, '').replace(/[,.\s]+$/, '');
  if (papers.length) {
    $('#glance').insertAdjacentHTML('afterend', `<div class="paper-note"><span class="paper-tag"><i aria-hidden="true"></i></span><span><b>${papers.length} of ${C.plural(nFilings, 'filing')}</b> ${papers.length === 1 ? 'is' : 'are'} on paper and couldn’t be read, so the trades in ${papers.length === 1 ? 'it aren’t' : 'them aren’t'} counted here.</span><a href="#paper-filings">View originals</a></div>`);
  }
  $('#glance').innerHTML = `<span class="glance-l">At a glance</span>${C.esc(nm)} has disclosed <b>${C.plural(mine.length, 'trade')}</b> in ${C.plural(nFilings, 'filing')} since ${C.date(firstFiled, 'my')}${papers.length ? ` (${papers.length} of the filings ${papers.length === 1 ? 'was' : 'were'} on paper and ${papers.length === 1 ? 'isn’t' : 'aren’t'} counted in the trades)` : ''}${tops.length ? `, most often in ${tops.slice(0, 2).map((x) => short(x.t.company)).join(' and ')}` : ''}. ${Math.round(nb / Math.max(1, mine.length) * 100)}% were buys. ${late ? `<b class="late">${late.toLocaleString('en-US')} ${late === 1 ? 'was' : 'were'} reported more than 45 days after the trade.</b>` : 'Every trade was reported within 45 days.'}`;

  // ---- stat cards ----
  const tot = C.sumRange(mine);
  $('#stats').innerHTML = [
    ['Trades disclosed', `${mine.length.toLocaleString('en-US')}`, `in ${C.plural(nFilings, 'filing')} since ${C.date(firstFiled, 'my')}${papers.length ? `, plus ${C.plural(papers.length, 'paper filing')}` : ''}`],
    [`Estimated value traded ${C.info(tot.tip)}`, `${C.money(tot.lo)}<small>to${tot.open ? ' over' : ''}</small> ${C.money(tot.hi)}`, 'the range for every trade, added up'],
    ['Reported after 45 days', `<span class="${late ? 'late' : ''}">${late.toLocaleString('en-US')}</span><small>of ${dated.length.toLocaleString('en-US')}</small>`, `reported more than 45 days after the trade.${lateNote}${dated.length < mine.length ? ` ${mine.length - dated.length} not counted (unclear date or outside term).` : ''}`],
    ['Most traded stock', tops[0] ? `<span class="tk" style="font-size:inherit">${tops[0].t.ticker}</span><small>${C.plural(tops[0].b + tops[0].s, 'trade')}</small>` : '—', tops[0] ? `${C.plural(tops[0].b, 'buy')} and ${C.plural(tops[0].s, 'sell')} of ${C.esc(short(tops[0].t.company))}` : 'no stock trades with a ticker'],
  ].map(([l, v, s]) => `<div class="stat"><div class="stat-l">${l}</div><div class="stat-v">${v}</div><div class="stat-s">${s}</div></div>`).join('');

  // ---- timeline ----
  $('#tl-title').textContent = `When did ${nm} trade?`;
  let range = '2y';
  const fromFor = (r) => (r === '2y' ? new Date(C.TODAY - 730 * C.DAY).toISOString().slice(0, 10) : first.slice(0, 8) + '01');
  const drawTl = () => {
    const from = fromFor(range), n = mine.filter((t) => t.traded >= from).length;
    $('#tl-sub').textContent = n > 150 ? 'Each bar is one week. Green bars going up are buys; red bars going down are sells.' : 'Each dot is one trade, placed on the day it happened. Green dots are buys, red dots are sells.';
    C.timeline($('#tl'), mine, { from });
  };
  $('#tl-toggle').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; range = b.dataset.r; $('#tl-toggle').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b)); drawTl(); });
  drawTl();

  // ---- days to report ----
  $('#days-title').textContent = `How quickly does ${nm} report trades?`;
  $('#days-sub').textContent = `Half of ${last}’s trades were reported within ${C.median(dated.map((t) => t.days))} days. The STOCK Act asks for 45 or fewer.`;
  const drawDays = () => C.daysChart($('#days'), mine, nm);
  drawDays();

  // ---- most traded ----
  const max = Math.max(1, ...tops.map((x) => x.b + x.s));
  $('#tops').innerHTML = tops.slice(0, 6).map((x) => `<li class="top">
    <div class="top-row">${C.rankStock(x.t)}<span class="counts"><span style="color:var(--buy)">${C.plural(x.b, 'buy')}</span> · <span style="color:var(--sell)">${C.plural(x.s, 'sell')}</span></span></div>
    <div class="track" role="img" aria-label="${x.b} buys and ${x.s} sells"><i style="width:${(x.b / max * 100).toFixed(2)}%;background:var(--buy)"></i><i style="width:${(x.s / max * 100).toFixed(2)}%;background:var(--sell)"></i></div></li>`).join('');

  // ---- trade table ----
  const st = { side: 'all', asset: 'stocks', shown: 20 };
  $('#tt-filters').addEventListener('change', (e) => { st[e.target.name] = e.target.value; st.shown = 20; table(); });
  function table() {
    const rows = mine.filter((t) => (st.side === 'all' || t.type === st.side) && (st.asset === 'all' || t.asset === 'Stock'));
    const pp = st.side === 'all' ? papers : [];
    $('#tt-count').textContent = C.plural(rows.length, 'trade');
    $('#trows').innerHTML = rows.slice(0, st.shown).map((t, i) => {
      return `<div class="row">
        <div class="date" data-l="Trade date"><span class="num">${C.date(t.traded, 'y')}</span></div>
        <div class="date" data-l="Reported">${t.url ? `<a class="num" href="${(t.filings && t.filings[0]) || t.url}" target="_blank" rel="noopener" data-tip="Open the original filing (PDF)">${C.date(t.disclosed, 'y')} ↗</a>` : `<span class="num">${C.date(t.disclosed, 'y')}</span>`}${C.amended(t) ? `<small>${C.amended(t)}</small>` : ''}</div>
        <div class="full">${C.stock(t)}</div>
        <div>${C.side(t)}</div>
        <div data-l="Amount">${C.amount(t)}</div>
        <div data-l="Owner" data-tip="${C.esc('Owned by ' + C.OWNER[t.owner] + '.')}">${t.owner}</div>
        <div class="r" data-l="Days to report">${C.days(t)}</div>${C.trCells ? C.trCells(t) : ''}</div>`;
    }).join('') + (pp.length ? `<div class="dsep" id="paper-filings"><span>Paper filings</span><span class="c3">scanned, not read automatically</span></div>` + pp.map((p) => `<div class="row paper-row"><div class="date" data-l="Reported"><span class="num">${C.date(p.disclosed, 'y')}</span></div><div class="full" style="grid-column: span 6"><span class="paper-tag"><i aria-hidden="true"></i><span>Paper filing · <a href="${C.esc(p.url)}" target="_blank" rel="noopener">view original ↗</a></span></span></div></div>`).join('') : '') || '<div class="empty">No trades match.</div>';
    $('#tmore').hidden = rows.length <= st.shown;
    $('#tmore').textContent = `Show ${Math.min(20, rows.length - st.shown)} more trades`;
  }
  $('#tmore').addEventListener('click', () => { st.shown += 20; table(); });
  table();
  window.CT_REDRAW_TABLE = table;   // the track-record add-on redraws the table once its numbers load

  C.onResize(() => { drawTl(); drawDays(); });
  if (C.trackOn() && window.CT_TRACK) window.CT_TRACK(m, mine);
  });

  // Members index: shown when no member is picked.
  function directory(C) {
    const $ = C.$;
    document.title = 'Members · Capitol Tape';
    const list = [...C.D.members].sort((a, b) => (b.n || 0) - (a.n || 0));
    $('main').innerHTML = `<div class="head"><div><h1>Members</h1><p class="lede">Every member of the House and Senate with at least one disclosed trade since 2020, most active first.</p></div></div>
      <div class="filters"><label class="search" style="margin:0;width:320px"><input id="mq" type="search" placeholder="Filter by name, nickname or state (e.g. AL)" aria-label="Filter members"></label><span class="count" id="mcount"></span></div>
      <div class="members-grid" id="mlist"></div>`;
    const draw = (q) => {
      const f = list.filter((m) => C.matchesQuery(q, m));
      $('#mcount').textContent = C.plural(f.length, 'member');
      $('#mlist').innerHTML = f.map((m) => `<a class="mcard" href="member.html?id=${m.id}">${C.avatar(m, 44)}<div class="who-t"><span class="who-name">${C.title(m)} ${C.esc(m.name)}</span><span class="who-sub"><span class="party ${m.party}">${C.seat(m)}</span> · ${C.plural(m.n || 0, 'trade')}${m.until ? ' · Former' : ''}</span></div></a>`).join('');
    };
    $('#mq').addEventListener('input', (e) => draw(e.target.value.trim().toLowerCase()));
    draw('');
  }
})();
