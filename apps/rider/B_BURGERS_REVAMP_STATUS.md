# B Burgers Rebrand — Rider App (`apps/rider`)

Supersedes the red "BTB" look in `BTB_RIDER_APP_REVAMP_STATUS.md` (history only).
Same foundation as `apps/store` (see its `B_BURGERS_REVAMP_STATUS.md`); brand source +
decisions in `apps/app/B_BURGERS_REVAMP_STATUS.md`.
Branch `rebrand/rider` — pushing to `main` triggers `ota-rider.yml` (production OTA).

## Done
- `assets/brand/`, Montserrat + Cairo fonts, `tokens.ts`, `typography.ts`, `colors.ts`
  (dark === light), `AppTheme` extended with brand tokens, tailwind theme — copied from store.
- 143 literal Anton/Archivo/Inter `fontFamily` → `font(role)`; `font-[Inter]` → `font-body`;
  old font files deleted.
- Uppercase / tracking / letterSpacing removed; 2px square borders → 1px + radius.
- Headers (tabs, drawer, chat, custom screen header) deep turquoise; tab bar white with border.
- Buttons 52pt rounded; pill availability switch; rounded avatars, badges, radio dots;
  chat input white, send button rounded.
- `BrandLogo` on login; B symbol fallback for missing restaurant images on order cards.
- Old splash video logic replaced by the brand fade; unused `lib/ui/splash-screen/` removed.
- `app.json`: "B Burgers Rider", brand icon / adaptive icon / splash, light UI.

## Verified
- `tsc --noEmit -p . --module esnext` (the tsconfig needs the override to run at all):
  49 errors vs 52 on main, none new. `expo export --platform ios` bundles.
- Verified on iPhone by the user (2026-12-10), incl. new app icon; merged to main.

## Not done
- RTL layout (none in the app, same as store).
