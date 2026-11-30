"""Spot-check parsed House trades against the original PDFs.

1. Picks N trades at random (spread across years, fixed seed so it's repeatable).
2. Automatic check with a different PDF reader (pypdf): the trade date, ticker and amount must
   all appear on that page of the original filing, and the filer name must match the member.
3. Crops each trade's row out of the original PDF into contact sheets, with our parsed values
   printed underneath, so a person can compare them by eye.
"""
import json
import random
import re
import sys
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfReader
import pdfplumber

from pipeline import house

OUT = Path("data_cache/house/spotcheck")


def mdy(iso):
    y, m, d = iso.split("-")
    return f"{m}/{d}/{y}"


def money(n):
    return f"${n:,}" if n is not None else "?"


def main(n=50, seed=20261130):
    trades = json.loads(Path("data_cache/house/trades.json").read_text())
    members = json.loads(Path("data_cache/house/members.json").read_text())
    rnd = random.Random(seed)
    years = sorted({t["year"] for t in trades})
    sample, per = [], -(-n // len(years))
    for y in years:
        pool = [t for t in trades if t["year"] == y]
        sample += rnd.sample(pool, min(per, len(pool)))
    sample = sample[:n]
    OUT.mkdir(parents=True, exist_ok=True)
    rows, crops = [], []
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 15)
    except OSError:
        font = ImageFont.load_default()
    for i, t in enumerate(sample, 1):
        p = Path(f"data_cache/house/pdf/{t['year']}/{t['docId']}.pdf")
        reader = PdfReader(p)
        text = " ".join((pg.extract_text() or "") for pg in reader.pages)   # whole filing (rows can wrap pages)
        flat = re.sub(r"\s+", "", text).lower()                           # ignore line breaks; older filings garble capitals
        full = reader.pages[0].extract_text() or ""
        m = members[t["member"]]
        last = [w for w in re.sub(r"[.,]", " ", m["name"]).split() if w.lower() not in ("jr", "sr", "ii", "iii", "iv")][-1]
        checks = {
            "date": mdy(t["traded"]) in text or mdy(t["traded"]).lstrip("0").replace("/0", "/") in text,
            "ticker": (f"({t['ticker'].lower()})" in flat) if t["ticker"] else True,
            "amount": money(t["amountLo"]).lower() in flat,
            "member": last.lower() in full.lower(),
        }
        rows.append({"n": i, "id": t["id"], "member": m["name"], "filed": t["disclosed"], "ticker": t["ticker"], "company": t["company"],
                     "type": t["type"], "owner": t["owner"], "traded": t["traded"], "amount": f"{money(t['amountLo'])}–{money(t['amountHi'])}",
                     "days": t.get("days"), "auto": all(checks.values()), "failed": [k for k, v in checks.items() if not v], "url": t["url"]})
        with pdfplumber.open(p) as pdf:
            pg = pdf.pages[t["page"]]
            top = max(0, t["top"] - 6)
            box = (0, top, pg.width, min(pg.height, top + 46))
            im = pg.crop(box).to_image(resolution=110).original.convert("RGB")
        lab = Image.new("RGB", (im.width, 44), (255, 248, 220))
        d = ImageDraw.Draw(lab)
        d.text((8, 4), f"#{i}  {m['name']} · filed {t['disclosed']} · {t['id']}", fill=(0, 0, 0), font=font)
        d.text((8, 23), f"PARSED: owner={t['owner']} | ticker={t['ticker']} | {t['company'][:40]} | {t['type']} | traded {mdy(t['traded'])} | {money(t['amountLo'])}–{money(t['amountHi'])}", fill=(150, 0, 0), font=font)
        tile = Image.new("RGB", (im.width, im.height + lab.height + 6), (90, 90, 90))
        tile.paste(lab, (0, 0)); tile.paste(im, (0, lab.height))
        crops.append(tile)
    for s in range(0, len(crops), 10):
        group = crops[s:s + 10]
        W = max(c.width for c in group); H = sum(c.height for c in group)
        sheet = Image.new("RGB", (W, H), (60, 60, 60)); y = 0
        for c in group:
            sheet.paste(c, (0, y)); y += c.height
        sheet.save(OUT / f"sheet{s // 10 + 1}.png")
    (OUT / "results.json").write_text(json.dumps(rows, indent=1))
    ok = sum(r["auto"] for r in rows)
    print(f"automatic check: {ok}/{len(rows)} passed")
    for r in rows:
        if not r["auto"]:
            print("  FAILED", r["n"], r["id"], r["failed"], r["ticker"], r["traded"], r["amount"])


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 50)
