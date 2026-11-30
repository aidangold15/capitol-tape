"""House periodic transaction reports (PTRs): download, read, parse.

Source: the Clerk of the House (disclosures-clerk.house.gov).
- Yearly index:  /public_disc/financial-pdfs/{YEAR}FD.zip  (XML list of every filing)
- PTR PDFs:      /public_disc/ptr-pdfs/{YEAR}/{DocID}.pdf
Electronic filings (DocID starting "20") are text PDFs with a fixed table layout.
Paper filings (other DocIDs) are scanned images: we list them but don't parse them.

The parser reads each word with its x position and assigns it to a column using
the table header ("Owner", "Asset", "Transaction Type", "Date", ...), which repeats
on every page. A transaction starts on a line with a date in the Date column.
"""
import io
import re
import time
import zipfile
import xml.etree.ElementTree as ET
from datetime import date, datetime
from pathlib import Path

import requests

BASE = "https://disclosures-clerk.house.gov/public_disc"
UA = {"User-Agent": "capitol-tape/0.1 (+https://github.com/aidangold15/capitol-tape)"}
CACHE = Path("data_cache/house")

DATE_RE = re.compile(r"^\d{1,2}/\d{1,2}/\d{4}$")
TICKER_RE = re.compile(r"\(([A-Za-z][A-Za-z0-9.\-/$]{0,9})\)\s*(?:\[[A-Za-z]{2}\])?")
TICKER_STRICT_RE = re.compile(r"\(([A-Za-z][A-Za-z0-9.\-/$]{0,9})\)\s*\[[A-Za-z]{2}\]")
VALID_TYPE_RE = re.compile(r"^(P|S|E)(\s*\(partial\))?$", re.I)
EXCH_TICKER_RE = re.compile(r"\b(?:NYSE|NASDAQ|NYSEARCA|NYSEAMERICAN|BATS|CBOE|OTC)\s*:\s*([A-Z][A-Z0-9.\-]{0,9})\b")
TYPE_RE = re.compile(r"\[([A-Za-z]{2})\]")
SUBFIELD_RE = re.compile(r"^[A-Z]\x00")          # labels like "F\0\0\0\0 S\0\0: New" (glyphs missing from font)
SUBLABELS = ("FILING STATUS", "SUBHOLDING OF", "DESCRIPTION", "LOCATION", "COMMENTS")
ENDLABELS = ("* FOR THE COMPLETE LIST", "I CERTIFY", "INITIAL PUBLIC OFFERING", "ASSET CLASS DETAILS", "DIGITALLY SIGNED", "CERTIFICATION AND SIGNATURE")
OWNER_CODES = {"SP": "Spouse", "JT": "Joint", "DC": "Child"}
ASSET_KIND = {"ST": "Stock", "RS": "Stock", "OP": "Option", "EF": "Fund", "MF": "Fund", "ET": "Fund",
              "GS": "Bond", "CS": "Bond", "AB": "Bond", "MB": "Bond", "CT": "Crypto"}
AMOUNTS = [  # the House form's checkbox ranges
    (1001, 15000), (15001, 50000), (50001, 100000), (100001, 250000), (250001, 500000), (500001, 1000000),
    (1000001, 5000000), (5000001, 25000000), (25000001, 50000000), (50000001, None)]


def _get(url, tries=4):
    for i in range(tries):
        try:
            r = requests.get(url, headers=UA, timeout=60)
            if r.status_code == 200:
                return r.content
            if r.status_code == 404:
                return None
        except requests.RequestException:
            pass
        time.sleep(2 * (i + 1))
    raise RuntimeError(f"failed to download {url}")


def index(year, refresh=False):
    """All PTR filings listed for a year: name, state/district, filing date, DocID."""
    path = CACHE / f"{year}FD.zip"
    if refresh or not path.exists() or year >= date.today().year - 1:  # last year's list can still change
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(_get(f"{BASE}/financial-pdfs/{year}FD.zip"))
    z = zipfile.ZipFile(path)
    xml_name = next(n for n in z.namelist() if n.lower().endswith(".xml"))
    out = []
    for m in ET.fromstring(z.read(xml_name)).iter("Member"):
        r = {c.tag: (c.text or "").strip() for c in m}
        if r.get("FilingType") != "P":
            continue
        r["FilingDate"] = datetime.strptime(r["FilingDate"], "%m/%d/%Y").date().isoformat()
        r["Year"] = int(r.get("Year") or year)
        r["paper"] = not r["DocID"].startswith("20")
        r["url"] = f"{BASE}/ptr-pdfs/{r['Year']}/{r['DocID']}.pdf"
        out.append(r)
    return out


