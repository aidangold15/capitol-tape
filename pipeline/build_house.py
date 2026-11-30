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


def _gap(a, b):
    return abs((date.fromisoformat(b) - date.fromisoformat(a)).days)


def _word(c):
    w = re.sub(r"[^a-z0-9 ]", " ", (c or "").lower()).split()
    return w[0] if w and len(w[0]) > 3 else None


def _loose(t, c, rule):
    """Is original row c the same trade as amendment row t, worded differently? Returns the reason or None.
    Checked by hand on 20 cases (Nov 30): amendments fix tickers (foreign listing or share class), dates
    (a few days, or the year), buy/sell, or full/partial sale."""
    if not t.get("traded") or not c.get("traded"):
        return None
    same_asset = bool(t.get("ticker") and t.get("ticker") == c.get("ticker")) or bool(_word(t.get("company")) and _word(t.get("company")) == _word(c.get("company")))
    if rule == 4 and same_asset and t["traded"] == c["traded"] and t["type"] == c["type"] and t.get("amountLo") == c.get("amountLo"):
        return "owner corrected (self, spouse, joint or child)"
    if c.get("owner") != t.get("owner"):
        return None
    if rule == 1 and same_asset and t["traded"] == c["traded"]:
        return "same asset and date; buy/sell, sale size or amount corrected"
    if rule == 2 and same_asset and t["type"] == c["type"]:
        if _gap(t["traded"], c["traded"]) <= 3:
            return "trade date corrected by up to 3 days"
        if t["traded"][5:] == c["traded"][5:] and abs(int(t["traded"][:4]) - int(c["traded"][:4])) == 1:
            return "year of the trade date corrected"
    if rule == 3 and c.get("row") is not None and c.get("row") == t.get("row") and t["traded"] == c["traded"] and t["type"] == c["type"]:
        return "ticker or asset name corrected (same row of the original)"
    return None


def reconcile(trades, report, link=None, refs=None):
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
    out, by_full, by_loose, by_member = [], {}, {}, {}
    ordered = sorted(trades, key=lambda t: (t["disclosed"], t["docId"], t["id"]))
    # Within each filing, handle rows that exactly repeat an earlier report first, so looser matching
    # (corrections) can't grab an original row that the amendment also repeats unchanged.
    def exact_first(rows):
        groups, cur = [], []
        for t in rows:
            if cur and (cur[-1]["disclosed"], cur[-1]["docId"]) != (t["disclosed"], t["docId"]):
                groups.append(cur); cur = []
            cur.append(t)
        if cur: groups.append(cur)
        for g in groups:
            yield from sorted(g, key=lambda t: 0 if any(o["docId"] != t["docId"] and not o.get("_drop") for o in by_full.get(full(t), [])) else 1)
    for t in exact_first(ordered):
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
            o["_matched"] = True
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
            t["amended"] = True
            # Candidates: the original report(s) this amendment corrects. Senate amendments name their original
            # (link); House ones don't, so use the member's earlier filings from the past 3 years (some amendments come over a year later).
            if link is not None:
                urls = {u for u, _ in link.get(t["url"], [])}
                pool = [o for o in by_member.get(t["member"], []) if o["url"] in urls] + [r for r in (refs or {}).get(t["member"], []) if r["url"] in urls]
            else:
                pool = [o for o in by_member.get(t["member"], []) if o["disclosed"] < t["disclosed"] and _gap(o["disclosed"], t["disclosed"]) <= 1100]
            pool = [o for o in pool if not o.get("_drop") and not o.get("_matched") and o["docId"] != t["docId"]]
            hit = None
            for rule in (1, 2, 3, 4):
                for o in pool:
                    why = _loose(t, o, rule)
                    if why:
                        hit = (o, why)
                        break
                if hit:
                    break
            if hit:
                o, why = hit
                o["_matched"] = True
                if o in out:
                    o["_drop"] = True
                t["filings"] = o.get("filings", [o["url"]]) + [t["url"]]
                t["disclosed"], t["firstUrl"], t["correction"] = o["disclosed"], o["url"], why
                t["days"] = _gap(t["traded"], o["disclosed"]) if t.get("traded") else None
                report[f"amendment matched to original: {why}"] += 1
            else:
                # Genuinely new in the amendment (as far as we can tell). Be lenient: count days from the
                # original report's date when we know it, and tag it.
                t["addedInAmendment"] = True
                orig = None
                if link is not None and link.get(t["url"]):
                    orig = min(d for _, d in link[t["url"]])
                elif t.get("traded"):
                    earlier = [o["disclosed"] for o in by_member.get(t["member"], []) if t["traded"] <= o["disclosed"] < t["disclosed"]
                               and not (o.get("status") or "").lower().startswith("amend")]
                    orig = min(earlier) if earlier else None
                if orig and t.get("traded") and orig >= t["traded"]:
                    t["origDate"] = orig
                    t["days"] = _gap(t["traded"], orig)
                report["added in an amendment (no match in original)"] += 1
                if (t.get("days") or 0) > 45:
                    report["added in an amendment: 45+ days counting from original report"] += 1
        out.append(t)
        by_full.setdefault(full(t), []).append(t)
        by_loose.setdefault(loose(t), []).append(t)
        by_member.setdefault(t["member"], []).append(t)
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
