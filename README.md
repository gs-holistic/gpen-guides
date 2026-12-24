# G Pen Product Guides

Mobile-first how-to guides for G Pen products. A customer scans a QR code on the
device or its packaging and lands on that product's guide: how to charge it, load
it, use it and keep it clean — in English, Spanish, German, Italian, French, Brazilian
Portuguese, Swedish, Polish and Danish (language switcher, top right).

A static site: the generated HTML is committed and GitHub Pages serves the repo
root as-is. Nothing builds on push.

## Hosting (GitHub Pages)

Settings → Pages → Source: **Deploy from a branch**, branch `main`, folder `/ (root)`.
`.nojekyll` is already in the repo so Pages serves every file untouched.

Live at <https://help.gpen.com/> (custom domain, since 2026-09-30). The old
<https://gs-holistic.github.io/gpen-guides/> address redirects there.

| Guide | Path |
|---|---|
| All guides (index) | `/` |
| G Pen Hydout | `/hydout/` |
| G Pen Dash II | `/dash-ii/` |
| G Pen 510 Original | `/510-original/` |
| G Pen Micro II | `/micro-ii/` |
| G Pen Melt | `/melt/` |
| G Pen Dash+ | `/dash-plus/` |
| G Pen Grinder | `/grinder/` |

Each guide also has a single-file copy at `/<product>/offline.html` (step and video
images inlined — for email, trade-show USB sticks, anywhere without a network). Its
links, the All-guides switcher pictures and the fonts point at the live site, so those
need a connection; the instructions themselves don't. QR codes should point at the
hosted `/<product>/` page.

**Product paths go inside printed QR codes, so treat them as permanent.** Once codes
ship on packaging a path can never move. The site is live at **help.gpen.com**; how it
is wired, for reference:

1. DNS (GoDaddy, gpen.com): CNAME record `help` → `gs-holistic.github.io`.
2. `BASE_URL = "https://help.gpen.com/"` in `build.py` (canonical links, share previews,
   sitemap and the offline copies all hang off it) and the `CNAME` file at the repo root.
3. Settings → Pages → Custom domain `help.gpen.com`, "Enforce HTTPS" on.

Every page is also published pre-translated at its own address: `/es/`, `/de/`, `/it/`,
`/fr/`, `/pt/`, `/sv/`, `/pl/`, `/da/` + the same path (help.gpen.com/es/hydout/). These are what search engines
index in each language (hreflang links tie the nine versions together); their language menu
goes to the matching address. The English pages, the ones the QR codes open, carry no
translations: a small script in their `<head>` sends a visitor whose language is another
(`?lang=` > saved choice > browser language) to that language's page before anything
paints, keeping any `?store=` and `#anchor`. Their language menu navigates too (to English
with `?lang=en`, so the choice holds where storage is blocked). Only the 404 page and the
offline copies still translate in place (`src/i18n-runtime.js`). No IP/geo detection.
A `?lang=es` link still works (es, de, it, fr, pt, sv, pl, da, en) and the choice sticks,
same as on the brand portal (assets.gpen.com).

Every visible string, attribute (`data-i18n-attr="aria-label:key"`, step photo alt text)
and description must exist in every language: the build lists anything missing and stops.

Search descriptions for the translated pages live in `i18n/_meta.json`; the build stops if
a page is missing one.

**Sitemap.** `/sitemap.xml` lists every guide in every language, each with `xhtml:link`
hreflang alternates. The G Pen stores read it twice a day to decide which product pages
get a guide link, so keep its address and the `/<slug>/`, `/<lang>/<slug>/` paths stable.
New guides must use the slugs the stores expect: elite-ii, micro-plus, hyer, connect, roam.

**Store region.** The static pages link to the US store. A visitor who arrives with
`?store=ca` / `?store=eu`, or straight from ca.gpen.com or eu.gpen.com, gets that store. For
Canada that switches every `https://gpen.com/...` link to the same path on
ca.gpen.com, Register to `/register/`, and adds `/fr` when the page is in French. EU links
work the same, with a language folder for de, es, fr, it, pl and pt. Order: `?store=` > the
store they came from > saved choice > US, and it sticks. No time-zone or IP guess. Stores are one config object,
`STORES` in `src/core/guide.js`; add an entry for another region. Phone and email are the
same for every store.

