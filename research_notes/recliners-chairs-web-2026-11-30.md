# Recliners, chairs and ottomans from la-z-boy.com (checked 2026-11-30)

I read 266 product pages, one per model and set of guide sizes, covering 315 styles (recliners, wall recliners,
gliders, lift chairs, high-leg recliners, chairs, chair-and-a-halfs, twin sleepers, ottomans). All 266 loaded.
The raw data is in `data/source/web-chairs-2026.json`.

## Sizes
Widths, depths and heights all matched the guide. 29 fully-extended figures differ and now follow the website, for
example Brooks power 10U/16X 63" (was 66"), Emmons 65.5" (was 67.5"), Astor power 71" (was 70") and Trouper power
66" (was 67").

## Space behind a recliner (new in the Room Builder)
Pages give the clearance a recliner needs behind it: rocking recliners about 12", most wall recliners about 7", some
4" (for example Liam 016700), Platinum lift 11" and Gold lift 13.5". The website's Platinum figure is 11"; the
guide's range is 12.5". Those figures are kept on each style as `wallClearanceIn`. Styles whose page only says "can
be placed inches from a wall" use the guide's minimum for their mechanism. The Room Builder now flags a recliner
whose back is closer to a wall than that, and shows the space as a shaded zone behind it.

## Weight capacity
Lift chairs: Platinum 350 lb and Gold 500 lb, matching the guide's ratings.
