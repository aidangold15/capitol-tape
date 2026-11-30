"""For trades reported in two different filings (no amendment marker), compare the two PDF rows:
same account ("Subholding Of") and same description => the same trade reported twice;
different account or different share details => possibly two real trades."""
import json
from collections import defaultdict
from pathlib import Path

from pipeline import house


def main():
    trades = json.loads(Path("data_cache/house/trades.json").read_text())
    rep = [t for t in trades if t.get("refiled") or (len(t.get("filings", [])) > 1 and not t.get("amended"))]
    cache, out = {}, defaultdict(list)
    def rows(url):
        if url not in cache:
            y, doc = url.split("/")[-2], url.split("/")[-1][:-4]
            cache[url] = house.parse_pdf(f"data_cache/house/pdf/{y}/{doc}.pdf")[1] or []
        return cache[url]
    for t in rep:
        found = []
        for url in t["filings"]:
            m = [r for r in rows(url) if r["traded"] == t["traded"] and (r["ticker"] or r["company"]) == (t["ticker"] or t["company"])
                 and r["type"] == t["type"] and r["amountLo"] == t["amountLo"] and r["owner"] == t["owner"]]
            found.append(m)
        accts = [{(r["account"], r["description"][:120]) for r in m} for m in found]
        if any(not m for m in found):
            out["could not re-find in one filing"].append(t["id"])
        elif all(a == accts[0] for a in accts):
            out["same account and details: same trade reported twice"].append(t["id"])
        else:
            out["different account or details: possibly separate trades"].append((t["id"], [sorted(a) for a in accts]))
    print("repeated trades:", len(rep))
    for k, v in out.items():
        print(f"{len(v):4d}  {k}")
    for x in out.get("different account or details: possibly separate trades", [])[:12]:
        print("   ", x)
    Path("data_cache/house/repeats.json").write_text(json.dumps(out, indent=1))


if __name__ == "__main__":
    main()