The stores are WooCommerce (since October 2026): product links are
`https://gpen.com/products/<product slug>`, collections `https://gpen.com/collections/<category slug>`.
The stores don't all sell everything, or under the same slug: an Upgrades card in
`src/accessories.json` takes `"ca"` or `"eu": "<that store's slug>"`, and `null` under `"us"`,
`"ca"` or `"eu"` hides the card for that store's visitors (not sold there, or sold out). A
`shop_button` in `build.py` takes a third item, `{"ca": "<US-style URL>", "eu": ...}`. Each store's catalog is open JSON, so check a slug with
`https://gpen.com/wp-json/wc/store/v1/products?slug=<slug>` (or `ca.gpen.com/...`).
Card pictures live in `src/upgrades/` (copied from the old Shopify CDN, which will go away);
the build makes a 320px WebP of each.

**Which G Pen do I have? (`/identify/`).** Every published guide's photo with three
"look for" cues, grouped by what goes in the device, plus tips for look-alikes (Dash II vs
Dash+, Hydout vs 510 Original, Hydout vs Micro II). Linked from the home page and the 404
page. Strings live in `i18n/identify.json` (cues are `id_<slug>_1..3`, tips are `ID_TIPS`
in `build.py`; a tip only appears when every device it names is published). The build
stops if a published guide has no cues or no group, so a newly published guide can't go live
without being identifiable. Older devices (`legacy` in `PRODUCTS`) are listed under each group's "Legacy products"
heading even while their guide is hidden; until it's published their button is "Get help from
support" and their photos are written to `identify/img/`. Every card has an anchor, so support
can send a direct link: `help.gpen.com/identify/#elite-ii`.

**Style: no em dashes** in any copy, title, description or translation, and no spaced
en dash used the same way (German and Scandinavian typography); use a colon, comma or new
sentence. Number ranges (200°F – 430°F, 0–20 %) keep their en dash. Code comments may keep
dashes.

**Link previews.** Each page's `og:image` is a 1200x630 card from `src/share/<slug>.jpg`
(home.jpg for the home, identify and 404 pages), published to `/core/share/`. Rebuild them
with `python3 scripts/make_share_cards.py [slug ...]` (headless Chrome, the site's fonts and
wordmark) after adding a product or changing its photo. They carry no translated words, so
one card serves all nine languages.

**Links for support.** Any page section or item can be linked directly, in any language:
`/micro-ii/#step-2` (a step), `/micro-ii/#faq-3` (one answer, opened), `/micro-ii/#help`
(the question list, opened), `#videos`, `#upgrade`, `#specs`, `/identify/#elite-ii`.
Steps and answers are numbered in page order, so reordering FAQ items changes their numbers.

**Support footer.** Every page ends with the "Talk to our team" band
(`sections/partials/support-footer.html`, strings `cs_*` in `i18n/_core.json`, styles in
`src/core/core.css`), in the same voice as assets.gpen.com, with the support hours.

**Build safety.** A guide is rendered completely (English, offline copy, every language,
images in a staging folder) before anything on disk is replaced; if anything fails, its
live pages stay as they were, and the sitemap, robots.txt and llms files are not
regenerated, so the stores never read a sitemap listing pages that didn't build.

## How it's built

```
content/<product>.json       steps, specs, FAQ, videos for each guide
src/accessories.json         Upgrades cards (all products)
src/images/                  guide images (steps, attachments, video stills)
src/<product>.template.html  page shell: CSS, header/nav, section wrappers (no scripts; see src/core)
src/*-card.png, src/hero.png  index / switcher thumbnails (hero.png is the Hydout card)
sections/                    renderer: content JSON -> HTML
  render.py                    partials/ fragments, translations, text polish
  schema.py / normalize.py     content validation + cleanup (mints IDs for new items)
i18n/<product>.json          translation cache, one entry per string (stable IDs)
i18n/_core.json              strings shared by every page (categories, index, 404)
src/core/                    G Pen Core — the shared layer, see below
build.py                     renders everything into the served pages
serve.py                     local preview on :8811

index.html, 404.html, <product>/, core/,
sitemap.xml, robots.txt      generated — never edit by hand
```

Copy lives in `content/*.json`; layout lives in the template shells. `PRODUCTS` in
`build.py` lists every guide (name, category, card image, Upgrades button).

```bash
python3 build.py        # validates content, renders every guide, exits 1 on bad content
python3 serve.py        # then open http://localhost:8811
```

## G Pen Core (`src/core/`)

The shared layer every page gets, and the piece meant to be reused across the G Pen
sites (gpen.com, assets.gpen.com, training.gpen.com):

```
src/core/core.css     shared rules + fixes; inlined AFTER each template's own <style>, so it wins ties
src/core/guide.js     page behavior: sticky header, section spy, language menu, All-guides
                      sheet, video player (focus handling, Escape, scroll lock)
src/i18n-runtime.js   applies the visitor's language (?lang= > saved choice > browser)
src/core/fonts.css    self-hosted Kanit + Lato (woff2 in src/core/fonts/, published to /core/)
src/core/favicon.svg, apple-touch-icon.png
i18n/_core.json       shared translations
```

