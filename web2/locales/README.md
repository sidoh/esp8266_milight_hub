# Web UI Localization (i18n / NLS)

Standalone JSON translation dictionaries for the `web2` frontend:
- `en.json` - Default English UI strings
- `zh-CN.json` - Simplified Chinese (简体中文) UI strings

## Adding a New Language
1. Copy `en.json` to `<locale>.json` and translate the values.
2. Register the new locale in `web2/lib/i18n.tsx` and run `npm run build` inside `web2/`.
