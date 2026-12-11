# Licensing overview

This file is a technical inventory to help a legal review. It is not legal advice.

## INFINITIX code

| Part | License | Notes |
|---|---|---|
| `custom_components/infinitix/` (Python, JavaScript, translations) | Apache-2.0 (`LICENSE`) | Original INFINITIX code. |
| Tests, tools, docs | Apache-2.0 | |
| INFINITIX name and logos (`frontend/brand/*.png`) | Not licensed | Trademarks of INFINITIX; the owner states they are fully owned. Apache-2.0 §6 grants no trademark rights. |

## Bundled third-party components

| Component | License | Family | File |
|---|---|---|---|
| Rubik font (Hebrew, Latin, Cyrillic subsets) | SIL OFL 1.1 | Permissive (font) | `frontend/fonts/OFL-Rubik.txt` |
| Assistant font (Latin subset, weight 200) | SIL OFL 1.1, Reserved Font Name "Source" | Permissive (font) | `frontend/fonts/OFL-Assistant.txt` |

Details: `custom_components/infinitix/THIRD_PARTY_NOTICES.md`. Machine-readable: `docs/dependency-inventory.json`.

## Used at run time, not bundled

| Component | License | Family |
|---|---|---|
| Home Assistant Core and frontend | Apache-2.0 | Permissive |
| Material Design Icons (used by name, `mdi:*`) | Apache-2.0 (icons) | Permissive |
| Home Assistant OS (installation target, unmodified) | Apache-2.0 (project); contains GPL-2.0 Linux kernel and other GPL/LGPL packages | Copyleft inside the OS image |

## Items for legal review

1. **Apache-2.0 for commercial use.** Anyone may copy, sell and modify the INFINITIX code, including competitors.
   The brand stays protected only through trademark, so registering the INFINITIX trademark should be considered.
2. **Copyright holder.** `NOTICE` names "INFINITIX". Confirm the legal entity or person to name.
3. **Earlier versions (0.1.0–0.29.1)** were published without a license. Confirm that relicensing them is intended.
4. **Home Assistant OS images.** Distributing HAOS images (for example on technician USB sticks) means distributing
   GPL software; the GPL source-offer obligations then apply. The recommended workflow downloads the official image.
5. **Optional integrations referenced in `alarms.py`** (Risco, pima4ha, Paradox PAI) are not bundled; check their
   licenses before recommending or distributing them.
6. **Trademark use.** INFINITIX must not use the Home Assistant logo or claim certification or endorsement.
