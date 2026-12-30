# INFINITIX CAR: the page

Source: the owner's brief and four reference pictures (tablet dark, tablet light, phone dark, phone light), December 2026.

| Width of the panel | Layout |
|---|---|
| under 640 px | phone: header, hero, cards in rows of two and four, fixed bottom bar with 6 entries, safe area |
| 640 to 1099 px | portrait tablet: menu on the left, cards in rows of two, scrolls |
| 1100 px and more | wall screen: menu on the left, everything on one screen without scrolling (checked at 1280×800, 1672×941, 1920×1080) |

Dark and light are two different arrangements, as in the references. The look follows INFINITIX and can be changed for the car page only (saved on that device).
The menu is on the left in every language; the text inside the cards follows the language (Hebrew RTL, English and Russian LTR).

Pages: overview, status, charging, location and trips, maintenance, energy, automations (phone alerts), settings (pressure unit, look, link to managing cars).

Electric cars (0.66.0, from the owner's BYD and Tesla reference): no fuel and no total range card; a card for charging; the car in the middle on a phone; five entries in the bottom bar. A Tesla shows asleep or awake and sentry mode where others show 12V. The light tablet of BYD and Tesla had no reference and follows the light Chery tablet. The Chery arrangement was not changed.
Garage: a card per car, opened by a tap; order by dragging or by arrows, the first one is the main car; saved on that device. A swipe on the car's picture goes to the next car. Charging centre: all cars, today, this month, cost, comparison, history.

Rules: display only, no command is ever sent to a car. A missing value is a word (not supported, not set up, waiting for data, disconnected, hidden), never a zero. A value older than 60 minutes gets a clock mark, is never green and never raises an alert.
