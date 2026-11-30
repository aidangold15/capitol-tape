"""Step 1 access check: can GitHub Actions reach each data source?

Prints counts and status only. It never prints stock prices (Massive's data is
licensed for our own use) or Bargo's raw records (their terms ban republishing),
because Actions logs on a public repo are public.
Also prints the terms-of-use text from each source so we can read it.
"""
import html
import http.cookiejar
import io
import json
import os
import re
import sys
import time
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
import zipfile

UA = "capitol-tape-access-check/0.1 (+https://github.com/aidangold15/capitol-tape)"
RESULTS = []          # rows for the summary table
TERMS = []            # (title, text) excerpts


def opener(cookies=None):
    handlers = [urllib.request.HTTPCookieProcessor(cookies)] if cookies is not None else []
    o = urllib.request.build_opener(*handlers)
    o.addheaders = [("User-Agent", UA), ("Accept", "*/*")]
    return o


def get(url, op=None, data=None, headers=None, timeout=60):
    op = op or opener()
    req = urllib.request.Request(url, data=data, headers=headers or {})
    with op.open(req, timeout=timeout) as r:
        return r.status, r.read(), dict(r.headers)


def text_of(html_bytes):
    s = html_bytes.decode("utf-8", "replace")
    s = re.sub(r"(?is)<(script|style).*?</\1>", " ", s)
    s = re.sub(r"(?s)<[^>]+>", " ", s)
    return re.sub(r"\s+", " ", html.unescape(s)).strip()


def pdf_text(data):
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(data))
    return "\n".join((p.extract_text() or "") for p in reader.pages)


