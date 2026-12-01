"""Fetch the terms-of-use pages of free price sources and print the lines about
public display, derived data, redistribution and attribution. Text only."""
import re
import sys
sys.path.insert(0, "scripts")
from access_check import get, text_of, excerpt  # noqa: E402

PAGES = {
    "Bargo terms": ["https://www.bargo.ai/free-apis/terms"],
    "Bargo congress API + widget": ["https://www.bargo.ai/free-apis/congress"],
    "Stooq terms": ["https://stooq.com/terms.html", "https://stooq.pl/terms.html", "https://stooq.com/db/", "https://stooq.pl/db/"],
    "FMP terms": ["https://site.financialmodelingprep.com/terms-of-service"],
    "FMP acceptable data use": ["https://site.financialmodelingprep.com/acceptable-data-use-policy"],
    "FMP display article": ["https://site.financialmodelingprep.com/insights/platform/can-you-use-fmp-data-in-a-public-app-website-or-client-dashboard"],
    "FMP pricing": ["https://site.financialmodelingprep.com/pricing-plans?planType=commercial", "https://site.financialmodelingprep.com/pricing-plans"],
    "Twelve Data terms": ["https://twelvedata.com/terms"],
    "Twelve Data pricing": ["https://twelvedata.com/pricing"],
    "Twelve Data attribution": ["https://support.twelvedata.com/en/articles/12647398-attribution-guidelines-for-using-twelve-data"],
    "Finnhub terms": ["https://finnhub.io/terms-of-service"],
    "Finnhub pricing": ["https://finnhub.io/pricing"],
    "Nasdaq Data Link terms": ["https://data.nasdaq.com/terms", "https://data.nasdaq.com/terms-of-use", "https://docs.data.nasdaq.com/docs/terms-of-use"],
    "Nasdaq Data Link pricing help": ["https://help.data.nasdaq.com/article/568-how-much-does-nasdaq-data-link-data-cost-how-do-i-find-pricing"],
    "Tiingo pricing": ["https://www.tiingo.com/about/pricing", "https://api.tiingo.com/about/pricing"],
    "Tiingo docs (licensing)": ["https://api.tiingo.com/documentation/general/overview"],
    "Massive pricing": ["https://massive.com/pricing"],
    "Intrinio pricing": ["https://intrinio.com/pricing"],
    "EODHD pricing": ["https://eodhd.com/pricing"],
    "EODHD terms": ["https://eodhd.com/financial-apis/terms-conditions"],
    "Alpha Vantage premium": ["https://www.alphavantage.co/premium/"],
    "Alpha Vantage terms": ["https://www.alphavantage.co/terms_of_service/"],
}
WORDS = ["redistribut", "display", "derivative", "derived", "public", "third part", "personal", "internal use", "non-commercial", "commercial use", "attribution", "/month", "per month", "/mo", "widget", "website",
         "license", "free plan", "free tier",
         "personal", "non-commercial", "noncommercial", "commercial", "redistribut", "display", "derived", "derivative",
         "attribut", "website", "public", "widget", "embed", "free of charge", "republish", "fallback", "trademark", "limit", "key", "signup", "sign up"]

for name, urls in PAGES.items():
    print(f"\n========== {name} ==========")
    for u in urls:
        try:
            st, body, _ = get(u, timeout=20)
            t = text_of(body)
            print(f"[{st}] {u} ({len(t)} chars)")
            print(excerpt(t, WORDS, width=500, limit=14) or "(no matching text)")
            break
        except Exception as e:  # noqa: BLE001
            print(f"[fail] {u}: {type(e).__name__}: {str(e)[:120]}")
