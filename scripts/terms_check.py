"""Fetch the terms-of-use pages of free price sources and print the lines about
public display, derived data, redistribution and attribution. Text only."""
import re
import sys
sys.path.insert(0, "scripts")
from access_check import get, text_of, excerpt  # noqa: E402

PAGES = {
    "logoapi.sh terms": ["https://logoapi.sh/terms"],
    "logoapi.sh ticker docs": ["https://logoapi.sh/docs/logo-by-stock-ticker"],
    "Stooq terms (EN)": ["https://stooq.com/terms.html", "https://stooq.pl/terms.html"],
    "Alpha Vantage ToS": ["https://www.alphavantage.co/terms_of_service/"],
    "Tiingo terms": ["https://www.tiingo.com/about/terms", "https://www.tiingo.com/terms", "https://api.tiingo.com/about/terms", "https://www.tiingo.com/documentation/general/terms"],
    "Market Data public-use terms": ["https://www.marketdata.app/terms/public-use/"],
    "TradingView widget FAQ": ["https://www.tradingview.com/widget-docs/faq/general/"],
    "TradingView terms": ["https://www.tradingview.com/policies/"],
    "TradingView widget page": ["https://www.tradingview.com/widget/"],
}
WORDS = ["personal", "non-commercial", "noncommercial", "commercial", "redistribut", "display", "derived", "derivative",
         "attribut", "website", "public", "widget", "embed", "free of charge", "republish", "fallback", "trademark", "limit", "key", "signup", "sign up"]

for name, urls in PAGES.items():
    print(f"\n========== {name} ==========")
    for u in urls:
        try:
            st, body, _ = get(u, timeout=20)
            t = text_of(body)
            print(f"[{st}] {u} ({len(t)} chars)")
            print(excerpt(t, WORDS, width=600, limit=12) or "(no matching text)")
            break
        except Exception as e:  # noqa: BLE001
            print(f"[fail] {u}: {type(e).__name__}: {str(e)[:120]}")
