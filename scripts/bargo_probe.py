"""Read Bargo's free-API terms and docs in full, and probe how its performance fields behave.

Runs in GitHub Actions only. Public logs: prints Bargo's own public web pages (terms/docs) and
COUNTS/date ranges about the API, never any trade records or figures from them.
Uses 4 of the 30 keyless requests per day.
"""
import re
import sys
from collections import Counter
from datetime import date

import requests

sys.path.insert(0, "scripts")
from access_check import get, text_of  # noqa: E402

API = "https://www.bargo.ai/free-apis/congress/v1/trades"
UA = {"User-Agent": "capitol-tape terms check"}

for url in ["https://www.bargo.ai/free-apis/terms", "https://www.bargo.ai/free-apis",
            "https://www.bargo.ai/free-apis/docs", "https://www.bargo.ai/free-apis/congress"]:
    try:
        st, body, _ = get(url, timeout=25)
        t = text_of(body)
        print(f"\n### {url} HTTP {st} ({len(t)} chars)\n{t[:9000]}")
        links = sorted(set(re.findall(r'href="(/free-apis[^"#?]*)"', body if isinstance(body, str) else body.decode("utf-8", "ignore"))))
        print("links:", links)
    except Exception as e:  # noqa: BLE001
        print(f"\n### {url}: failed {e}")


def rows_of(params):
    r = requests.get(API, params=params, timeout=60, headers=UA)
    j = r.json() if r.ok else {}
    rows = j if isinstance(j, list) else next((v for v in j.values() if isinstance(v, list)), [])
    extra = {k: v for k, v in j.items() if not isinstance(v, list)} if isinstance(j, dict) else {}
    return r.status_code, rows, extra, {k: v for k, v in r.headers.items() if "ratelimit" in k.lower()}


def describe(label, params):
    st, rows, extra, rl = rows_of(params)
    print(f"\n### API {label} params={params} HTTP {st} rows={len(rows)} rate={rl}")
    print("non-list keys in response:", {k: (v if not isinstance(v, (dict, str)) or len(str(v)) < 300 else '…') for k, v in extra.items()})
    if not rows:
        return
    td = sorted(str(x.get("transaction_date"))[:10] for x in rows)
    dd = sorted(str(x.get("disclosure_date"))[:10] for x in rows)
    rp = Counter(str(x.get("recent_price_date"))[:10] for x in rows)
    print("transaction_date range:", td[0], "to", td[-1])
    print("disclosure_date range:", dd[0], "to", dd[-1])
    print("recent_price_date values (counts):", rp.most_common(4))
    print("outcome values (counts):", Counter(str(x.get("outcome")) for x in rows).most_common(8))
    print("perf_pct present:", sum(x.get("perf_pct") is not None for x in rows), "| realized_return_pct present:",
          sum(x.get("realized_return_pct") is not None for x in rows))
    print("type values:", Counter(str(x.get("type")) for x in rows).most_common(6))
    print("asset values:", Counter(str(x.get("asset"))[:20] for x in rows).most_common(4))


today = date.today()
describe("default", {"limit": 100})
describe("old from", {"limit": 100, "from": "2025-01-01", "to": "2025-03-01"})
describe("api docs check: sort", {"limit": 5, "sort": "transaction_date", "order": "asc"})
