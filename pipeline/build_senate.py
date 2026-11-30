"""Read every downloaded Senate PTR, match senators, reconcile amendments; write data_cache/senate/*.json.
Same rules and output shape as build_house.py. Nothing is published until Aidan approves."""
import json
from collections import Counter
from datetime import date
from pathlib import Path

from pipeline import senate
from pipeline.build_house import reconcile, fix_names
from pipeline.members import Directory

OUT = Path("data_cache/senate")


def main():
    d = Directory()
    fs = json.loads((OUT / "filings.json").read_text())
    trades, paper, report, unmatched, unreadable = [], [], Counter(), Counter(), []
    for f in fs:
        report["filings"] += 1
        bio, how = d.match_senate(f["last"], f["first"], f["office"], f["filed"])
        if not bio:
            unmatched[f"{f['first']} {f['last']} / {f['office']}"] += 1
            report["filings_not_a_senator"] += 1
            continue
        if f["paper"]:
            paper.append({"member": bio, "filed": f["filed"], "url": f["url"], "docId": f["uuid"][:8]})
            report["filings_paper"] += 1
            continue
        p = OUT / "html" / f"{f['uuid']}.html"
        if not p.exists():
            report["filings_page_missing"] += 1
            continue
        rows = senate.parse(p.read_text())
        if not rows:
            unreadable.append(f["uuid"]); report["filings_no_transactions"] += 1
            continue
        report["filings_parsed"] += 1
        for r in rows:
            r.update({"id": f"S{f['uuid'][:8]}-{r['row']}", "member": bio, "docId": f["uuid"], "year": int(f["filed"][:4]),
                      "disclosed": f["filed"], "url": f["url"], "chamber": "Senate", "status": "Amended" if f["amended"] else "New"})
            if r["traded"]:
                r["days"] = (date.fromisoformat(f["filed"]) - date.fromisoformat(r["traded"])).days
                if r["days"] < 0 or r["days"] > 3650:
                    r["dateIssue"] = True; r["days"] = None
            trades.append(r)
    # Each Senate amendment names its original ("... for 10/21/2019 (Amendment 1)"). Link them, and read
    # originals filed before 2020 (outside our window) so amendment rows can be matched to them.
    import re as _re
    allf = fs + (json.loads((OUT / "reference_originals.json").read_text()) if (OUT / "reference_originals.json").exists() else [])
    link = {}
    for a in fs:
        if a["amended"]:
            base = _re.sub(r"\s*\(Amendment.*$", "", a["title"])
            link[a["url"]] = [(o["url"], o["filed"]) for o in allf if o["last"] == a["last"] and o["first"] == a["first"] and not o["amended"] and o["title"] == base]
    refs = {}
    for o in allf:
        if o["filed"] >= "2020-01-01" or o["paper"]:
            continue
        bio, _ = d.match_senate(o["last"], o["first"], o["office"], o["filed"])
        p = OUT / "html" / f"{o['uuid']}.html"
        if bio and p.exists():
            for r in senate.parse(p.read_text()) or []:
                r.update({"member": bio, "url": o["url"], "disclosed": o["filed"], "docId": o["uuid"], "status": "New"})
                refs.setdefault(bio, []).append(r)
    kept = reconcile(trades, report, link=link, refs=refs)
    fix_names(kept)
    report["transactions"] = len(kept)
    for t in kept:
        report[f"asset_{t['asset']}"] += 1
        if t["asset"] == "Stock" and not t["ticker"]: report["stock_without_ticker"] += 1
        if t["amountLo"] is None: report["no_amount"] += 1
        if not t["traded"]: report["no_trade_date"] += 1
        if t.get("dateIssue"): report["trade_date_unclear"] += 1
        if t["type"] not in ("Buy", "Sell", "Exchange"): report["odd_type"] += 1
    (OUT / "trades.json").write_text(json.dumps(kept))
    (OUT / "paper.json").write_text(json.dumps(paper))
    members = sorted({t["member"] for t in kept} | {p["member"] for p in paper})
    (OUT / "members.json").write_text(json.dumps({m: d.record(m) for m in members}))
    rep = {"counts": dict(report), "not_senators": dict(unmatched), "unreadable": unreadable}
    (OUT / "report.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep["counts"], indent=1)); print("not matched:", dict(unmatched)); print("unreadable:", unreadable[:10])


if __name__ == "__main__":
    main()
