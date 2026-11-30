"""Spot-check Senate trades against the original report pages.

1. Picks N trades at random, spread across years (fixed seed).
2. Opens each original page in a real browser (Playwright), reads that table row from what the
   browser displays (independent of our parser), compares date/owner/ticker/type/amount,
   and screenshots the row.
3. Builds contact sheets: the original row with our parsed values printed above it.
"""
import json
import random
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path("data_cache/senate/spotcheck")
JS = Path(__file__).with_name("spotcheck_senate_shots.js")


def main(n=50, seed=20261130):
    trades = json.loads(Path("data_cache/senate/trades.json").read_text())
    members = json.loads(Path("data_cache/senate/members.json").read_text())
    rnd = random.Random(seed)
    years = sorted({t["year"] for t in trades})
    per = -(-n // len(years))
    sample = []
    for y in years:
        pool = [t for t in trades if t["year"] == y]
        sample += rnd.sample(pool, min(per, len(pool)))
    sample = sample[:n]
    OUT.mkdir(parents=True, exist_ok=True)
    items = [{"id": t["id"], "row": t["row"], "file": str(Path(f"data_cache/senate/html/{t['docId']}.html").resolve()),
              "png": str((OUT / f"{t['id']}.png").resolve())} for t in sample]
    (OUT / "items.json").write_text(json.dumps(items))
    subprocess.run(["node", str(JS), str(OUT / "items.json"), str(OUT / "dom.json")], check=True)
    dom = {r["id"]: r["cells"] for r in json.loads((OUT / "dom.json").read_text())}
    from pipeline.senate import _clean
    rows, tiles = [], []
    try:
        font = ImageFont.truetype("DejaVuSans.ttf", 15)
    except OSError:
        font = ImageFont.load_default()
    money = lambda v: f"${v:,}" if v is not None else "over"
    for i, t in enumerate(sample, 1):
        c = dom.get(t["id"])
        bad = ["row not found"]
        if c:
            ind = _clean(*c[:8], c[8] if len(c) > 8 else "")  # same field mapping, from the browser's text
            fields = ["traded", "owner", "ticker", "type", "partial", "amountLo", "amountHi", "asset"]
            bad = [f for f in fields if ind[f] != t[f]]
        m = members[t["member"]]
        rows.append({"n": i, "id": t["id"], "member": m["name"], "auto": not bad, "failed": bad, "url": t["url"]})
        png = OUT / f"{t['id']}.png"
        im = Image.open(png).convert("RGB") if png.exists() else Image.new("RGB", (900, 30), (255, 255, 255))
        lab = Image.new("RGB", (max(im.width, 900), 44), (255, 248, 220))
        d = ImageDraw.Draw(lab)
        d.text((8, 4), f"#{i}  {m['name']} · filed {t['disclosed']} · row {t['row']}", fill=(0, 0, 0), font=font)
        d.text((8, 23), f"PARSED: {t['traded']} | {t['owner']} | {t['ticker']} | {t['company'][:34]} | {t['asset']} | "
                        f"{t['type']}{' (partial)' if t['partial'] else ''} | {money(t['amountLo'])}–{money(t['amountHi'])}",
               fill=(150, 0, 0), font=font)
        tile = Image.new("RGB", (lab.width, im.height + 50), (90, 90, 90))
        tile.paste(lab, (0, 0))
        tile.paste(im, (0, 46))
        tiles.append(tile)
    for s in range(0, len(tiles), 10):
        g = tiles[s:s + 10]
        sheet = Image.new("RGB", (max(x.width for x in g), sum(x.height for x in g)), (60, 60, 60))
        y = 0
        for x in g:
            sheet.paste(x, (0, y))
            y += x.height
        sheet.save(OUT / f"sheet{s // 10 + 1}.png")
    (OUT / "results.json").write_text(json.dumps(rows, indent=1))
    print(f"automatic check: {sum(r['auto'] for r in rows)}/{len(rows)} passed")
    for r in rows:
        if not r["auto"]:
            print("  FAILED", r["n"], r["id"], r["failed"])


if __name__ == "__main__":
    main(int(sys.argv[1]) if len(sys.argv) > 1 else 50)
