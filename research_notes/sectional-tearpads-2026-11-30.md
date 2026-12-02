# Sectional tear pads from la-z-boy.com (checked 2026-11-30)

The PDFs were read through Firecrawl. They could not be saved as files, because the workspace's network blocks
la-z-boy.com. Each link opens the current tear pad.

| Model | Tear pad |
| --- | --- |
| 811 Acadia | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-acadia.pdf |
| 812 Armitage | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-armitage.pdf |
| 665 Alani | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-alani.pdf |
| 769 Ava | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-ava.pdf |
| 638 Charlie | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-charlie.pdf |
| 494 Collins | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-collins.pdf |
| 521 James | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-james.pdf |
| 759 Maddox | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-maddox.pdf |
| 694 Meyer | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-meyer.pdf |
| 800 Palmer | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-palmer.pdf |
| 663 Paxton | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-paxton.pdf |
| 632 Tahoe | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-tahoe.pdf |
| 724 Trouper | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-trouper.pdf |
| 603 Wilmette | https://content.la-z-boy.com/productassets/productconfigurations/tearpads/tearpad-wilmette.pdf |

## Coverage
- All 14 modular sectionals on la-z-boy.com are in the Sectional Studio. Lakewood (942) and Cuyahoga (958) are also in
  the app, but they are not on the site or in the April 2026 Product Information Guide.
- The Canadian April 2026 guide has no true sectional families that the app is missing. Its other models with consoles
  or chaises are reclining sofa/loveseat groups, not modular sectionals.
- The older tear pads that still turn up online (Devon, Dillon, Bexley, Edie, Reese, the Colby duo sectional) are for
  models that are not in the April 2026 guide, so they were not added.

## Corner sizes checked against the tear pad arrangements
The run of a corner along each wall is half the guide's Wall Space figure. The tear pad's overall sizes confirm it:
Trouper 46 (44A 30 + SC4 14.5 + 46 = 90.5), Acadia 50 (8M0 35 + 8AU 44.5 + 50 = 129.5), Armitage 50, Maddox 46,
James 44, Meyer 60C 49 and 6CC 39, Paxton 6CC 42, Collins 60C 49.

## Where the web tear pad and the April 2026 guide disagree
Nathan's decision (2026-11-30): the tear pads are the source of truth for sectional sizes. The app now uses the tear pad
figures below in the builder (`catalog_data-v2.json`) and the Product Index (`style-index-2026.json`). Those figures are
kept in `data/source/tearpads-web-2026.json`. Ava's corner wall space is now 88" (a 44" run along each wall), and
Armitage 8M0 is 42" high, as its tear pad says.
- Ava 44D/44E loveseat width: tear pad 57", guide 54.5". The Ava 44C corner: tear pad 39" deep, and its arrangements imply
  88" of wall space; the guide says 41" deep with 91" of wall space. The guide's figure draws the corner 1.5" longer
  on each wall.
- Alani 60L/60R chaise depth: tear pad 64", guide 66".
- James SC4 console depth: tear pad 37.5", guide 38.5". James 44C depth: tear pad 39", guide 39.5".
- Wilmette height: tear pad 37", guide 34".

## Visual check of the tear pad drawings (2026-12-02)
The 14 PDFs were uploaded to the project and every page was compared with the builder's drawings and presets.
- Fixed: rounded corners (44C on Trouper/Ava/James/Maddox/Palmer, 60C on Collins/Meyer/Charlie, 8C0 on Acadia/Armitage)
  have a quarter-circle back centred on the inner corner and a small chamfer at the seat front. The builder had drawn a
  square back with a bowed front. Square corners (6CC) keep the square back. All corners now show one seat cushion,
  as the tear pad photos do.
- Fixed: Acadia and Armitage now offer the straight sofa (8BU + 8M0 + 8AU, 124") and the middle-seat L; their armless
  pieces (8M0 armless_middle, 8SU armless_power_recliner) were not recognised as middle seats.
- Fixed: sleeper pieces (6SP) no longer show a recline mark.
- Matches: every piece code, W x D, and the overall size of every arrangement checked (corner run + neighbours).
  Wilmette's attached-corner sofas show 2 seats plus the corner seat, as on the floor.
- Open: Tahoe's tear pad has no 60A/60B arm chairs (arms come from 6AL/6AR storage arms), but the April 2026 guide
  lists 60A-632 and 60B-632. Both stay in the builder; confirm with the price book before quoting a 60A/60B.