def pdf_path(filing):
    p = CACHE / "pdf" / str(filing["Year"]) / f"{filing['DocID']}.pdf"
    if not p.exists():
        data = _get(filing["url"])
        if data is None:
            return None
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        time.sleep(0.25)  # be polite
    return p


# ---------------------------------------------------------------------------------------------- parsing
COLS = ["ID", "OWNER", "ASSET", "TRANSACTION", "DATE", "NOTIFICATION", "AMOUNT", "CAP."]
KEYS = ["id", "owner", "asset", "type", "date", "notif", "amount", "gains"]


def _lines(words, tol=2.0):
    lines = []
    for w in sorted(words, key=lambda w: (round(w["top"]), w["x0"])):
        if lines and abs(lines[-1][0]["top"] - w["top"]) <= tol:
            lines[-1].append(w)
        else:
            lines.append([w])
    return [sorted(l, key=lambda w: w["x0"]) for l in lines]


def _header(lines):
    for i, l in enumerate(lines):
        texts = [w["text"].upper() for w in l]
        if "OWNER" in texts and "ASSET" in texts and "AMOUNT" in texts:
            starts = {}
            for w in l:
                u = w["text"].upper()
                if u in COLS and u not in starts:
                    starts[u] = w["x0"]
            if len(starts) >= 6:
                return i, [(KEYS[COLS.index(c)], x) for c, x in sorted(starts.items(), key=lambda kv: kv[1])]
    return None, None


def _col(x, cols):
    key = cols[0][0]
    for k, start in cols:
        if x >= start - 4:
            key = k
    return key


def _amount(text):
    nums = [int(n.replace(",", "")) for n in re.findall(r"\$([\d,]+)", text)]
    if "over" in text.lower() and nums:
        return nums[0], None
    if len(nums) >= 2:
        return nums[0], nums[1]
    if len(nums) == 1:  # e.g. "$1,001 -" whose high end wrapped; snap to the form's range
        for lo, hi in AMOUNTS:
            if lo == nums[0]:
                return lo, hi
    exact = re.findall(r"\$([\d,]+(?:\.\d+)?)", text)
    if len(exact) == 1:  # a few filers give an exact amount instead of a range
        v = round(float(exact[0].replace(",", "")))
        return v, v
    return None, None


def parse_pdf(path):
    """Return (header_info, [transactions]) for one electronic PTR, or (info, None) if unreadable."""
    import pdfplumber
    info, txs, cur = {}, [], None
    with pdfplumber.open(path) as pdf:
        for pno, page in enumerate(pdf.pages):
            words = page.extract_words(keep_blank_chars=False, use_text_flow=False)
            lines = _lines(words)
            for l in lines:
                t = " ".join(w["text"] for w in l)
                for label in ("Name:", "Status:", "State/District:"):
                    if t.upper().startswith(label.upper()) and label not in info:
                        info[label] = t[len(label):].strip()
            hi, cols = _header(lines)
            if cols is None:
                continue
            body = lines[hi + 1:]
            for l in body:
                t = " ".join(w["text"] for w in l)
                cells = {}
                for w in l:
                    k = _col(w["x0"], cols)
                    if DATE_RE.match(w["text"]) and k == "type":
                        k = "date" if "date" not in cells else "notif"   # dates drawn slightly left of their column
                    elif DATE_RE.match(w["text"]) and k == "date" and "date" in cells:
                        k = "notif"
                    cells.setdefault(k, []).append(w["text"])
                cells = {k: " ".join(v) for k, v in cells.items()}
                first = (cells.get("asset") or "")
                if any(x in cells.get("gains", "").upper() for x in ("GAINS", "$200?")) or cells.get("type", "").upper().startswith("TYPE"):
                    continue  # repeated header fragments
                ttype = re.sub(r"\s*\d{1,2}/\d{1,2}/\d{4}.*$", "", cells.get("type", "")).strip()
                if DATE_RE.match(cells.get("date", "").split(" ")[0] or "") and VALID_TYPE_RE.match(ttype) \
                        and not SUBFIELD_RE.match(first) and not first.upper().startswith(SUBLABELS):
                    cur = {k: cells.get(k, "") for k in ("owner", "asset", "type", "date", "notif", "amount")}
                    cur["sub"] = []
                    cur["_open"] = True
                    cur["page"], cur["top"] = pno, min(w["top"] for w in l)
                    txs.append(cur)
                    continue
                if cur is None:
                    continue
                if SUBFIELD_RE.match(first) or first.upper().startswith(SUBLABELS):
                    cur["_open"] = False
                    cur["sub"].append(t)
                    continue
                if t.upper().startswith(ENDLABELS) or t.startswith(("I P O", "C S", "A C D")):
                    cur["_open"] = False
                    cur = None
                    continue
                if cur["_open"]:
                    if cells.get("asset"):
                        cur["asset"] += " " + cells["asset"]
                    if cells.get("amount"):
                        cur["amount"] += " " + cells["amount"]
                    if cells.get("type") and not cur["type"].endswith(")"):
                        cur["type"] += " " + cells["type"]
                elif cur["sub"]:
                    cur["sub"][-1] += " " + t  # wrapped description text
    if not txs and not info:
        return info, None
    out = []
    for tx in txs:
        out.append(_clean(tx))
    return info, out


