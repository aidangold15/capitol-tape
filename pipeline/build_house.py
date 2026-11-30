"""Parse every downloaded House PTR (2020 on), match members, and write data_cache/house/trades.json
plus a coverage report. Nothing here is published until the spot-check passes."""
import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

from pipeline import house
from pipeline.members import Directory

OUT = Path("data_cache/house")
PARSER_VERSION = 4  # bump when pipeline/house.py parsing changes, so cached results are redone


def main(first=2020):
    d = Directory()
    trades, paper, report = [], [], Counter()
    unmatched, unreadable = Counter(), []
    for y in range(first, date.today().year + 1):
        for f in house.index(y):
            bio, how = d.match_house(f["Last"], f["First"], f["StateDst"], f["FilingDate"])
            report["filings"] += 1
            if not bio:
                unmatched[f"{f['First']} {f['Last']} ({f['StateDst']})"] += 1
                report["filings_not_a_member"] += 1
                continue
            if f["paper"]:
                paper.append({"member": bio, "filed": f["FilingDate"], "url": f["url"], "docId": f["DocID"]})
                report["filings_paper"] += 1
                continue
            p = house.pdf_path(f)
            if p is None:
                report["filings_pdf_missing"] += 1
                continue
            cached = OUT / "parsed" / f"{f['DocID']}.json"
            try:
                if cached.exists() and cached.stat().st_mtime >= p.stat().st_mtime and json.loads(cached.read_text()).get("v") == PARSER_VERSION:
                    info, txs = json.loads(cached.read_text())["data"]
                else:
                    info, txs = house.parse_pdf(p)
                    cached.parent.mkdir(parents=True, exist_ok=True)
                    cached.write_text(json.dumps({"v": PARSER_VERSION, "data": [info, txs]}))
            except Exception as e:  # noqa: BLE001
                unreadable.append((f["DocID"], str(e)[:80])); report["filings_unreadable"] += 1
                continue
            if not txs:
                unreadable.append((f["DocID"], "no transactions found")); report["filings_no_transactions"] += 1
                continue
            report["filings_parsed"] += 1
            for i, t in enumerate(txs):
                t.update({"id": f"H{f['DocID']}-{i}", "member": bio, "docId": f["DocID"], "year": f["Year"],
                          "disclosed": f["FilingDate"], "url": f["url"], "chamber": "House"})
                if t["traded"]:
                    t["days"] = (date.fromisoformat(f["FilingDate"]) - date.fromisoformat(t["traded"])).days
                    if t["days"] < 0 or t["days"] > 3650:
                        t["dateIssue"] = True   # trade date after the report, or 10+ years before: a typo in the filing
                        t["days"] = None
                trades.append(t)
    kept = reconcile(trades, report)
    fix_names(kept)
    report["transactions"] = len(kept)
    for t in kept:
        if t["asset"] == "Stock" and not t["ticker"]: report["stock_without_ticker"] += 1
        if not t["traded"]: report["no_trade_date"] += 1
        if t["amountLo"] is None: report["no_amount"] += 1
        if t["type"] not in ("Buy", "Sell", "Exchange"): report["odd_type"] += 1
        if t.get("dateIssue"): report["trade_date_unclear"] += 1
        report[f"asset_{t['asset']}"] += 1
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "trades.json").write_text(json.dumps(kept))
    (OUT / "paper.json").write_text(json.dumps(paper))
    members = sorted({t["member"] for t in kept} | {p["member"] for p in paper})
    (OUT / "members.json").write_text(json.dumps({m: d.record(m) for m in members}))
    rep = {"counts": dict(report), "not_members": dict(unmatched), "unreadable": unreadable[:50]}
    (OUT / "report.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep["counts"], indent=1))
    print("not matched to a member:", sum(unmatched.values()), list(unmatched)[:10])
    print("unreadable:", len(unreadable), unreadable[:10])


def reconcile(trades, report):
    """Handle amendments and repeat reports so each trade is shown once.

    - Same trade (member, asset, date, type, amount, owner) in a LATER filing: keep the first report,
      mark it amended if the later one is an amendment, and remember every filing it appears in.
    - Amendment that changes a trade's amount or owner (same member, asset, date, type): the corrected
      version replaces the original; both filings are linked.
    - "Deleted" in an amendment: the member withdrew the trade; drop it and the original.
    - Repeats inside ONE filing are real separate trades (checked against the PDFs) and are kept.
    """
    # The account ("Subholding Of") and details are part of a trade's identity: the same purchase on the same
    # day in an individual account and an IRA are two real trades (checked against the PDFs).
    full = lambda t: (t["member"], t["ticker"] or t["company"], t["traded"], t["type"], t["amountLo"], t["owner"],
                      (t.get("account") or "").lower(), (t.get("description") or "")[:120].lower())
    loose = lambda t: (t["member"], t["ticker"] or t["company"], t["traded"], t["type"])
    out, by_full, by_loose = [], {}, {}
    for t in sorted(trades, key=lambda t: (t["disclosed"], t["id"])):
        st = (t.get("status") or "").lower()
        t["filings"] = [t["url"]]
        if st.startswith("deleted"):
            for k in (full(t),):
                for old in by_full.pop(k, []):
                    old["_drop"] = True
                    report["deleted_by_amendment"] += 1
            report["deleted_rows_in_amendments"] += 1
            continue
        prev = [o for o in by_full.get(full(t), []) if o["docId"] != t["docId"] and not o.get("_drop")]
        if prev:
            o = prev[0]
            if t["url"] not in o["filings"]:
                o["filings"].append(t["url"])
            if st.startswith("amend"):
                o["amended"] = True
                report["amended_same_as_original"] += 1
            else:
                o["refiled"] = True
                report["reported_again_in_later_filing"] += 1
            continue
        if st.startswith("amend"):
            olds = [o for o in by_loose.get(loose(t), []) if o["docId"] != t["docId"] and not o.get("_drop")]
            if olds:
                o = olds[0]
                o["_drop"] = True
                t["filings"] = o["filings"] + [t["url"]]
                t["disclosed"], t["days"], t["firstUrl"] = o["disclosed"], o.get("days"), o["url"]
                report["amended_with_corrections"] += 1
            else:
                report["amended_new_trades"] += 1
            t["amended"] = True
        out.append(t)
        by_full.setdefault(full(t), []).append(t)
        by_loose.setdefault(loose(t), []).append(t)
    kept = [t for t in out if not t.get("_drop")]
    same_filing = Counter(full(t) + (t["docId"],) for t in kept)
    report["repeat_rows_within_one_filing_kept"] = sum(v - 1 for v in same_filing.values() if v > 1)
    return kept


WEIRD = re.compile(r"(^[a-z])|([a-z][A-Z])|(\b[A-Z][a-z]*[A-Z][a-z])")


def fix_names(trades):
    """Older filings garble capital letters ("NVIdIa Corporation"). Use the cleanest name seen for the same ticker."""
    names = defaultdict(Counter)
    for t in trades:
        if t["ticker"]:
            names[t["ticker"]][t["company"]] += 1
    best = {}
    for tk, c in names.items():
        clean = [(n, k) for n, k in c.items() if not WEIRD.search(n)]
        best[tk] = max(clean or c.items(), key=lambda x: x[1])[0]
    for t in trades:
        if t["ticker"] and t["ticker"] in best:
            t["company"] = best[t["ticker"]]
        elif WEIRD.search(t["company"] or ""):
            t["company"] = " ".join(w[:1].upper() + w[1:] if w.islower() else w for w in t["company"].split())


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 2020)
