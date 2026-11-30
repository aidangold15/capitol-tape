"""Match disclosure filers to official member records (unitedstates/congress-legislators, public domain).

Gives each filer a bioguide ID (used for the photo), party, state/district, years served and committees.
"""
import json
import re
import unicodedata
from pathlib import Path

import requests

BASE = "https://unitedstates.github.io/congress-legislators"
CACHE = Path("data_cache/legislators")
PARTY = {"Democrat": "D", "Republican": "R", "Independent": "I", "Libertarian": "L"}


def _load(name):
    p = CACHE / f"{name}.json"
    if not p.exists():
        p.parent.mkdir(parents=True, exist_ok=True)
        r = requests.get(f"{BASE}/{name}.json", timeout=120)
        r.raise_for_status()
        p.write_bytes(r.content)
    return json.loads(p.read_text())


def norm(s):
    s = unicodedata.normalize("NFKD", s or "").encode("ascii", "ignore").decode().lower()
    s = re.sub(r"\b(hon|dr|mr|mrs|ms|jr|sr|ii|iii|iv)\b\.?", " ", s)
    return re.sub(r"[^a-z ]+", " ", s).split()


class Directory:
    def __init__(self):
        cur, hist = _load("legislators-current"), _load("legislators-historical")
        self.current = {p["id"]["bioguide"] for p in cur}
        # Only people who served from 2019 on matter here.
        self.people = [p for p in cur + hist if any(t["end"] >= "2019-01-01" for t in p["terms"])]
        self.by_id = {p["id"]["bioguide"]: p for p in self.people}
        self._committees()

    def _committees(self):
        names = {}
        for c in _load("committees-current"):
            names[c["thomas_id"]] = c["name"].replace("House Committee on ", "").replace("Senate Committee on ", "")
            for s in c.get("subcommittees", []):
                names[c["thomas_id"] + s["thomas_id"]] = s["name"]
        self.committees = {}
        for cid, roster in _load("committee-membership-current").items():
            for m in roster:
                self.committees.setdefault(m["bioguide"], []).append(cid)
        self.committee_names = names

    def match_house(self, last, first, state_dst, on_date):
        """Find the representative for a House filing. Returns (bioguide or None, how)."""
        st, dist = state_dst[:2].upper(), state_dst[2:]
        dist = 0 if dist in ("AL", "00", "") else int(dist) if dist.isdigit() else None
        last_n, first_n = norm(last), norm(first)
        cands = []
        for p in self.people:
            for t in p["terms"]:
                if t["type"] != "rep" or t["state"] != st:
                    continue
                if not (t["start"] <= on_date <= _plus(t["end"], 400)):  # final reports can come months after leaving
                    continue
                cands.append((p, t))
        def name_ok(p):
            ln = norm(p["name"]["last"])
            return bool(ln) and (ln == last_n or set(ln) <= set(last_n) or set(last_n) <= set(ln))
        exact = [(p, t) for p, t in cands if name_ok(p) and (dist is None or t.get("district") == dist)]
        if len({p["id"]["bioguide"] for p, _ in exact}) == 1:
            return exact[0][0]["id"]["bioguide"], "name+district"
        named = {p["id"]["bioguide"] for p, _ in cands if name_ok(p)}
        if len(named) == 1:
            return named.pop(), "name+state"
        seat = {p["id"]["bioguide"] for p, t in cands if dist is not None and t.get("district") == dist}
        if len(seat) == 1 and first_n and norm(self.by_id[next(iter(seat))]["name"]["first"])[:1] == first_n[:1]:
            return seat.pop(), "district+first-initial"
        return None, f"no match ({len(cands)} reps in {st} then)"

    def match_senate(self, last, first, office, on_date):
        """Find the senator for a Senate filing (the office field reads like "Cruz, Ted (Senator)")."""
        o_last = office.split(",")[0] if "," in office else last
        names = {tuple(norm(last)), tuple(norm(o_last))}
        cands = {}
        for p in self.people:
            for t in p["terms"]:
                if t["type"] == "sen" and t["start"] <= on_date <= _plus(t["end"], 400):
                    cands[p["id"]["bioguide"]] = p
        hits = []
        for bio, p in cands.items():
            ln = tuple(norm(p["name"]["last"]))
            if any(ln and (ln == n or set(ln) <= set(n) or set(n) <= set(ln)) for n in names if n):
                hits.append(bio)
        if len(hits) == 1:
            return hits[0], "name"
        if len(hits) > 1:
            fn = norm(first)[:1] + norm(office.split(",")[1] if "," in office else "")[:1]
            narrowed = [b for b in hits if any(norm(self.by_id[b]["name"].get(k, ""))[:1] and norm(self.by_id[b]["name"].get(k, ""))[0] in fn for k in ("first", "nickname"))]
            if len(narrowed) == 1:
                return narrowed[0], "name+first"
        return None, f"no match ({len(hits)} senators named {last})"

    def short_name(self, bio):
        """Everyday name for display: nickname or first name + last name (+ Jr./III), e.g. "Chuck Fleischmann"."""
        n = self.by_id[bio]["name"]
        out = f"{n.get('nickname') or n['first']} {n['last']}"
        return out + (f" {n['suffix']}" if n.get("suffix") else "")

    def record(self, bio):
        p = self.by_id[bio]
        terms = [t for t in p["terms"] if t["type"] in ("rep", "sen")]
        last_t = terms[-1]
        n = p["name"]
        house_terms = [t for t in terms if t["type"] == "rep"]
        cur = bio in self.current
        comm = []
        for cid in self.committees.get(bio, []) if cur else []:
            if len(cid) == 4 and cid in self.committee_names:
                subs = [self.committee_names[s] for s in self.committees.get(bio, []) if len(s) > 4 and s.startswith(cid) and s in self.committee_names]
                comm.append({"name": self.committee_names[cid], "subs": subs[:2]})
        return {
            "id": bio,
            "name": self.short_name(bio),
            "officialName": n.get("official_full"),
            "chamber": "House" if last_t["type"] == "rep" else "Senate",
            "party": PARTY.get(last_t.get("party"), "I"),
            "state": last_t["state"],
            "district": last_t.get("district"),
            "since": int(terms[0]["start"][:4]),
            "until": None if cur else int(last_t["end"][:4]),
            "houseSince": int(house_terms[0]["start"][:4]) if house_terms else None,
            "appointed": last_t["start"] if last_t.get("how") == "appointment" else None,
            "termEnd": last_t["end"],
            "nickname": n.get("nickname"), "first": n.get("first"),
            "committees": comm,
            "photo": f"https://unitedstates.github.io/images/congress/225x275/{bio}.jpg",
        }


def _plus(d, days):
    from datetime import date, timedelta
    return (date.fromisoformat(d) + timedelta(days=days)).isoformat()