def _clean(tx):
    asset = re.sub(r"\s+", " ", tx["asset"]).strip()
    code = TYPE_RE.findall(asset)
    code = code[-1].upper() if code else ""
    m = TICKER_STRICT_RE.findall(asset) or [x for x in TICKER_RE.findall(asset) if x.upper() == x or len(x) <= 5]
    ticker = m[-1] if m else None
    if not ticker:
        m2 = EXCH_TICKER_RE.findall(asset)
        ticker = m2[-1] if m2 else None
    name = TYPE_RE.sub("", asset)
    if ticker:
        name = name.replace(f"({ticker})", "")
        ticker = ticker.upper()  # some older filings render capitals with lowercase glyphs, e.g. "(NVda)"
    name = re.sub(r"\b(?:NYSE|NASDAQ|NYSEARCA|NYSEAMERICAN|BATS|CBOE|OTC)\s*:\s*[A-Z.\-]+", "", name)
    name = re.sub(r"\s+-\s+(Common Stock|Ordinary Shares|Class [A-C] (Common )?(Stock|Shares)|Common Shares).*$", "", name, flags=re.I)
    name = re.sub(r"\s+", " ", name).strip(" -,")
    t = re.sub(r"\s*\d{1,2}/\d{1,2}/\d{4}.*$", "", tx["type"].strip())
    T = t.upper()
    side = "Buy" if T.startswith("P") else "Sell" if T.startswith("S") else "Exchange" if T.startswith("E") else t
    lo, hi = _amount(tx["amount"])
    status = next((s.split(":", 1)[1].strip() for s in tx["sub"] if s[:1].upper() == "F" and ":" in s), "")
    desc = next((s.split(":", 1)[1].strip() for s in tx["sub"] if s[:1].upper() == "D" and ":" in s), "")
    account = next((s.split(":", 1)[1].strip() for s in tx["sub"] if s[:1].upper() == "S" and ":" in s), "")  # "Subholding Of"
    return {
        "owner": OWNER_CODES.get(tx["owner"].strip().upper(), "Self"),
        "asset_raw": asset, "company": name, "ticker": ticker, "code": code,
        "asset": ASSET_KIND.get(code, "Other"),
        "type_raw": t, "type": side, "partial": "partial" in t.lower(),
        "traded": _iso(tx["date"]), "notified": _iso(tx["notif"]),
        "amount_raw": tx["amount"].strip(), "amountLo": lo, "amountHi": hi,
        "status": status, "description": desc, "account": account, "page": tx["page"], "top": round(tx["top"], 1),
    }


def _iso(s):
    s = (s or "").split(" ")[0]
    try:
        return datetime.strptime(s, "%m/%d/%Y").date().isoformat()
    except ValueError:
        return None
