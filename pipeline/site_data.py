"""Turn parsed trades into the static JSON files the website reads (docs/data/).

Files:
  meta.json            when updated, counts, coverage notes
  members.json         every member with at least one trade (name, party, seat, years, committees)
  recent.json          trades disclosed in the last 365 days (feed + leaderboards)
  m/{bioguide}.json    every trade by one member
  t/{TICKER}.json      every trade in one stock
  tickers.json         ticker -> company, trade count, whether a usable logo exists
"""
import json
import re
import shutil
import time
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests

SRC = Path("data_cache/house")
CHAMBERS = [("House", Path("data_cache/house")), ("Senate", Path("data_cache/senate"))]
OUT = Path("docs/data")
KEEP = ["id", "member", "asset", "ticker", "company", "type", "owner", "amountLo", "amountHi", "traded", "disclosed", "days", "url", "chamber", "detail", "dateIssue", "partial", "amended", "filings", "outsideTerm", "correction", "addedInAmendment", "origDate", "firstUrl", "notified"]


SUFFIX = re.compile(r"(\s*[-,]?\s*(Class [A-C]\s*)?(Common Stock|Common Shares|Ordinary Shares|Common units?.*|American Depositary Shares.*|American Depository Shares.*|ADR|ADS|Sponsored ADR.*|New Common Stock|Common Sto?c?k?)\s*)+$", re.I)


def clean_name(n):
    n = SUFFIX.sub("", n or "").strip(" -,")
    n = re.sub(r"\bPartners IP\b", "Partners LP", n)          # old filings render "L" as "I"
    n = re.sub(r"\bInc\.? Com$", "Inc.", n)
    return n


def slim(t):
    r = {k: t.get(k) for k in KEEP}
    r["company"] = clean_name(r.get("company"))
    if len(r.get("filings") or []) < 2:
        r.pop("filings", None)
    if not r.get("partial"):
        r.pop("partial", None)
    if not r.get("amended"):
        r.pop("amended", None)
    if t.get("asset") == "Option" and t.get("description"):
        r["detail"] = t["description"][:80]
    return {k: v for k, v in r.items() if v is not None}


def logo_ok(ticker, cache):
    """logoapi.sh: False when only a wide wordmark exists (unreadable at icon size) or nothing at all."""
    if ticker in cache:
        return cache[ticker]
    try:
        r = requests.get(f"https://logoapi.sh/ticker/{ticker}.svg?shape=square", timeout=20)
        kind = r.headers.get("X-Logo-Kind", "")
        cache[ticker] = r.status_code == 200 and kind != "wordmark"
    except requests.RequestException:
        return True  # unknown: let the browser try, it falls back to initials
    time.sleep(0.05)
    return cache[ticker]


