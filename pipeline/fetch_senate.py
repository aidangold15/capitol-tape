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
    # Originals filed before 2020 that a later amendment corrects (needed to match amendment rows).
    import re
    need = {(f["last"], f["first"], re.sub(r"\s*\(Amendment.*$", "", f["title"])) for f in fs if f["amended"]}
    old = [f for f in s.filings(since="01/01/2018 00:00:00") if f["filed"] < "2020-01-01"]
    refs = [f for f in old if (f["last"], f["first"], f["title"]) in need]
    for f in refs:
        if not f["paper"]:
            s.page(f)
    (senate.CACHE / "reference_originals.json").write_text(json.dumps(refs))
    print("pre-2020 originals referenced by amendments:", len(refs))
    print("done")
