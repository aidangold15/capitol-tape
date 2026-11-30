"""PRIVATE cross-check against Bargo's free API (runs only in GitHub Actions).

Bargo's terms forbid republishing their records, and Actions logs on a public repo are public,
so this prints ONLY counts, reason categories and official House filing ID numbers
(government document numbers, not Bargo data). Nothing from Bargo is saved or committed.

Keyless limit: 30 requests and 100 rows per day, so this checks Bargo's 100 most recent House trades.
"""
import json
import re
import sys
import unicodedata
from collections import Counter
from datetime import date, timedelta

import requests

API = "https://www.bargo.ai/free-apis/congress/v1/trades"


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    return [w for w in re.sub(r"[^a-z ]", " ", s).split() if w not in ("jr", "sr", "ii", "iii", "iv", "hon", "dr")]


def main():
    import os
    if not os.path.exists("docs/data/recent.json"):
        print("No site data on this branch yet; nothing to compare.")
        return 0
    ours = json.load(open("docs/data/recent.json"))
    members = json.load(open("docs/data/members.json"))
    meta = json.load(open("docs/data/meta.json"))
    last = {bio: norm(m["name"])[-1] for bio, m in members.items()}
    since = (date.fromisoformat(meta["today"]) - timedelta(days=92)).isoformat()
    params = {"chamber": "house", "limit": 100, "from": since}
    r = requests.get(API, params=params, timeout=60, headers={"User-Agent": "capitol-tape cross-check"})
    print("HTTP", r.status_code, "| rate headers:", {k: v for k, v in r.headers.items() if "ratelimit" in k.lower()})
    j = r.json()
    rows = j if isinstance(j, list) else next((v for v in j.values() if isinstance(v, list)), [])
    fields = sorted(rows[0].keys()) if rows else []
    print("rows:", len(rows), "| field names:", fields)
    get = lambda row, *ks: next((row[k] for k in ks if row.get(k) not in (None, "")), None)
    rows = [x for x in rows if str(get(x, "chamber") or "house").lower().startswith("house")]
    tdate = lambda x: str(get(x, "transaction_date", "trade_date", "traded", "date") or "")[:10]
    ddate = lambda x: str(get(x, "disclosure_date", "disclosed", "filed") or "")[:10]
    tick = lambda x: (get(x, "ticker", "symbol") or "").upper()
    side = lambda x: "Buy" if str(get(x, "type", "transaction_type", "side") or "").lower().startswith(("p", "b")) else "Sell" if str(get(x, "type", "transaction_type", "side") or "").lower().startswith("s") else "Exchange"
    who = lambda x: norm(get(x, "member", "name", "representative") if isinstance(get(x, "member"), str) else (get(x, "member") or {}).get("name", ""))
    newest = max(t["disclosed"] for t in ours if t.get("kind") != "paper")
    reasons, ids = Counter(), {}
    for x in rows:
        nm = who(x)
        mine = [t for t in ours if nm and last.get(t["member"]) in nm]
        hit = [t for t in mine if t.get("kind") != "paper" and t.get("traded") == tdate(x) and (t.get("ticker") or "") == tick(x)]
        if any(t["type"] == side(x) for t in hit):
            reasons["matched"] += 1
            continue
        doc = re.search(r"(\d{7,9})", str(get(x, "filing_portal", "filing_url", "source_url", "url") or ""))
        doc = doc.group(1) if doc else "?"
        if ddate(x) > newest:
            why = "filed after our last update"
        elif hit:
            why = "we have it, but buy/sell differs"
        elif any(t.get("kind") == "paper" and t["disclosed"] == ddate(x) for t in mine):
            why = "paper filing (we link it, don't read it)"
        elif any(t["disclosed"] == ddate(x) for t in mine):
            why = "we read that filing but missed this row"
        elif not mine:
            why = "member not in our data"
        else:
            why = "no filing from this member on that date in our data"
        reasons[why] += 1
        ids.setdefault(why, []).append(doc)
    # Diagnose with OUR data only (prints our member IDs and official House filing numbers, never Bargo's records).
    print("\nDIAGNOSIS")
    for x in rows:
        nm = who(x)
        mine = [t for t in ours if nm and last.get(t["member"]) in nm]
        if not mine:
            cands = [bio for bio, m in members.items() if nm and norm(m["name"])[-1] in nm]
            print("  member not in our data -> similar member IDs of ours:", cands[:3] or "none",
                  "| Bargo chamber field:", get(x, "chamber"), "| slug looks like ours:", any(norm(m["name"])[-1] in str(get(x, "member_slug")) for m in members.values()))
            continue
        hit = [t for t in mine if t.get("kind") != "paper" and t.get("traded") == tdate(x) and (t.get("ticker") or "") == tick(x) and t["type"] == side(x)]
        if hit:
            continue
        same_day = [t for t in mine if t["disclosed"] == ddate(x) and t.get("kind") != "paper"]
        if same_day:
            docs = sorted({t["url"].rsplit("/", 1)[1][:-4] for t in same_day})
            near = [t for t in mine if t.get("traded") == tdate(x) and t.get("kind") != "paper"]
            from datetime import date as _d
            dd = lambda a, b: abs((_d.fromisoformat(a) - _d.fromisoformat(b)).days)
            alt = lambda a, b: re.sub(r"[^A-Z]", "", a) == re.sub(r"[^A-Z]", "", b)
            print("  missed row -> our filings that day:", docs, "| our rows with the same trade date:", len(near),
                  "| same date+ticker, other buy/sell:", any((t.get("ticker") or "") == tick(x) for t in near),
                  "| same ticker within 3 days:", any((t.get("ticker") or "") == tick(x) and t.get("traded") and dd(t["traded"], tdate(x)) <= 3 for t in mine),
                  "| ticker written differently (e.g. BRK.B/BRK-B):", any(t.get("ticker") and alt(t["ticker"], tick(x)) and t.get("traded") == tdate(x) for t in mine),
                  "| Bargo ticker empty:", not tick(x), "| type word:", str(get(x, "type"))[:12])

    print("\nRESULT (Bargo's most recent House trades vs ours):")
    for k, v in reasons.most_common():
        print(f"  {v:4d}  {k}" + (f"   filing IDs: {sorted(set(ids[k]))[:15]}" if k in ids else ""))


if __name__ == "__main__":
    sys.exit(main())
