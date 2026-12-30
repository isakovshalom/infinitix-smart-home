# INFINITIX CAR: design tokens

Defined in `frontend/js/carstyles.js` under `.car`; no other page is touched.

| Token | Dark | Light |
|---|---|---|
| background `--bg` | #030910 | #F1F4F8 |
| surface `--sf` | #0B1722 | #FFFFFF |
| card `--cd2` / `--cd` | #101E2B / #0A1622 | #FFFFFF / #F9FBFD |
| border `--bd` | #35566C | #D8E1EB |
| primary `--pr` | #00B9F2 | #008CF0 |
| accent `--ac` | #36C8E8 | #35C4E4 |
| success `--ok` | #39EF48 | #16B52D |
| warning `--wa` | #FFCA38 | #E8A900 |
| danger `--da` | #FF4545 | #E53935 |
| text `--tx` / `--t2` | #F5F8FC / #A8BACB | #101820 / #5A6A7C |

Differences from the brief: in light mode small coloured text uses a darker shade (`--okt` #0B7A1D, `--wat` #8A5A00, `--dat` #C62222) and the secondary text is #5A6A7C instead of #617184, for readability.
Sizes: `--u` is one pixel of the reference picture (1672 wide, or 1024 wide on a phone), so the page scales with the panel. Text never gets smaller than about 10.5 px. Font: Arial.
