#!/usr/bin/env python3
"""Move files the in-app browser downloaded into the Quanta library.

The browser saves downloads into the session's working directory under the
server's filename (possibly "name (1).pdf" if one already exists). This waits
for each expected file to finish, then moves it to <root>/<course>/<category>/.

Usage:
  collect.py --from DIR --since EPOCH --root ~/Quanta \
      --item "EEE G513|Lectures|EEE G513 Lec 1.pdf" --item ...
Prints one JSON line per item: {"file":..., "saved":... } or {"file":..., "error":...}
"""
import argparse, json, os, re, shutil, time

ap = argparse.ArgumentParser()
ap.add_argument("--from", dest="src", required=True)
ap.add_argument("--since", type=float, required=True, help="epoch seconds before the clicks")
ap.add_argument("--root", default="~/Quanta")
ap.add_argument("--timeout", type=float, default=120)
ap.add_argument("--item", action="append", default=[], help="course|category|filename")
a = ap.parse_args()

src = os.path.abspath(os.path.expanduser(a.src))
root = os.path.abspath(os.path.expanduser(a.root))
BAD = re.compile(r'[<>:"/\\|?*\x00-\x1f]')


def clean(s):
    return BAD.sub("_", s).strip(" .") or "_"


def candidates(name):
    stem, ext = os.path.splitext(name)
    pat = re.compile(r"^" + re.escape(stem) + r"( \(\d+\))?" + re.escape(ext) + r"$")
    out = []
    for f in os.listdir(src):
        p = os.path.join(src, f)
        if pat.match(f) and os.path.isfile(p) and os.path.getmtime(p) >= a.since - 2:
            out.append(p)
    return sorted(out, key=os.path.getmtime)


def unique(dest):
    if not os.path.exists(dest):
        return dest
    stem, ext = os.path.splitext(dest)
    n = 2
    while os.path.exists(f"{stem} ({n}){ext}"):
        n += 1
    return f"{stem} ({n}){ext}"


def same(a_, b_):
    return os.path.getsize(a_) == os.path.getsize(b_) and open(a_, "rb").read() == open(b_, "rb").read()


items = []
for it in a.item:
    course, cat, name = it.split("|", 2)
    items.append((clean(course), clean(cat), name))

claimed = set()
deadline = time.time() + a.timeout
pending = list(items)
while pending and time.time() < deadline:
    still = []
    for course, cat, name in pending:
        found = [p for p in candidates(name) if p not in claimed]
        # ready = exists, no in-progress sibling, size stable for ~1s
        ready = None
        for p in found:
            if any(os.path.exists(p + s) for s in (".crdownload", ".part", ".download")):
                continue
            s1 = os.path.getsize(p); time.sleep(0.8)
            if s1 > 0 and s1 == os.path.getsize(p):
                ready = p
                break
        if not ready:
            still.append((course, cat, name)); continue
        claimed.add(ready)
        dest_dir = os.path.join(root, course, cat)
        os.makedirs(dest_dir, exist_ok=True)
        dest = os.path.join(dest_dir, clean(name))
        if os.path.exists(dest) and same(ready, dest):
            os.remove(ready)
            print(json.dumps({"file": name, "saved": dest, "note": "already had it"}), flush=True)
            continue
        dest = unique(dest)
        shutil.move(ready, dest)
        print(json.dumps({"file": name, "saved": dest}), flush=True)
    pending = still
    if pending:
        time.sleep(1)

for course, cat, name in pending:
    print(json.dumps({"file": name, "error": "not downloaded within timeout", "course": course, "category": cat}), flush=True)