def excerpt(text, words, width=700, limit=8):
    """Paragraph-ish windows around keywords, de-duplicated."""
    out, last_end = [], -1
    for m in re.finditer("|".join(words), text, flags=re.I):
        a = max(0, m.start() - width // 2)
        if a <= last_end:
            continue
        b = min(len(text), m.end() + width // 2)
        out.append("…" + text[a:b].strip() + "…")
        last_end = b
        if len(out) >= limit:
            break
    return "\n\n".join(out)


def record(source, test, ok, detail):
    RESULTS.append((source, test, "PASS" if ok else ("SKIP" if ok is None else "FAIL"), detail))
    print(f"[{RESULTS[-1][2]}] {source} · {test}: {detail}", flush=True)


def guard(source, test):
    def deco(fn):
        def run():
            try:
                fn()
            except Exception as e:  # noqa: BLE001 — we want every failure reported, not raised
                record(source, test, False, f"{type(e).__name__}: {str(e)[:200]}")
        return run
    return deco


# ---------------------------------------------------------------- House Clerk
@guard("House Clerk", "yearly index + PTR PDFs")
def house():
    base = "https://disclosures-clerk.house.gov/public_disc"
    years = {}
    for y in (2020, 2026):
        st, body, _ = get(f"{base}/financial-pdfs/{y}FD.zip", timeout=120)
        z = zipfile.ZipFile(io.BytesIO(body))
        xml_name = next(n for n in z.namelist() if n.lower().endswith(".xml"))
        root = ET.fromstring(z.read(xml_name))
        rows = []
        for m in root.iter("Member"):
            rows.append({c.tag: (c.text or "").strip() for c in m})
        ptrs = [r for r in rows if r.get("FilingType") == "P"]
        years[y] = (len(body), len(rows), ptrs)
    ptrs26 = years[2026][2]

    def fdate(r):
        mth, d, yr = (r.get("FilingDate") or "1/1/1900").split("/")
        return (int(yr), int(mth), int(d))
    ptrs26.sort(key=fdate, reverse=True)
    newest = ptrs26[0].get("FilingDate")
    record("House Clerk", "yearly index (2020, 2026)", True,
           f"2020: {len(years[2020][2])} PTRs · 2026: {len(ptrs26)} PTRs, newest filed {newest} · zip {years[2026][0]//1024} KB")

    # Try the 12 most recent PTR PDFs: are they machine-readable text or scanned images?
    text_ok, scanned, failed, sample_chars = 0, 0, 0, 0
    for r in ptrs26[:12]:
        url = f"{base}/ptr-pdfs/2026/{r['DocID']}.pdf"
        try:
            _, pdf, _ = get(url, timeout=60)
            t = pdf_text(pdf)
            if len(t.strip()) > 200 and re.search(r"\$\d", t):
                text_ok += 1
                sample_chars = max(sample_chars, len(t))
            else:
                scanned += 1
        except Exception:  # noqa: BLE001
            failed += 1
        time.sleep(0.5)
    record("House Clerk", "recent PTR PDFs readable", text_ok > 0,
           f"{text_ok} text PDFs, {scanned} scanned/unreadable, {failed} failed downloads (of 12 newest)")

    st, body, _ = get("https://disclosures-clerk.house.gov/FinancialDisclosure", timeout=60)
    TERMS.append(("House Clerk site (use restrictions)", excerpt(text_of(body), ["unlawful", "commercial", "prohibit"])))


# ---------------------------------------------------------------- Senate eFD
@guard("Senate eFD", "agreement + search + report page")
def senate():
    jar = http.cookiejar.CookieJar()
    op = opener(jar)
    home = "https://efdsearch.senate.gov/search/home/"
    st, body, _ = get(home, op)
    page = body.decode("utf-8", "replace")
    TERMS.append(("Senate eFD agreement page", excerpt(text_of(body), ["prohibit", "unlawful", "commercial", "agree"], width=900, limit=4)))
    m = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', page)
    if not m:
        record("Senate eFD", "agreement page", False, f"HTTP {st} but no agreement form found (blocked or changed)")
        return
    record("Senate eFD", "agreement page", True, f"HTTP {st}, agreement form found")

    data = urllib.parse.urlencode({"csrfmiddlewaretoken": m.group(1), "prohibition_agreement": "1"}).encode()
    get(home, op, data=data, headers={"Referer": home})

    csrftoken = next((c.value for c in jar if c.name == "csrftoken"), "")

    def search(start_date, length=25):
        q = {
            "start": "0", "length": str(length), "report_types": "[11]", "filer_types": "[]",
            "submitted_start_date": start_date, "submitted_end_date": "", "candidate_state": "",
            "senator_state": "", "office_id": "", "first_name": "", "last_name": "",
            "csrfmiddlewaretoken": csrftoken,
        }
        st, body, _ = get("https://efdsearch.senate.gov/search/report/data/", op,
                          data=urllib.parse.urlencode(q).encode(),
                          headers={"Referer": "https://efdsearch.senate.gov/search/", "X-CSRFToken": csrftoken,
                                   "X-Requested-With": "XMLHttpRequest"})
        return json.loads(body)

    r2026 = search("01/01/2026 00:00:00", 100)
    r2020 = search("01/01/2020 00:00:00", 1)
    rows = r2026.get("data", [])
    links = [re.search(r'href="([^"]+)"', row[3]).group(1) for row in rows if re.search(r'href="([^"]+)"', row[3])]
    paper = sum("/paper/" in l for l in links)
    newest = rows[0][4] if rows else "?"
    record("Senate eFD", "PTR search", bool(rows),
           f"since 2020: {r2020.get('recordsTotal')} PTRs · 2026: {r2026.get('recordsTotal')} · newest {newest} · paper in latest 100: {paper}")

    electronic = [l for l in links if "/ptr/" in l]
    if electronic:
        st, body, _ = get("https://efdsearch.senate.gov" + electronic[0], op, headers={"Referer": "https://efdsearch.senate.gov/search/"})
        trs = len(re.findall(r"<tr", body.decode("utf-8", "replace"))) - 1
        record("Senate eFD", "electronic PTR page", trs > 0, f"HTTP {st}, {trs} transaction rows in newest electronic PTR")


# ---------------------------------------------------------------- Bargo
@guard("Bargo", "keyless API + terms")
def bargo():
    for path in ("https://www.bargo.ai/free-apis/terms", "https://www.bargo.ai/free-apis/congress"):
        try:
            st, body, _ = get(path)
            TERMS.append((f"Bargo: {path}", excerpt(text_of(body), ["attribut", "redistribut", "commercial", "display", "credit", "rate limit", "rows"], width=800, limit=8)))
        except Exception as e:  # noqa: BLE001
            TERMS.append((f"Bargo: {path}", f"could not fetch: {e}"))
    st, body, hdr = get("https://www.bargo.ai/free-apis/congress/v1/trades?limit=5")
    j = json.loads(body)
    items = j if isinstance(j, list) else next((v for v in j.values() if isinstance(v, list)), [])
    fields = sorted(items[0].keys()) if items else []
    limits = {k: v for k, v in hdr.items() if "limit" in k.lower() or "remaining" in k.lower()}
    record("Bargo", "keyless trades request", bool(items), f"HTTP {st}, {len(items)} rows · fields: {', '.join(fields)[:160]} · limit headers: {limits}")


# ---------------------------------------------------------------- Massive
@guard("Massive", "prices + terms")
def massive():
    for url in ("https://massive.com/terms/market_data_terms.pdf", "https://massive.com/legal/terms", "https://massive.com/terms"):
        try:
            st, body, hdr = get(url)
            text = pdf_text(body) if url.endswith(".pdf") else text_of(body)
            TERMS.append((f"Massive: {url}", excerpt(text, ["derived", "display", "third part", "redistribut", "personal", "non-commercial", "individual use", "attribut"], width=900, limit=10)))
        except Exception as e:  # noqa: BLE001
            TERMS.append((f"Massive: {url}", f"could not fetch: {e}"))

    key = os.environ.get("MASSIVE_API_KEY", "")
    if not key:
        record("Massive", "API key", None, "MASSIVE_API_KEY secret is not set in this repo yet")
        return
    base = "https://api.massive.com"
    st, body, _ = get(f"{base}/v2/aggs/grouped/locale/us/market/stocks/2026-11-27?adjusted=true&apiKey={key}")
    n = json.loads(body).get("resultsCount")
    record("Massive", "one day, whole market", bool(n), f"HTTP {st}, {n} tickers for 2026-11-27 in one request")
    time.sleep(13)
    for start, end in (("2024-12-02", "2024-12-31"), ("2024-06-03", "2024-06-28")):
        try:
            st, body, _ = get(f"{base}/v2/aggs/ticker/SPY/range/1/day/{start}/{end}?adjusted=true&apiKey={key}")
            n = json.loads(body).get("resultsCount", 0)
            record("Massive", f"history {start[:7]}", bool(n), f"HTTP {st}, {n} SPY trading days returned")
        except Exception as e:  # noqa: BLE001
            record("Massive", f"history {start[:7]}", False, f"{type(e).__name__}: {str(e)[:120]}")
        time.sleep(13)


# ---------------------------------------------------------------- congress-legislators
@guard("congress-legislators", "members, committees, photos")
def legislators():
    base = "https://unitedstates.github.io/congress-legislators"
    _, cur, _ = get(f"{base}/legislators-current.json")
    cur = json.loads(cur)
    _, hist, _ = get(f"{base}/legislators-historical.json", timeout=120)
    hist = json.loads(hist)
    _, cm, _ = get(f"{base}/committee-membership-current.json")
    cm = json.loads(cm)
    bio = cur[0]["id"]["bioguide"]
    st, _, _ = get(f"https://unitedstates.github.io/images/congress/225x275/{bio}.jpg")
    with_photo = 0
    for m in cur[:20]:
        try:
            get(f"https://unitedstates.github.io/images/congress/225x275/{m['id']['bioguide']}.jpg")
            with_photo += 1
        except Exception:  # noqa: BLE001
            pass
    record("congress-legislators", "members, committees, photos", True,
           f"{len(cur)} current, {len(hist)} historical members · {len(cm)} committees with rosters · photos found for {with_photo}/20")


# ---------------------------------------------------------------- GitHub Pages
@guard("GitHub Pages", "enabled?")
def pages():
    repo, tok = os.environ.get("GITHUB_REPOSITORY"), os.environ.get("GITHUB_TOKEN")
    try:
        st, body, _ = get(f"https://api.github.com/repos/{repo}/pages",
                          headers={"Authorization": f"Bearer {tok}", "Accept": "application/vnd.github+json"})
        j = json.loads(body)
        record("GitHub Pages", "enabled?", True, f"{j.get('html_url')} · source {j.get('source')}")
    except urllib.error.HTTPError as e:
        record("GitHub Pages", "enabled?", False, "not enabled yet (Settings → Pages → main /docs)" if e.code == 404 else f"HTTP {e.code}")


def main():
    for fn in (house, senate, bargo, massive, legislators, pages):
        fn()
    lines = ["| Source | Test | Result | Detail |", "|---|---|---|---|"]
    lines += [f"| {a} | {b} | {c} | {d.replace('|', '/')} |" for a, b, c, d in RESULTS]
    table = "\n".join(lines)
    print("\n===== SUMMARY =====\n" + table)
    print("\n===== TERMS EXCERPTS =====")
    for t, x in TERMS:
        print(f"\n--- {t} ---\n{x or '(no matching text found)'}")
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a") as f:
            f.write("## Access check\n\n" + table + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
