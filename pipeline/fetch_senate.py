"""Download the Senate PTR list and every electronic report page (2020 on) into data_cache/senate."""
import json
from pipeline import senate

if __name__ == "__main__":
    s = senate.Session()
    fs = s.filings()
    senate.CACHE.mkdir(parents=True, exist_ok=True)
    (senate.CACHE / "filings.json").write_text(json.dumps(fs))
    print("filings:", len(fs), "paper:", sum(f["paper"] for f in fs), "amendments:", sum(f["amended"] for f in fs), flush=True)
    for i, f in enumerate(fs):
        if not f["paper"]:
            s.page(f)
        if i % 100 == 0:
            print(i, flush=True)
    print("done")
