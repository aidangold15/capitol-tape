# Capitol Tape: notes for Claude Code

Owner: Aidan. He is not a programmer: explain plainly, keep updates short, and do the work rather than handing him steps.

## What this is
A static site on GitHub Pages (`docs/` on `main`) tracking STOCK Act trade disclosures by members of Congress. GitHub Actions refreshes pre-built JSON on a schedule. No server.

## Hard rules
- **Non-commercial forever:** no ads, no paid features, no selling data (5 U.S.C. 13107).
- Every page shows: amounts are disclosed as ranges; trades can be reported up to 45 days late; "Not financial advice".
- Free data only. Never sign up, create keys or pay without asking Aidan. Don't scrape sites whose terms ban it (Yahoo is out).
- Secrets live only in repo secrets (`MASSIVE_API_KEY`). Never in code, logs or public JSON.
- **No price data in v1.** Massive's terms ban showing prices or anything derived from them (charts, returns) to third parties, and no free source we checked clearly allows it. So: no vs-SPY numbers, no price charts of our own. Ticker pages may embed TradingView's free chart widget (TradingView's data, visible TradingView attribution required, non-commercial) with our own buy/sell timeline beside it. Don't use Massive (Aidan has no key).
- Bargo: private cross-check inside Actions only. Never publish its raw records. Credit link if its terms require it.
- Design: dark, flat, sharp corners, data-dense. IBM Plex Sans + IBM Plex Mono. Green/red only for buy/sell. Muted party colors. No emoji icons, no rounded cards, no gradients. Desktop-first, must not break on phones. Plain HTML/CSS/JS.
- Charts: TradingView Lightweight Charts (keep its credit link).

## Decisions (Nov 30, 2026)
- History from 2020. vs-SPY performance dropped for v1 (terms). No Tiingo for now.
- Include all assets; label owner (self, spouse, dependent child, joint) and asset type. Default view stocks only.
- Former members keep pages, marked "Former member" with years served.
- Paper (scanned) filings aren't parsed: listed with a link to the original.
- "About the data" page: sources, 45-day delay, ranges, paper filings, non-commercial rule.

## Status
- Access check passed (Nov 30, 2026): House Clerk, Senate eFD, Bargo, congress-legislators all reachable from Actions. House PTR PDFs are text (parsable). Senate: ~5% paper filings.
- `terms-check.yml`: reads price-source terms pages.
- Step 1 access check: `.github/workflows/access-check.yml` + `scripts/access_check.py`.
- Mockup v2 (redesign, Nov 30): 5 pages in `docs/` (index, member, ticker, leaderboards, about). Shared code `docs/assets/common.js` (helpers, header/footer, tooltip, timeline + days charts); one script per page. Sample data `docs/assets/sample.js` (fictional; silhouettes instead of photos).
- Design rules from Aidan's brief: body ≥15px, nothing <13px, WCAG AA contrast, mono only for tickers/numbers, plain English (no "pts", "30D", "SPY" → "S&P 500"), every chart titled as a question with axes + sentence tooltips. Late = brass (>45 days), close = amber (40–45).
- vs-S&P 500 parts are shown in the mockup marked "Preview · not in the first version" (made-up numbers). Don't ship them without a price source whose terms allow it.
- Logos: logoapi.sh (no key, no attribution, logo files CC0) is wired in but OFF until Aidan approves (`?logos=1` to preview). Monograms otherwise.
