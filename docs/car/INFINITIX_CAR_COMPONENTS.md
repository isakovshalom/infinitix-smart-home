# INFINITIX CAR: parts

| File | What |
|---|---|
| `vehicle_profiles.py` | which entity (by translation key) of `chery_connect`, `tesla_fleet`, `teslemetry`, `tessie`, `byd_vehicle` is which value |
| `vehicles.py` | stored cars, finding, reading, units, source, age, trips, alerts |
| `websocket_api.py` `infinitix/car/*` | `get`, `subscribe` (permission "car"); `admin`, `preview`, `save`, `set` (technician) |
| `js/carlogic.js` | pure logic and the demo car |
| `js/carparts.js` | cards: battery, fuel, range, charging, status with the car from above, tires, 12V, odometer, climate, location, trips, maintenance, energy, table of all values |
| `js/car.js` | the page, its tabs, the tile on the home page |
| `js/carpicture.js` | which picture belongs to which model; drawings for the rest |
| `js/carsettings.js` | adding a car in five steps, editing, removing, demo switch |

0.66.0 added to `carparts.js`: charging card of an electric car, asleep or awake, software, guard and comfort, garage card, charging centre, and the list of possible remote controls. To `vehicles.py`: charging history (120 per car), battery capacity, and who sees a car (`viewers`).
Remote controls: `CONTROLS` is a list only and `CONTROLS_ENABLED` is False. There is no command for them on the websocket, and a test checks that.

Another make: add it to `MAKES` and `PLATFORMS` in `vehicle_profiles.py`. The page needs no change.
Permissions: `car` and `car_location`, both off for everybody except administrators. Phone alerts: category "car" in My notifications.
Limit: `car_location` hides the place on the INFINITIX pages and in its answers. Home Assistant itself still shows the device tracker to any signed-in user who opens its own pages.
