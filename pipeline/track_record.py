"""Track record: how members' stock trades did afterwards, compared with the S&P 500.

SWITCHED OFF on the live site until we have a price source whose terms allow publishing derived
returns. Until then it runs on SyntheticPrices (made-up prices) so the feature can be built and tested;
everything it writes is marked "synthetic" and the site shows a preview banner.

Rules (agreed with Aidan):
- Every trade counts equally (amounts are only ranges, so no dollar weighting).
- Only stocks with a ticker and price data. Options, bonds, funds, exchanges and no-ticker assets are
  excluded and counted.
- Buys "beat" the S&P 500 if the stock's return over the period beats the index's.
  Sells count as "well timed" if the stock then did worse than the index.
- Two versions: measured from the trade date, and from the report date (when the public could have copied it).
- Only derived percentages are published, never prices.
"""
import hashlib
import json
from datetime import date, timedelta
from pathlib import Path

import numpy as np

OUT = Path("docs/data/tr")
PERIODS = {"1m": 30, "3m": 91, "6m": 182, "12m": 365}   # calendar days after the start date
INDEX = "^SPX"


class SyntheticPrices:
    """Made-up daily closes (a random walk per ticker, partly following a made-up index).
    Deterministic, so the preview looks the same on every run. NOT REAL DATA."""
    synthetic = True
    name = "made-up prices (preview only)"

    def __init__(self, start=date(2018, 1, 1), end=None):
        end = end or date.today()
        days = [start + timedelta(d) for d in range((end - start).days + 1)]
        self.days = [d for d in days if d.weekday() < 5]
        self.index_of = {d: i for i, d in enumerate(self.days)}
        rng = np.random.default_rng(1)
        self.mkt = rng.normal(0.08 / 252, 0.17 / np.sqrt(252), len(self.days))
        self.cache = {}

    def _path(self, sym):
        if sym not in self.cache:
            if sym == INDEX:
                lr = self.mkt
            else:
                seed = int(hashlib.sha1(sym.encode()).hexdigest()[:8], 16)
                r = np.random.default_rng(seed)
                beta, alpha, vol = r.uniform(0.6, 1.5), r.normal(0.0, 0.06) / 252, r.uniform(0.15, 0.45) / np.sqrt(252)
                lr = alpha + beta * self.mkt + r.normal(0, vol, len(self.days))
            self.cache[sym] = 100 * np.exp(np.cumsum(lr))
        return self.cache[sym]

    def has(self, sym):
        return True

    def close(self, sym, d):
        """Close on the first trading day on or after d (None if after the last day)."""
        while d not in self.index_of:
            d += timedelta(1)
            if d > self.days[-1]:
                return None
        return float(self._path(sym)[self.index_of[d]])


def measure(t, prices, today, start):
    """Returns for one trade from `start`: {period: [stock %, index %]} plus 'now'."""
    p0, i0 = prices.close(t["ticker"], start), prices.close(INDEX, start)
    if not p0 or not i0:
        return None
    out = {}
    for k, days in list(PERIODS.items()) + [("now", None)]:
        end = today if days is None else start + timedelta(days)
        if end > today:
            continue
        p1, i1 = prices.close(t["ticker"], end), prices.close(INDEX, end)
        if p1 and i1:
            out[k] = [round((p1 / p0 - 1) * 100, 2), round((i1 / i0 - 1) * 100, 2)]
    return out


def run(trades, members, prices, today=None):
    today = today or date.today()
    OUT.mkdir(parents=True, exist_ok=True)
    by_m, excluded = {}, {}
    for t in trades:
        if t.get("kind") == "paper":
            continue
        ex = excluded.setdefault(t["member"], {"option": 0, "bond": 0, "fund or other": 0, "no ticker": 0, "exchange": 0, "no price data": 0})
        if t["type"] not in ("Buy", "Sell"):
            ex["exchange"] += 1; continue
        if t["asset"] == "Option":
            ex["option"] += 1; continue
        if t["asset"] == "Bond":
            ex["bond"] += 1; continue
        if t["asset"] != "Stock":
            ex["fund or other"] += 1; continue
        if not t.get("ticker"):
            ex["no ticker"] += 1; continue
        if not prices.has(t["ticker"]) or not t.get("traded"):
            ex["no price data"] += 1; continue
        rec = {"id": t["id"], "type": t["type"], "owner": t["owner"]}
        for basis, start in (("trade", t["traded"]), ("report", t["disclosed"])):
            m = measure(t, prices, today, date.fromisoformat(start))
            if m is None:
                break
            rec[basis] = m
        else:
            by_m.setdefault(t["member"], []).append(rec)
            continue
        ex["no price data"] += 1
    leaders = []
    for bio in members:
        recs = by_m.get(bio, [])
        summary = summarize(recs)
        doc = {"synthetic": prices.synthetic, "asOf": today.isoformat(), "excluded": excluded.get(bio, {}),
               "summary": summary, "trades": {r["id"]: {b: r[b] for b in ("trade", "report")} for r in recs}}
        (OUT / f"{bio}.json").write_text(json.dumps(doc, separators=(",", ":")))
        s6 = summary["trade"]["6m"]["buys"]
        if s6["n"] >= 20:
            leaders.append({"member": bio, "n": s6["n"], "rate": s6["rate"], "avg": s6["avg"],
                            "report": summary["report"]["6m"]["buys"]})
    leaders.sort(key=lambda x: (-x["rate"], -x["avg"]))
    (OUT / "leaders.json").write_text(json.dumps({"synthetic": prices.synthetic, "asOf": today.isoformat(), "minBuys": 20,
                                                  "period": "6m", "members": leaders}, separators=(",", ":")))
    return {"members": len(by_m), "leaders": len(leaders), "trades": sum(len(v) for v in by_m.values())}


def summarize(recs):
    out = {}
    for basis in ("trade", "report"):
        out[basis] = {}
        for k in PERIODS:
            row = {}
            for side, good in (("buys", lambda v: v > 0), ("sells", lambda v: v < 0)):
                want = "Buy" if side == "buys" else "Sell"
                vs = [r[basis][k][0] - r[basis][k][1] for r in recs if basis in r and k in r[basis] and r["type"] == want]
                n = len(vs)
                hits = sum(1 for v in vs if good(v))
                row[side] = {"n": n, "good": hits, "rate": round(100 * hits / n, 1) if n else None,
                             "avg": round(sum(vs) / n, 2) if n else None}
            out[basis][k] = row
    return out


def main():
    trades = []
    for f in Path("docs/data/m").glob("*.json"):
        trades += json.loads(f.read_text())
    members = json.loads(Path("docs/data/members.json").read_text())
    print(run(trades, members, SyntheticPrices()))
    meta_p = Path("docs/data/meta.json")
    meta = json.loads(meta_p.read_text())
    meta["trackRecord"] = {"synthetic": True, "source": SyntheticPrices.name, "asOf": date.today().isoformat()}
    meta_p.write_text(json.dumps(meta))


if __name__ == "__main__":
    main()