def main(check_logos=True):
    trades, members, paper_all, counts, chambers = [], {}, [], {}, []
    for ch, src in CHAMBERS:
        if not (src / "trades.json").exists():
            continue
        chambers.append(ch)
        trades += [t for t in json.loads((src / "trades.json").read_text()) if t.get("traded") and t.get("disclosed")]
        members.update(json.loads((src / "members.json").read_text()))
        paper_all += [dict(p, chamber=ch) for p in json.loads((src / "paper.json").read_text())]
        counts[ch] = json.loads((src / "report.json").read_text())["counts"]
    from pipeline.members import Directory
    d = Directory()
    for bio, m in members.items():   # refresh display names without re-reading every filing
        if bio in d.by_id:
            m["name"] = d.short_name(bio)
            m.update({k: v for k, v in d.record(bio).items() if k in ("appointed", "termEnd", "nickname", "first", "officialName")})
    # Trades dated outside the member's time in that chamber (e.g. just before taking office): the 45-day
    # rule may not apply, so don't count days for them.
    for t in trades:
        p = d.by_id.get(t["member"])
        typ = "rep" if t.get("chamber", "House") == "House" else "sen"
        if p and t.get("traded") and not any(x["type"] == typ and x["start"] <= t["traded"] <= x["end"] for x in p["terms"]):
            t["outsideTerm"] = True
            t["days"] = None
    today = date.today()
    trades.sort(key=lambda t: (t["disclosed"], t["id"]), reverse=True)
    if OUT.exists():
        shutil.rmtree(OUT)
    (OUT / "m").mkdir(parents=True); (OUT / "t").mkdir(parents=True)

    by_m, by_t = defaultdict(list), defaultdict(list)
    for t in trades:
        s = slim(t)
        by_m[t["member"]].append(s)
        if t.get("ticker"):
            by_t[t["ticker"]].append(s)
    for m, ts in by_m.items():
        (OUT / "m" / f"{m}.json").write_text(json.dumps(ts, separators=(",", ":")))
    for tk, ts in by_t.items():
        safe = tk.replace("/", "_")
        (OUT / "t" / f"{safe}.json").write_text(json.dumps(ts, separators=(",", ":")))
    paper = paper_all
    paper_by_m = defaultdict(list)
    for p in sorted(paper, key=lambda p: p["filed"], reverse=True):
        rec = {"kind": "paper", "member": p["member"], "disclosed": p["filed"], "url": p["url"], "id": "P" + p["docId"], "chamber": p.get("chamber", "House")}
        paper_by_m[p["member"]].append(rec)
    for m, ps in paper_by_m.items():
        (OUT / "m" / f"{m}.json").write_text(json.dumps(by_m.get(m, []) + ps, separators=(",", ":")))
    cutoff = (today - timedelta(days=365)).isoformat()
    recent = [slim(t) for t in trades if t["disclosed"] >= cutoff] + [p for ps in paper_by_m.values() for p in ps if p["disclosed"] >= cutoff]
    recent.sort(key=lambda t: (t["disclosed"], t["id"]), reverse=True)
    (OUT / "recent.json").write_text(json.dumps(recent, separators=(",", ":")))

    names = defaultdict(Counter)
    for t in trades:
        if t.get("ticker"):
            names[t["ticker"]][clean_name(t["company"])] += 1
    cache_p = Path("data_cache/logos.json")
    cache = json.loads(cache_p.read_text()) if cache_p.exists() else {}
    tickers = {}
    for tk, c in names.items():
        stocky = any(x.get("asset") == "Stock" for x in by_t[tk])
        tickers[tk] = {"company": c.most_common(1)[0][0], "n": sum(c.values()),
                       "logo": logo_ok(tk, cache) if (check_logos and stocky) else stocky}
    cache_p.write_text(json.dumps(cache))
    (OUT / "tickers.json").write_text(json.dumps(tickers, separators=(",", ":")))

    mem = {}
    for bio, m in members.items():
        ts = by_m.get(bio, [])
        fil = {t["url"] for t in ts} | {p["url"] for p in paper_by_m.get(bio, [])}
        mem[bio] = {**{k: m.get(k) for k in ("name", "chamber", "party", "state", "district", "since", "until", "committees", "appointed", "termEnd", "nickname", "first", "officialName")},
                    "id": bio, "n": len(ts), "filings": len(fil), "paper": len(paper_by_m.get(bio, [])),
                    "last": max([t["disclosed"] for t in ts] + [p["disclosed"] for p in paper_by_m.get(bio, [])] or [None])}
    (OUT / "members.json").write_text(json.dumps(mem, separators=(",", ":")))
    meta = {"updated": datetime.now(timezone.utc).isoformat(timespec="minutes"), "today": today.isoformat(),
            "chambers": chambers, "from": "2020-01-01", "trades": len(trades), "members": len(mem),
            "paperFilings": sum(c.get("filings_paper", 0) for c in counts.values()), "counts": counts}
    (OUT / "meta.json").write_text(json.dumps(meta))
    print(json.dumps(meta), "| recent:", len(recent), "| tickers:", len(tickers))


if __name__ == "__main__":
    main()
