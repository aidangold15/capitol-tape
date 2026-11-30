"""Download the House PTR index and PDFs for 2020 onward into data_cache/ (gitignored)."""
import sys
from datetime import date
from pipeline import house

if __name__ == "__main__":
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 2020
    n = missing = 0
    for y in range(first, date.today().year + 1):
        rows = house.index(y)
        for r in rows:
            if r["paper"]:
                continue
            if house.pdf_path(r) is None:
                missing += 1
            n += 1
        print(y, len(rows), "filings", flush=True)
    print("electronic PDFs:", n, "missing:", missing)
