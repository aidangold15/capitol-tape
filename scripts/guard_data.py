"""Safety check before publishing: refuse a broken or noticeably smaller data set.

Compares the freshly built docs/data with what's currently published (the last commit).
Exits 1 (so the workflow skips publishing and opens an issue) if:
  - a required file is missing or isn't valid JSON, or the data is empty
  - trades drop by more than 2% (or 500), members by more than 5, or a chamber disappears
Filings get amended and corrected, so small drops are normal; big ones mean something broke.
"""
import json
import subprocess
import sys
from pathlib import Path

REQUIRED = ["meta.json", "members.json", "recent.json", "tickers.json"]


def published(path):
    try:
        return json.loads(subprocess.run(["git", "show", f"HEAD:docs/data/{path}"], capture_output=True, check=True, text=True).stdout)
    except (subprocess.CalledProcessError, json.JSONDecodeError):
        return None


def main():
    problems = []
    for f in REQUIRED:
        try:
            json.loads(Path("docs/data", f).read_text())
        except (OSError, json.JSONDecodeError) as e:
            problems.append(f"docs/data/{f} is missing or not valid JSON ({e.__class__.__name__})")
    if problems:
        return report(problems)
    new, old = json.loads(Path("docs/data/meta.json").read_text()), published("meta.json")
    if new.get("trades", 0) < 1000 or new.get("members", 0) < 50:
        problems.append(f"new data looks empty: {new.get('trades')} trades, {new.get('members')} members")
    if old:
        drop = old["trades"] - new["trades"]
        if drop > max(500, old["trades"] * 0.02):
            problems.append(f"trades dropped from {old['trades']:,} to {new['trades']:,} ({drop:,} fewer)")
        if old["members"] - new["members"] > 5:
            problems.append(f"members dropped from {old['members']} to {new['members']}")
        gone = set(old.get("chambers", [])) - set(new.get("chambers", []))
        if gone:
            problems.append(f"chamber missing from new data: {', '.join(sorted(gone))}")
        print(f"published: {old['trades']:,} trades, {old['members']} members -> new: {new['trades']:,} trades, {new['members']} members")
    return report(problems)


def report(problems):
    if problems:
        Path("guard_problems.txt").write_text("\n".join(f"- {p}" for p in problems))
        print("NOT PUBLISHING:\n" + "\n".join(problems))
        return 1
    print("Data check passed.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
