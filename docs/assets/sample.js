/* MOCKUP SAMPLE DATA — every member and trade here is fictional.
   Generated with a fixed seed so the page looks the same on every load. */
(function () {
  'use strict';

  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const R = rng(20261130);
  const pick = (arr) => arr[Math.floor(R() * arr.length)];
  const weighted = (pairs) => {
    const total = pairs.reduce((s, p) => s + p[1], 0);
    let x = R() * total;
    for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; }
    return pairs[pairs.length - 1][0];
  };
  const normal = () => {
    let u = 0, v = 0;
    while (!u) u = R();
    while (!v) v = R();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  };

  const TODAY = new Date(Date.UTC(2026, 10, 30));
  const DAY = 86400000;
  const iso = (d) => d.toISOString().slice(0, 10);
  const weekday = (d) => {
    while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d = new Date(d - DAY);
    return d;
  };

  const MEMBERS = [
    { id: 'whitcombe', name: 'Dana Whitcombe', chamber: 'House', party: 'D', state: 'OH', district: 9, since: 2015, until: null,
      committees: ['Financial Services', 'Science, Space, and Technology'], subcommittees: ['Capital Markets', 'Research and Technology'], w: 3 },
    { id: 'voss', name: 'Harlan Voss', chamber: 'Senate', party: 'R', state: 'MT', since: 2019, until: null,
      committees: ['Armed Services', 'Energy and Natural Resources'], w: 2.4 },
    { id: 'quintero-hale', name: 'Marisol Quintero-Hale', chamber: 'House', party: 'D', state: 'NM', district: 2, since: 2021, until: null,
      committees: ['Energy and Commerce'], w: 1.6 },
    { id: 'lindqvist', name: 'Everett Lindqvist', chamber: 'House', party: 'R', state: 'MN', district: 6, since: 2017, until: null,
      committees: ['Ways and Means'], w: 2.2 },
    { id: 'raman-okafor', name: 'Priya Raman-Okafor', chamber: 'Senate', party: 'D', state: 'WA', since: 2023, until: null,
      committees: ['Banking, Housing, and Urban Affairs', 'Commerce, Science, and Transportation'], w: 1.2 },
    { id: 'brannock', name: 'Thaddeus Brannock', chamber: 'House', party: 'R', state: 'TX', district: 31, since: 2013, until: null,
      committees: ['Armed Services', 'Homeland Security'], w: 2.8 },
    { id: 'abernathy', name: 'Celeste Abernathy', chamber: 'House', party: 'R', state: 'GA', district: 11, since: 2019, until: null,
      committees: ['Appropriations'], w: 1.4 },
    { id: 'okonkwo', name: 'Wendell Okonkwo', chamber: 'House', party: 'D', state: 'MD', district: 4, since: 2017, until: null,
      committees: ['Oversight and Accountability', 'Financial Services'], w: 1.1 },
    { id: 'marlowe', name: 'Gretchen Marlowe', chamber: 'Senate', party: 'R', state: 'KS', since: 2015, until: null,
      committees: ['Finance', 'Agriculture, Nutrition, and Forestry'], w: 1.8 },
    { id: 'fairbairn', name: 'Silas Fairbairn', chamber: 'Senate', party: 'I', state: 'VT', since: 2021, until: null,
      committees: ['Health, Education, Labor, and Pensions'], w: 0.6 },
    { id: 'haddadin', name: 'Noor Haddadin', chamber: 'House', party: 'D', state: 'MI', district: 12, since: 2023, until: null,
      committees: ['Education and the Workforce'], w: 0.8 },
    { id: 'crane', name: 'Beckett Crane', chamber: 'House', party: 'R', state: 'FL', district: 19, since: 2021, until: null,
      committees: ['Energy and Commerce', 'Select Committee on China'], w: 2.0 },
    { id: 'teague', name: 'Rosalind Teague', chamber: 'Senate', party: 'D', state: 'CO', since: 2017, until: null,
      committees: ['Intelligence', 'Judiciary'], w: 1.0 },
    { id: 'ashgrove', name: 'Calvin Ashgrove', chamber: 'House', party: 'R', state: 'NC', district: 5, since: 2011, until: 2025,
      committees: ['Financial Services'], w: 0.7 },
  ];

  const STOCKS = [
    ['NVDA', 'NVIDIA Corp', 6], ['MSFT', 'Microsoft Corp', 5], ['AAPL', 'Apple Inc', 4], ['AMZN', 'Amazon.com Inc', 3.5],
    ['GOOGL', 'Alphabet Inc Class A', 3], ['META', 'Meta Platforms Inc', 2.5], ['AVGO', 'Broadcom Inc', 2.5], ['TSLA', 'Tesla Inc', 2],
    ['JPM', 'JPMorgan Chase & Co', 2], ['LMT', 'Lockheed Martin Corp', 2.2], ['RTX', 'RTX Corp', 1.8], ['UNH', 'UnitedHealth Group Inc', 1.5],
    ['XOM', 'Exxon Mobil Corp', 1.5], ['PLTR', 'Palantir Technologies Inc', 2.4], ['COST', 'Costco Wholesale Corp', 1], ['NFLX', 'Netflix Inc', 1],
    ['AMD', 'Advanced Micro Devices Inc', 1.8], ['V', 'Visa Inc Class A', 1], ['DIS', 'Walt Disney Co', 0.8], ['BA', 'Boeing Co', 1],
    ['GD', 'General Dynamics Corp', 1.2], ['CRWD', 'CrowdStrike Holdings Inc', 1.2], ['PFE', 'Pfizer Inc', 0.8], ['LLY', 'Eli Lilly and Co', 1.4],
    ['ORCL', 'Oracle Corp', 1.2], ['CVX', 'Chevron Corp', 0.8], ['KO', 'Coca-Cola Co', 0.6], ['MU', 'Micron Technology Inc', 1],
  ].map(([t, c, w]) => [{ ticker: t, company: c }, w]);
  const FUNDS = [['VOO', 'Vanguard S&P 500 ETF'], ['QQQ', 'Invesco QQQ Trust'], ['SCHD', 'Schwab US Dividend Equity ETF'], ['VTI', 'Vanguard Total Stock Market ETF']];
  const BONDS = ['US Treasury Bill, 4.08%, due 03/2027', 'US Treasury Note, 3.88%, due 08/2029', 'Ohio Water Dev. Auth. Muni, 4.0%, due 2034'];
  const CRYPTO = [['BTC', 'Bitcoin'], ['ETH', 'Ethereum']];

  const AMOUNTS = [
    [1001, 15000], [15001, 50000], [50001, 100000], [100001, 250000], [250001, 500000],
    [500001, 1000000], [1000001, 5000000], [5000001, 25000000], [25000001, 50000000],
  ];

  const memberWeights = MEMBERS.map((m) => [m, m.w]);
  const trades = [];
  let seq = 0;

  function makeTrade(member, disclosed, lag) {
    const asset = weighted([['Stock', 78], ['Option', 8], ['Fund', 7], ['Bond', 4], ['Crypto', 3]]);
    let ticker = null, company, detail = null;
    if (asset === 'Stock' || asset === 'Option') {
      const s = weighted(STOCKS); ticker = s.ticker; company = s.company;
      if (asset === 'Option') {
        const kind = R() < 0.7 ? 'call' : 'put';
        detail = `${kind}, $${Math.round((50 + R() * 400) / 5) * 5} strike, exp ${pick(['01/2027', '06/2027', '01/2028'])}`;
      }
    } else if (asset === 'Fund') { const f = pick(FUNDS); ticker = f[0]; company = f[1]; }
    else if (asset === 'Bond') { company = pick(BONDS); }
    else { const c = pick(CRYPTO); ticker = c[0]; company = c[1]; }

    const traded = weekday(new Date(disclosed - lag * DAY));
    const realLag = Math.round((disclosed - traded) / DAY);
    const type = asset === 'Bond' ? (R() < 0.8 ? 'Buy' : 'Sell') : (R() < 0.56 ? 'Buy' : 'Sell');
    const amt = AMOUNTS[weighted([[0, 52], [1, 22], [2, 10], [3, 7], [4, 4], [5, 2.5], [6, 1.6], [7, 0.6], [8, 0.3]])];
    const owner = weighted([['Self', 45], ['Spouse', 30], ['Joint', 18], ['Child', 7]]);

    // PREVIEW ONLY: made-up "vs S&P 500" result for stock buys since Nov 2024 (shows the design; not in v1).
    let vsSp = null;
    if (type === 'Buy' && asset === 'Stock' && traded >= Date.UTC(2024, 10, 30) && traded <= Date.UTC(2026, 4, 30)) {
      vsSp = Math.round((0.8 + normal() * 9) * 10) / 10;
    }
    seq += 1;
    return {
      id: 'S' + String(20260000 + seq),
      member: member.id, asset, ticker, company, detail, type, owner,
      amountLo: amt[0], amountHi: amt[1],
      traded: iso(traded), disclosed: iso(disclosed), days: realLag, vsSp,
    };
  }

  // Recent feed: ~75 days of disclosures, grouped into filings (a filing has 1–6 trades).
  for (let f = 0; f < 70; f++) {
    const member = weighted(memberWeights);
    if (member.until) continue;
    const disclosed = weekday(new Date(TODAY - (1 + Math.floor(R() * 74)) * DAY));
    const n = weighted([[1, 40], [2, 25], [3, 15], [4, 10], [6, 6], [9, 4]]);
    const baseLag = R() < 0.84 ? 4 + Math.floor(R() * 40) : 46 + Math.floor(R() * 110);
    for (let i = 0; i < n; i++) trades.push(makeTrade(member, disclosed, baseLag + Math.floor(R() * 6)));
  }

  // Longer history for the featured member (2020 → now), so the member page is full.
  for (let f = 0; f < 46; f++) {
    const member = MEMBERS[0];
    const disclosed = weekday(new Date(Date.UTC(2020, 1, 1) + R() * (TODAY - Date.UTC(2020, 1, 1) - 80 * DAY)));
    const n = weighted([[1, 45], [2, 30], [3, 15], [5, 10]]);
    const baseLag = R() < 0.8 ? 5 + Math.floor(R() * 38) : 46 + Math.floor(R() * 90);
    for (let i = 0; i < n; i++) trades.push(makeTrade(member, disclosed, baseLag + Math.floor(R() * 4)));
  }

  // Extra 2025 activity for the featured member (fills the 2-year timeline).
  for (let f = 0; f < 16; f++) {
    const disclosed = weekday(new Date(Date.UTC(2025, 0, 10) + R() * (Date.UTC(2025, 11, 20) - Date.UTC(2025, 0, 10))));
    const n = weighted([[1, 50], [2, 30], [3, 20]]);
    const baseLag = R() < 0.85 ? 6 + Math.floor(R() * 36) : 46 + Math.floor(R() * 40);
    for (let i = 0; i < n; i++) trades.push(makeTrade(MEMBERS[0], disclosed, baseLag + Math.floor(R() * 4)));
  }

  // A few trades for the former member, from their last years in office.
  for (let f = 0; f < 8; f++) {
    const disclosed = weekday(new Date(Date.UTC(2022, 0, 1) + R() * (Date.UTC(2024, 11, 20) - Date.UTC(2022, 0, 1))));
    trades.push(makeTrade(MEMBERS[13], disclosed, 8 + Math.floor(R() * 60)));
  }

  trades.sort((a, b) => (a.disclosed < b.disclosed ? 1 : a.disclosed > b.disclosed ? -1 : a.id < b.id ? 1 : -1));

  window.SAMPLE = { today: iso(TODAY), members: MEMBERS, trades };
})();
