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
- LIVE with House + Senate data (filings from 2020 on). House live Nov 30, 2026; Senate live Nov 30, 2026.
- Senate pipeline: `pipeline/senate.py` (eFD session, HTML table reader) → `fetch_senate.py` → `build_senate.py` (same reconcile rules) → `site_data.py` combines both chambers. Spot-check: `python -m pipeline.spotcheck_senate 50` (browser-read rows + screenshots).
- Trades first reported in an amendment count days from the amendment date. Trades dated outside the member's term: `outsideTerm`, not counted toward 45 days. Assets with no ticker show "No ticker in filing".
- Pipeline: `pipeline/fetch_house.py` (download) → `build_house.py` (parse, match members, reconcile amendments) → `site_data.py` (docs/data JSON). Daily: `.github/workflows/house.yml`. Parse cache in data_cache (bump PARSER_VERSION in build_house.py when parsing changes).
- Reconcile rules: same trade in a later filing → shown once, tag "Amended" or "Reported twice", both filings linked, days from first report. Amendment with changed details replaces the original. "Deleted" rows remove the original. Repeats within one filing, or same trade in different accounts, are real separate trades (checked against PDFs).
- Paper filings: listed in feed/member pages with link, not parsed. "Date unclear" (trade date after report or 10+ yrs before): days = null, excluded from late counts.
- Spot-check: `python -m pipeline.spotcheck_house 50` (contact sheets in data_cache/house/spotcheck). Private Bargo cross-check: `scripts/bargo_check.py` via `bargo-check.yml` (prints counts + our IDs only).
- Access check passed (Nov 30, 2026): House Clerk, Senate eFD, Bargo, congress-legislators all reachable from Actions. House PTR PDFs are text (parsable). Senate: ~5% paper filings.
- `terms-check.yml`: reads price-source terms pages.
- Step 1 access check: `.github/workflows/access-check.yml` + `scripts/access_check.py`.
- Mockup v2 (redesign, Nov 30): 5 pages in `docs/` (index, member, ticker, leaderboards, about). Shared code `docs/assets/common.js` (helpers, header/footer, tooltip, timeline + days charts); one script per page. Sample data removed when real data went live (in git history).
- Design rules from Aidan's brief: body ≥15px, nothing <13px, WCAG AA contrast, mono only for tickers/numbers, plain English (no "pts", "30D", "SPY" → "S&P 500"), every chart titled as a question with axes + sentence tooltips. Late = brass (>45 days), close = amber (40–45).
- vs-S&P 500 / returns: REMOVED from the site (Aidan, Nov 30). Old preview code lives on branch `preview-vs-sp500` only. Nothing about returns on the live site.
- Logos: ON. logoapi.sh `/ticker/{T}.svg?shape=square` on a white tile; initials tile when logoapi only has a wide wordmark (X-Logo-Kind: wordmark → list `noLogo`) or the image fails.
- Stock pages: TradingView Advanced Chart widget (range 12M / 60M, "Charts by TradingView" credit) with our trade timeline directly underneath on the same date range.

## Track record (branch `track-record`, OFF)
- Built behind a switch: `docs/assets/config.js` → `trackRecord: false`. Preview any page with `?preview=track-record`.
- `pipeline/track_record.py` writes `docs/data/tr/{bioguide}.json` + `tr/leaders.json` (derived % only, never prices). Today it uses `SyntheticPrices` (made-up) and marks data `synthetic`, which shows a "made-up prices" banner.
- To go live: add a real price class with the same `close(ticker, date)` / `has(ticker)` methods, run it in the daily workflow after site_data, and set `trackRecord: true`. Only once Aidan has approved a source whose terms allow showing derived returns publicly.
- Rules: equal-weight per trade; stocks with tickers only (options, bonds, funds excluded and counted); hide if < 10 measurable trades; leaderboards need ≥ 20 buys measurable at 6 months; both trade-date and report-date versions; spouse/joint/child trades labelled.
