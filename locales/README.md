# National Language Support (NLS) / Localization Guide

This directory contains standalone UI translation dictionaries for the **Mi-Light / MiBOXER Remote & Panel Studio** ecosystem:

- `en.json` - Default English UI strings
- `zh-CN.json` - Simplified Chinese (简体中文) UI strings

## Architecture & Best Practices
1. **Code stays 100% in English:** All JavaScript/Python/C++ source code, comments, and internal identifiers remain in English.
2. **Translator-friendly JSON:** Translators only need to edit `locales/<lang>.json` (no JavaScript changes required):
   - `"exact"`: Exact full-string UI translations (variation-selector & whitespace tolerant).
   - `"patterns"`: Dynamic string templates using regular-expression capture groups (`$1`, `$2`) for counts, dimensions, and model IDs.
   - `"fragments"`: Reusable hardware capability, room, and model descriptor terms.
3. **Upstream Source of Truth:** Maintained in `esp8266_milight_hub/locales/` and synced into `ha-milight-remote-studio` and `homebridge-milight-remote` via `node locales/sync_locales.mjs`.

## Adding or Updating Translations
Edit `en.json` or `zh-CN.json` in `esp8266_milight_hub/locales/`, then run:

    node locales/sync_locales.mjs
