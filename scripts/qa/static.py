#!/usr/bin/env python3
"""Checks on the built pages that need no browser: python3 scripts/qa/static.py
Internal links and #anchors, assets, JSON-LD, hreflang both ways, canonicals, titles and
descriptions (length, duplicates), sitemap, ids, alt text, leftovers. Exit 1 on any problem."""
import collections, html, json, pathlib, re, sys
from urllib.parse import urljoin, urlparse, unquote
ROOT = pathlib.Path(__file__).resolve().parents[2]
SITE = "https://help.gpen.com/"
pages = {SITE + str(p.relative_to(ROOT)).replace("index.html", ""): p.read_text()
         for p in ROOT.glob("**/index.html") if not {"src", "offline", ".git"} & set(p.relative_to(ROOT).parts)}
bad = []
def err(url, *what): bad.append(f"{url.replace(SITE, '/')}: {' '.join(map(str, what))}")
one = lambda rx, t: (re.search(rx, t) or [None, None])[1]
ids, alts, titles, descs = {}, {}, collections.defaultdict(list), collections.defaultdict(list)
for u, t in pages.items():
    body = re.sub(r"<script.*?</script>|<style.*?</style>", "", t, flags=re.S)
    all_ids = re.findall(r'\sid="([^"]+)"', body); ids[u] = set(all_ids)
    for i, n in collections.Counter(all_ids).items():
        if n > 1: err(u, "duplicate id", i)
for u, t in pages.items():
    body = re.sub(r"<script.*?</script>|<style.*?</style>", "", t, flags=re.S)
    title, desc = html.unescape(one(r"<title>(.*?)</title>", t) or ""), html.unescape(one(r'<meta name="description" content="([^"]*)"', t) or "")
    titles[title].append(u); descs[desc].append(u)
    if not 10 <= len(title) <= 75: err(u, "title length", len(title), title)
    if "/fr/" in f"/{u.lstrip('/')}" and re.search(r"[^\s\d][:;?!](\s|$)", title + " " + desc): err(u, "French needs a space before : ; ? !", title)
    if not 50 <= len(desc) <= 170: err(u, "description length", len(desc))
    if one(r'<link rel="canonical" href="([^"]+)"', t) != u: err(u, "canonical")
    alts[u] = dict(re.findall(r'<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"', t))
    if len(alts[u]) != 10: err(u, "hreflang count", len(alts[u]))
    if u not in alts[u].values(): err(u, "hreflang leaves itself out")
    menu = {h: urljoin(u, r) for r, h in re.findall(r'<a class="lang-opt[^"]*" href="([^"]+)" hreflang="([^"]+)"', body)}
    if menu != {h: a for h, a in alts[u].items() if h != "x-default"}: err(u, "language menu links don't match hreflang")
    if re.search(r"<summary[^>]*>\s*<h\d", body): err(u, "heading inside <summary>")
    if len(re.findall(r"<h1[\s>]", body)) != 1: err(u, "h1 count")
    if re.search(r"\{\{|\bundefined\b|—", re.sub(r"<[^>]+>", " ", body)): err(u, "leftover or em dash")
    for m in re.findall(r"<img\b[^>]*>", body):
        if " alt=" not in m: err(u, "img without alt", m[:80])
        if " width=" not in m: err(u, "img without size", m[:80])
    for block in re.findall(r'<script type="application/ld\+json">(.*?)</script>', t, re.S):
        try: s = json.dumps(json.loads(block))
        except ValueError as e: err(u, "JSON-LD", e); continue
        for a in re.findall(r'"url": "(https://help\.gpen\.com/[^"]*#[^"]+)"', s):
            p, _, h = a.partition("#")
            if p in ids and h not in ids[p]: err(u, "JSON-LD anchor missing", a)
    refs = re.findall(r'\s(?:href|src)="([^"]+)"', body) + [x.split()[0] for s in re.findall(r'\ssrcset="([^"]+)"', body) for x in s.split(", ")]
    for r in set(refs):
        a = urljoin(u, html.unescape(r)); q = urlparse(a)
        if not a.startswith(SITE): continue
        page = a.split("#")[0].split("?")[0]
        if page in pages:
            if q.fragment and unquote(q.fragment) not in ids[page]: err(u, "missing anchor", r)
        elif not (ROOT / unquote(q.path.lstrip("/"))).is_file(): err(u, "broken link", r)
# English pages show the template's own text: it must match the English the translations came from
norm = lambda s: re.sub(r"[\u00a0\u202f]", " ", s).replace("\u2011", "-").strip()
core = json.loads((ROOT / "i18n/_core.json").read_text())["EN"]
for u, t in pages.items():
    slug = u.replace(SITE, "").strip("/")
    if "/" in slug or len(slug) == 2: continue
    f = ROOT / f"i18n/{slug}.json"; d = json.loads(f.read_text())["EN"] if f.is_file() else {}
    en = {**core, **d.get("shell", d)}
    for tag, key, text in re.findall(r'<(\w+)[^>]*\sdata-i18n="([^"]+)"[^>]*>([^<]*)</\1>', t):
        if isinstance(en.get(key), str) and norm(html.unescape(text)) != norm(en[key]): err(u, "English text differs from i18n EN:", key, text[:50])
for u, a in alts.items():
    for h, v in a.items():
        if v not in alts: err(u, "hreflang to a page that isn't there", v)
        elif alts[v] != a: err(u, "hreflang not returned by", v)
for name, d in (("title", titles), ("description", descs)):
    for k, us in d.items():
        if len(us) > 1: err(us[0], f"same {name} on {len(us)} pages:", k[:60])
listed = set(re.findall(r"<loc>(.*?)</loc>", (ROOT / "sitemap.xml").read_text()))
for u in listed ^ set(pages): err(u, "in the sitemap or on disk, not both")
print(len(pages), "pages,", len(bad), "problems"); print("\n".join(bad[:60])); sys.exit(bool(bad))