The per-product templates still carry their own copy of the page CSS (they drifted apart
over time; core.css papers over the differences). The next consolidation step is one
shared template shell with the per-product strings moved into content JSON.

Images: `build.py` writes WebP renditions next to each image (`<name>-300.webp`,
`-450.webp`, …) with `srcset`/`sizes` and `width`/`height`, cached in `.cache/` by
content hash. Output is deterministic: rebuilding an unchanged tree changes no file (except the
© year on January 1). The build also writes freshly minted IDs back into `content/*.json`.

## Editing content

Edit `content/<product>.json` (steps, specs, FAQ, videos) or `src/accessories.json`
(Upgrades cards) directly. Text fields support `**bold**`. Cards show no price: it
would go stale, and each store has its own.

**After any content change:**

```bash
python3 build.py                        # re-render (also mints IDs for new items)
python3 scripts/gen_i18n.py <product>   # translate only the strings that changed
python3 build.py                        # pick up the new translations
```

The first build stops and lists the strings whose English changed. That's expected: it won't
publish new English beside old translations. It passes again once all 8 are updated, by the
script or by hand in `i18n/<product>.json` (update the EN block there too).

**Before publishing**, check the built pages:

```bash
python3 scripts/qa/static.py            # links, anchors, hreflang, structured data (1 second)
node scripts/qa/behavior.mjs            # clicks through it like a customer (needs Chrome)
node scripts/qa/sweep.mjs --shard 0/3   # layout at 5 widths; run shards 0/3, 1/3 and 2/3
```

`gen_i18n.py` needs the `claude` CLI signed in (it translates via Claude). It only
sends strings whose English changed, keyed by each item's stable ID, so editing or
reordering one bullet re-translates just that bullet. Each language uses one glossary
across all products (e.g. PT "bocal" for mouthpiece, FR "Boutique" for Upgrades, DE
"Aufladen" = charge vs "Befüllen" = load); keep new strings consistent with the existing
ones rather than re-translating a term differently.

## Adding a product

If a product's content has a section (attachments, videos…) that its template has no
placeholder for, `build.py` stops with an error instead of silently dropping it.


1. Copy an existing shell to `src/<product>.template.html` — e.g.
   `src/melt.template.html`, or `src/grinder.template.html` for a guide without
   videos — and change the title, meta description, bar name, product name and
   Upgrades subtitle.
2. Add the product to `PRODUCTS` in `build.py`.
3. Create `content/<product>.json` (copy one and edit), add its step images to
   `src/images/` and its card image to `src/`, and its Upgrades cards to
   `src/accessories.json`.
4. `python3 build.py`, `python3 scripts/gen_i18n.py <product>`, `python3 build.py`,
   check it locally, commit.

Step images are 900×900 squares cropped to a circle by CSS;
`scripts/compose_step.py` turns a product render or photo into one.

## Legacy products

Elite II, Micro+, Hyer, Connect and Roam are `"legacy": True` in `PRODUCTS`: published, listed in
the home page's "Legacy products" fold and under each group's "Legacy products" heading on
/identify/. Their facts were confirmed by the team on 2026-10-01 (every warranty is at most
2 years; Elite II has + / − buttons, no session countdown, vibrates twice). The Micro+ and
Hyer specs still show the package's size and weight, labeled as such, because the "device"
figures the team sent matched the package exactly.

The Roam guide (2026-10-01) was written from the Jan 2023 instruction insert
(manual: 600-800°F; gpen.com's product page says 400-800°F+, flagged for review), with step
photos composed from the gpen.com product images, SKU/UPC/parts from the store. No videos.
A product flagged hidden keeps its source (template, content, translations, images) but
isn't built, listed or linked; to publish one, set `hidden` to `False` and run `build.py`.

## Where the content comes from

Product copy, specs, SKU/UPC and manual PDFs come from the brand asset portal
(<https://assets.gpen.com>, whose `assets/data/*.js` files hold the full data) and
the print manuals on the Grenco drive (`GPEN/Packaging/<product>/Manual/`). The
Register button goes to `gpen.com/pages/register`, or to the Canada or EU store's page
(see "Store region" above).

The Grinder has no print manual; its guide was written from its one-sheet, box
and store listing.

## Publishing

Nothing builds on push: run the three commands above, commit (including the
regenerated pages), and push to `main`. GitHub Pages republishes within a minute
or two.

## One-time migration scripts

`scripts/extract_content.py`, `apply_content_tokens.py`, `migrate_i18n_cache.py`
and `verify_migration.py` converted the original hand-written HTML guides into
`content/*.json`. They're kept for reference; day-to-day work doesn't need them.
