# טבלת יצרנים ותאימות

נבדק ב־30.12.2026 בקריאת המאגרים ושל Home Assistant 2026.12.3. **שום רכב לא נבדק בפועל, ולכן אין אף יצרן בסטטוס Verified.** "ישראל: כן" אומר שהאינטגרציה מכירה את ישראל, לא שמישהו הוכיח שהיא עובדת כאן.

לכל רכב, גם בלי אינטגרציה ליצרן, יש שני מסלולים: Ituran (אם מותקנת מערכת איתוראן) ומיפוי ידני של ישויות קיימות.

## קבוצה A: עדיפות גבוהה

| יצרן | סטטוס | אינטגרציה | ישראל | רישיון |
|---|---|---|---|---|
| Chery | Community | [Chery Car Connect IL](https://github.com/ziv-daniel/hass-chery-connect-il), [CarLinko](https://github.com/jebentancour/ha-carlinko) | כן, כתוב בקוד או בתיעוד | MIT, MIT |
| BYD | Community | [BYD Vehicle](https://github.com/jkaberg/hass-byd-vehicle) | כן, כתוב בקוד או בתיעוד | MIT |
| Tesla | Official HA | [Tesla Fleet](https://www.home-assistant.io/integrations/tesla_fleet/), [Teslemetry](https://www.home-assistant.io/integrations/teslemetry/) | סביר, לא אומת | Apache-2.0, Apache-2.0 |
| Geely | Community | [Geely Connect](https://github.com/YossiKon/geely-connect) | כן, כתוב בקוד או בתיעוד | MIT |
| Zeekr | Community | [Zeekr EV](https://github.com/Fryyyyy/zeekr_homeassistant) | כן, כתוב בקוד או בתיעוד | MIT |
| Jaecoo | Community, Beta | [CarLinko](https://github.com/jebentancour/ha-carlinko) | לא ידוע | MIT |
| Omoda | Community, Beta | [CarLinko](https://github.com/jebentancour/ha-carlinko) | לא ידוע | MIT |

## קבוצה B: נפוצים בישראל

| יצרן | סטטוס | אינטגרציה | ישראל | רישיון |
|---|---|---|---|---|
| Hyundai | Community, Region Limited | [Kia Uvo / Hyundai Bluelink](https://github.com/Hyundai-Kia-Connect/kia_uvo) | לא ברשימה | MIT |
| Kia | Community, Region Limited | [Kia Uvo / Hyundai Bluelink](https://github.com/Hyundai-Kia-Connect/kia_uvo) | לא ברשימה | MIT |
| Toyota | Community | [Toyota EU](https://github.com/pytoyoda/ha_toyota) | לא ידוע | MIT |
| Lexus | Community | [Toyota EU](https://github.com/pytoyoda/ha_toyota) | לא ידוע | MIT |
| Volvo | Official HA | [Volvo](https://www.home-assistant.io/integrations/volvo/) | סביר, לא אומת | Apache-2.0 |
| Škoda | Official HA | [Škoda](https://www.home-assistant.io/integrations/skoda/), [VW Group Connect](https://github.com/its-me-prash/vwgroup-connect-ha) | לא ידוע | Apache-2.0, AGPL-3.0 |
| Volkswagen | Community, Region Limited | [VW Group Connect](https://github.com/its-me-prash/vwgroup-connect-ha) | לא ידוע | AGPL-3.0 |
| Audi | Community | [Audi Connect](https://github.com/audiconnect/audi_connect_ha), [VW Group Connect](https://github.com/its-me-prash/vwgroup-connect-ha) | לא ידוע | MIT, AGPL-3.0 |
| CUPRA | Community, Region Limited | [VW Group Connect](https://github.com/its-me-prash/vwgroup-connect-ha) | לא ידוע | AGPL-3.0 |
| BMW | Community, Region Limited | [BMW CarData](https://github.com/kvanbiesen/bmw-cardata-ha) | לא ברשימה | BSD-2-Clause |
| Mercedes-Benz | Community | [Mercedes MBAPI2020](https://github.com/ReneNulschDE/mbapi2020) | לא ידוע | MIT |
| MINI | Community, Region Limited | [BMW CarData](https://github.com/kvanbiesen/bmw-cardata-ha) | לא ברשימה | BSD-2-Clause |
| Renault | Official HA, Region Limited | [Renault](https://www.home-assistant.io/integrations/renault/) | לא ברשימה | Apache-2.0 |
| Nissan | Community | [NissanConnect](https://github.com/dan-r/HomeAssistant-NissanConnect) | לא ידוע | MIT |
| Mitsubishi | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Subaru | Official HA | [Subaru](https://www.home-assistant.io/integrations/subaru/) | לא ידוע | Apache-2.0 |
| Ford | Community | [FordPass](https://github.com/marq24/ha-fordpass) | לא ידוע | Apache-2.0 |
| Mazda | Unavailable | הוסרה מ־Home Assistant בדרישת מאזדה | - | - |
| Suzuki | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Honda | Research Required, Manual Mapping | לא נחקר לעומק | - | - |

## קבוצה C: נוספים

| יצרן | סטטוס | אינטגרציה | ישראל | רישיון |
|---|---|---|---|---|
| Peugeot | Community, Region Limited | [Stellantis Vehicles](https://github.com/andreadegiovine/homeassistant-stellantis-vehicles) | לא ברשימה | MIT |
| Citroën | Community, Region Limited | [Stellantis Vehicles](https://github.com/andreadegiovine/homeassistant-stellantis-vehicles) | לא ברשימה | MIT |
| Opel | Community, Region Limited | [Stellantis Vehicles](https://github.com/andreadegiovine/homeassistant-stellantis-vehicles) | לא ברשימה | MIT |
| Fiat | Community | [Uconnect](https://github.com/hass-uconnect/hass-uconnect) | לא ידוע | Apache-2.0 |
| Jeep | Community | [Uconnect](https://github.com/hass-uconnect/hass-uconnect) | לא ידוע | Apache-2.0 |
| Alfa Romeo | Community | [Uconnect](https://github.com/hass-uconnect/hass-uconnect) | לא ידוע | Apache-2.0 |
| DS | Community, Region Limited | [Stellantis Vehicles](https://github.com/andreadegiovine/homeassistant-stellantis-vehicles) | לא ברשימה | MIT |
| Porsche | Community | [Porsche Connect](https://github.com/CJNE/ha-porscheconnect) | לא ידוע | MIT |
| Polestar | Community | [Polestar API](https://github.com/pypolestar/polestar_api) | לא ידוע | MIT |
| Genesis | Community, Region Limited | [Kia Uvo / Hyundai Bluelink](https://github.com/Hyundai-Kia-Connect/kia_uvo) | לא ברשימה | MIT |
| SEAT | Community, Region Limited | [VW Group Connect](https://github.com/its-me-prash/vwgroup-connect-ha) | לא ידוע | AGPL-3.0 |
| Bentley | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Dacia | Official HA, Region Limited | [Renault](https://www.home-assistant.io/integrations/renault/) | לא ברשימה | Apache-2.0 |
| Land Rover | Research Required | [JLR InControl](https://github.com/msp1974/homeassistant-jlrincontrol) | לא ידוע | MIT |
| Jaguar | Research Required | [JLR InControl](https://github.com/msp1974/homeassistant-jlrincontrol) | לא ידוע | MIT |

## קבוצה D: סיניים נוספים

| יצרן | סטטוס | אינטגרציה | ישראל | רישיון |
|---|---|---|---|---|
| XPENG | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| MG | Community | [MG SAIC](https://github.com/ad-ha/mg-saic-ha) | כן, כתוב בקוד או בתיעוד | MIT |
| NIO | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| GAC | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| AION | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Leapmotor | Community | [Leapmotor](https://github.com/kerniger/leapmotor-ha) | לא ידוע | MIT |
| Deepal | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Lynk & Co | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| SERES | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Hongqi | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| ORA | Community | [GWM / ORA](https://github.com/moryoav/ha-gwm-ev) | כן, כתוב בקוד או בתיעוד | MIT |
| Maxus | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Dongfeng | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| AVATR | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| smart | Community | [Smart #1/#3](https://github.com/DasBasti/SmartHashtag) | לא ידוע | MIT |
| Voyah | Research Required, Manual Mapping | לא נחקר לעומק | - | - |
| Denza | Research Required, Manual Mapping | לא נחקר לעומק | - | - |

## What INFINITIX CAR 0.66.0 can show, by connection

| | Chery Tiggo 8 PHEV | BYD Seal U EV | Tesla Model Y |
|---|---|---|---|
| Connection | Chery Connect, with iPointer for the battery | BYD Vehicle | Tesla Fleet, Teslemetry or Tessie |
| Battery, electric range | with iPointer | yes | yes |
| Fuel | yes | no fuel | no fuel |
| Charging, time left | with iPointer | yes | yes |
| Charging power, limit | no | no | yes |
| 12V voltage | yes | no | no |
| Tires, odometer, location | yes | yes | yes |
| Lock, doors, windows | no | yes; single doors are off by default | yes |
| Inside temperature, climate | no | yes | yes |
| Software, sentry | no | yes (sentry if reported) | yes |
| Asleep or awake | no | no | yes |
| Tried with a real car | yes, reported by the owner | **no** | **no** |

This comes from the source code of the integrations. A given car, year or country may report less; what is missing is hidden or named as missing. Tesla Fleet also needs a Tesla developer application, and Tesla charges for use above a monthly credit; its availability for cars in Israel was not confirmed.
