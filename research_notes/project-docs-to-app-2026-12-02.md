# Project documents → app data (2026-12-02)

Audit of the claude.ai project files against `public/*.json`, done before clearing project knowledge.

## Already in the app before today
| Project file | App file |
|---|---|
| APRIL 2026 – Product Information Guide | style-index-2026.json, glossary-2026.json |
| April 2026 Upholstery Pricebook | pricebook-check-2026.json, style-index (select covers, bands) |
| April 2026 Fabric & Leather List | fabric-cover-program-a26.json |
| Product Knowledge Library June 2026, Product Knowledge One Pagers, Platinum Lifts | mechanism-guide-2026.json, glossary-2026.json |
| Wall / Gliding / Rocking Recliner Resource Guides | mechanism-guide-2026.json (006/P06, specialty recliners, support topics) |
| Designer's Choice 2026 parts | designers-choice-catalog-2026.json |
| Summer/Fall 2025 Stationary / Recliner / Motion catalogs | catalog-2025-reference.json |
| Motion catalog 2026 page images | motion-catalog-2026.json (Summer/Fall 2026 edition) |
| Winter/Spring 2026 Stationary, Recliner Part 2 | superseded by the Summer/Fall 2026 catalogs already in the app |
| 02 Fabric Manual, 03 Leather Manual (scans) | same lists as fabric-cover-program-a26.json (A26 xlsx is the cleaner source) |

## Added today
- `public/training-library-2026.json` (Support → Training library): Recliner Quiz greet SOP, genuine-recliner features and Summit Series, motion one-pagers (glider, Reclina-Way, La-Z-Time, duo), frame materials, bucket seat constructions, leather selling and tiers, leather/faux-leather ordering, fabric technologies (iClean warranty, claims and cleaning, Conserve, antimicrobial, bleach cleanable, GREENGUARD), Complements, H2/Nordic container-direct chairs (codes only, no prices), International Collection (Canada) S/F 2025.
- `public/rdc-lineup-a26.json` (Support → Real RMS lines), built by `scripts/build-rdc-lineup.py` from `data/source/a26-rdc-lineup.txt` (dump of A26 RDC Lineup.xlsx). US stocking program; codes only.

## Not carried over
- Prices from the H2 retails sheet (the app is not a pricing system).
- The GREENGUARD FAQ page in the 06 binder that cites Reddit as a source.
- Scanned price-book pages in the 04 binder (the price book itself is in the project and already parsed).
- A25 Fabric Trends and October 2025 Fabric & Leather List (removed by Nathan; superseded).
