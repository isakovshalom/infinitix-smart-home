# Third-party notices

INFINITIX Smart Home bundles only the two font families below. Everything else it needs is provided by Home Assistant at run time.
This file is a technical inventory, not legal advice.

## Bundled with INFINITIX

| Component | Files | Copyright | License |
|---|---|---|---|
| Rubik (Hebrew, Latin, Cyrillic subsets, weights 400/600/900) | `frontend/fonts/rubik-*.woff2` | Copyright 2015 The Rubik Project Authors (https://github.com/googlefonts/rubik) | SIL Open Font License 1.1, full text in `frontend/fonts/OFL-Rubik.txt` |
| Assistant (Latin subset, ExtraLight 200, used for clock digits only) | `frontend/fonts/assistant-latin-200-normal.woff2` | Copyright 2020 The Assistant Project Authors (https://github.com/hafontia/Assistant). Copyright 2010 The Source Sans Pro Authors (https://github.com/adobe-fonts/source-sans-pro), with Reserved Font Name 'Source'. Source is a trademark of Adobe Systems Incorporated in the United States and/or other countries. | SIL Open Font License 1.1, full text in `frontend/fonts/OFL-Assistant.txt` |

The fonts are used unmodified (converted to WOFF2 subsets by their distributor). They are not sold on their own.

## Not bundled: provided by Home Assistant

INFINITIX runs inside Home Assistant, a project of the Open Home Foundation (https://www.home-assistant.io/), licensed under the Apache License 2.0.
The Home Assistant frontend and the Material Design Icons it provides are used by name (`mdi:*`); no icon files are copied into INFINITIX.

"Home Assistant" and its logo are trademarks of the Open Home Foundation. INFINITIX is not endorsed by or affiliated with the Open Home Foundation.

## Not bundled: referenced only

`alarms.py` links to Risco, pima4ha and Paradox PAI so that an installer can set them up separately. Their licenses are their own; check them before recommending or distributing them.

## INFINITIX itself

INFINITIX's own code is licensed under the Apache License 2.0 (`LICENSE` and `NOTICE` in the repository root).
The INFINITIX name and logo are trademarks of INFINITIX and are not covered by that license or by the notices above.
