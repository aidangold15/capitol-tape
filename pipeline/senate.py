"""Senate periodic transaction reports (PTRs) from the Senate eFD site (efdsearch.senate.gov).

Using the site requires agreeing to its terms (no commercial use, credit ratings or solicitation);
this project is non-commercial public information, which those terms allow.
Electronic reports are HTML tables. Paper reports are scanned images: listed, not read.
"""
import html as htmlmod
import re
import time
from datetime import datetime
from pathlib import Path

import requests

BASE = "https://efdsearch.senate.gov"
UA = {"User-Agent": "capitol-tape/0.1 (+https://github.com/aidangold15/capitol-tape)"}
CACHE = Path("data_cache/senate")
OWNER = {"self": "Self", "spouse": "Spouse", "joint": "Joint", "child": "Child", "dependent child": "Child"}
KIND = {"stock": "Stock", "stock option": "Option", "options": "Option", "corporate bond": "Bond", "municipal security": "Bond",
        "government security": "Bond", "mutual fund": "Fund", "exchange traded fund": "Fund", "etf": "Fund",
        "cryptocurrency": "Crypto", "other securities": "Other", "non-public stock": "Other"}


class Session:
    def __init__(self):
        self.s = requests.Session()
        self.s.headers.update(UA)
        h = self._get("/search/home/").text
        tok = re.search(r'name="csrfmiddlewaretoken" value="([^"]+)"', h).group(1)
        self.s.post(BASE + "/search/home/", data={"csrfmiddlewaretoken": tok, "prohibition_agreement": "1"},
                    headers={"Referer": BASE + "/search/home/"}, timeout=60)

    def _get(self, path, tries=4):
        for i in range(tries):
            try:
                r = self.s.get(BASE + path, timeout=60, headers={"Referer": BASE + "/search/"})
                if r.status_code == 200:
                    return r
            except requests.RequestException:
                pass
            time.sleep(3 * (i + 1))
        raise RuntimeError(f"failed {path}")

    def filings(self, since="01/01/2020 00:00:00"):
        """Every PTR (electronic and paper) submitted since `since`."""
        out, start, total = [], 0, None
        while total is None or start < total:
            tok = self.s.cookies.get("csrftoken")
            q = {"start": str(start), "length": "100", "report_types": "[11]", "filer_types": "[]",
                 "submitted_start_date": since, "submitted_end_date": "", "candidate_state": "", "senator_state": "",
                 "office_id": "", "first_name": "", "last_name": "", "csrfmiddlewaretoken": tok}
            r = self.s.post(BASE + "/search/report/data/", data=q, timeout=60,
                            headers={"Referer": BASE + "/search/", "X-CSRFToken": tok}).json()
            total = r["recordsTotal"]
            for first, last, office, link, filed in r["data"]:
                href = re.search(r'href="([^"]+)"', link).group(1)
                title = re.sub(r"<[^>]+>", "", link).strip()
                out.append({"first": first.strip(), "last": last.strip(), "office": office.strip(), "title": title,
                            "filed": datetime.strptime(filed, "%m/%d/%Y").date().isoformat(),
                            "url": BASE + href, "uuid": href.rstrip("/").split("/")[-1],
                            "paper": "/paper/" in href, "amended": "amend" in title.lower()})
            start += 100
            time.sleep(0.5)
        return out

    def page(self, f):
        p = CACHE / "html" / f"{f['uuid']}.html"
        if not p.exists():
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(self._get(f["url"].replace(BASE, "")).text)
            time.sleep(0.4)
        return p


def _txt(cell):
    return re.sub(r"\s+", " ", htmlmod.unescape(re.sub(r"<[^>]+>", " ", cell))).strip()


def parse(html):
    """Rows from an electronic Senate PTR page."""
    m = re.search(r"<table[^>]*>.*?Transaction Date.*?</table>", html, re.S | re.I)
    if not m:
        return None
    rows = []
    for tr in re.findall(r"<tr[^>]*>(.*?)</tr>", m.group(0), re.S | re.I)[1:]:
        cells = [_txt(c) for c in re.findall(r"<td[^>]*>(.*?)</td>", tr, re.S | re.I)]
        if len(cells) < 8:
            continue
        n, d, owner, ticker, asset, atype, typ, amount = cells[:8]
        comment = cells[8] if len(cells) > 8 else ""
        rows.append(_clean(n, d, owner, ticker, asset, atype, typ, amount, comment))
    return rows


def _amount(text):
    nums = [int(x.replace(",", "")) for x in re.findall(r"\$([\d,]+)", text)]
    if "over" in text.lower() and nums:
        return nums[0] + 1 if nums[0] % 10 == 0 else nums[0], None
    if len(nums) >= 2:
        return nums[0], nums[1]
    if len(nums) == 1:
        return nums[0], nums[0]
    return None, None


def _clean(n, d, owner, ticker, asset, atype, typ, amount, comment):
    t = typ.lower()
    side = "Buy" if t.startswith("purchase") else "Sell" if t.startswith("sale") else "Exchange" if t.startswith("exchange") else typ
    kind = KIND.get(atype.lower(), "Other")
    name = re.sub(r"\s+(Option Type|Strike price|Expires|Rate/Coupon|Matures)\s*:.*$", "", asset, flags=re.I).strip()
    detail = asset[len(name):].strip() if kind in ("Option", "Bond") else ""
    name = re.sub(r"\s+-\s+(Common Stock|Ordinary Shares|Class [A-C] (Common )?(Stock|Shares)|Series [A-C] Common Stock).*$", "", name, flags=re.I).strip()
    tk = ticker.strip().upper()
    if not tk or tk == "--":
        # Some senators put the ticker in the asset name and leave the ticker box empty ("SMCI CALL", "NVDA").
        m = re.match(r"^([A-Z]{1,5})\s+(CALL|PUT)S?\b", name) or re.fullmatch(r"([A-Z]{1,5})", name)
        if m:
            tk = m.group(1)
            if m.re.pattern.startswith("^") and kind in ("Stock", "Other"):
                kind, detail = "Option", name[len(tk):].strip().lower()
    lo, hi = _amount(amount)
    try:
        traded = datetime.strptime(d, "%m/%d/%Y").date().isoformat()
    except ValueError:
        traded = None
    return {"row": int(n) if n.isdigit() else n, "owner": OWNER.get(owner.lower(), "Self"), "ticker": tk if tk and tk != "--" else None,
            "company": name, "asset_raw": asset, "code": atype, "asset": kind, "detail": detail,
            "type_raw": typ, "type": side, "partial": "partial" in t, "traded": traded,
            "amount_raw": amount, "amountLo": lo, "amountHi": hi, "description": comment if comment != "--" else "", "account": ""}
