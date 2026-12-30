# INFINITIX CAR: visual test, 30 December 2026

Chrome with Playwright, demo car, clock fixed at 21:04. Each view was placed next to its reference and corrected in three rounds.

**The result is close to the references, not pixel identical.** Structural similarity at a quarter of the size: tablet dark 0.27, tablet light 0.30, phone dark 0.20, phone light 0.25. The number is low because blocks are shifted by some pixels and the lettering differs; it is recorded here so nobody reads "pixel perfect" into this work.

Known differences:
- The maker's logo is text. The word "demo mode" was added. "In range" stands instead of "good" for the 12V battery, because one reading says nothing about its health.
- Phone: the page is 850 to 876 px high at a width of 390 (the reference would be 585), because the lettering of the reference would be about 8 px.
- Doors are marks along the car, not wing shapes: closed lies flat, open turns outwards in orange.
- Tablet dark: no Wi-Fi icon; there is a button for the look instead. The map preview is drawn, not a real map.
- Phone light: the last three trips instead of one trip with a photo; a home button instead of the arrow.

Checked at 360×800, 390×844, 430×932, 768×1024, 1024×768, 1280×800, 1672×941 and 1920×1080, dark and light: no sideways scrolling and no text outside its card (measured by script). English was looked at on a wall screen and a phone; Russian was not.

## BYD Seal U EV and Tesla Model Y (0.66.0)

Twelve overview pictures (three cars, phone and tablet, dark and light) at 390 px and 1672×941, and BYD and Tesla also at 360, 430, 768, 1024, 1280 and 1920: no sideways scrolling, no text outside its card, no page error (measured by script). Compared with the references by eye only. The pictures were taken with the owner's car pictures, which are not in this repository yet; without them the cars are drawn.

Known differences:
- Close to the reference, not pixel identical. The makers' names are text.
- BYD range is 420 km as in the owner's data file; his picture shows 520.
- No iPointer on the BYD: no such connection was found. The demo BYD shows 12V and charging power as in the reference, but BYD Vehicle reports neither, so a real one will not show them.
- Phone: about 1,200 px high at a width of 390, because tires, status, climate, location, trips and maintenance follow the first cards.

Tried in Chrome: main car by arrow, order by dragging, opening a car, choosing who sees it, and the swipe. The swipe first went back in the browser's history; fixed. English was looked at on the garage, charging, status, automations and "more" pages; Russian was not.
