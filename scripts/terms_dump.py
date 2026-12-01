"""Print the full text around specific phrases on a few terms pages (for quoting exactly)."""
import re
import sys
sys.path.insert(0, "scripts")
from access_check import get, text_of  # noqa: E402

TARGETS = [
    ("https://twelvedata.com/terms", ["Derived Data\" means", "2.2 Data license", "(c)", "Redistribution Rights Add-On"]),
    ("https://twelvedata.com/pricing/business", ["display", "Redistribution", "/month"]),
    ("https://twelvedata.com/pricing?type=business", ["display", "Redistribution", "/month"]),
    ("https://www.alphavantage.co/terms_of_service/", ["license", "personal", "commercial", "redistribut", "display"]),
    ("https://www.bargo.ai/free-apis/terms", ["Derivative works", "Display vs. redistribution", "widget"]),
]
for url, phrases in TARGETS:
    try:
        st, body, _ = get(url, timeout=25)
        t = text_of(body)
    except Exception as e:  # noqa: BLE001
        print(f"\n### {url}: failed {e}")
        continue
    print(f"\n### {url} ({len(t)} chars)")
    done = 0
    for ph in phrases:
        for m in list(re.finditer(re.escape(ph), t, re.I))[:3]:
            print(f"--- [{ph}] …{t[max(0, m.start() - 300):m.start() + 1100]}…")
            done += 1
    if not done:
        print("(none of the phrases found) start:", t[:800])
