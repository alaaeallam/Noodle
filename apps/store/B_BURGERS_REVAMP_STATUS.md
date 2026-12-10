# B Burgers Rebrand — Store App (`apps/store`)

Supersedes the red "BTB" look in `BTB_STORE_APP_REVAMP_STATUS.md` (history only).
Brand source + decisions: `apps/app/B_BURGERS_REVAMP_STATUS.md` (customer app, done first).
Work happens on branch `rebrand/store` — pushing to `main` triggers `ota-store.yml`
(production OTA), so merge only after on-device check.

## Done
- `assets/brand/` — same files as the customer app.
- `lib/utils/constants/tokens.ts` (mirror of `apps/app/src/theme/tokens.js`),
  `colors.ts` remapped (dark === light), `AppTheme` type extended with brand tokens.
- Fonts: Montserrat + Cairo in `lib/assets/fonts/`; `typography.ts` `font(role)` is
  language-aware. All 109 literal `fontFamily: "Anton"/"Archivo…"/"Inter"` replaced by
  `font(role)`; `font-[Inter]` classes → `font-body`. Tailwind theme extended with
  brand fonts/colours/radii. Old Anton/Archivo/Inter-static files deleted.
- Uppercase / tracking / letterSpacing removed; 2px square borders → 1px + 10/16 radius;
  buttons/chips/stepper/close/add buttons rounded `md`, 52pt buttons; switch is a
  rounded turquoise pill.
- Headers (drawer, POS) deep turquoise; tab bar white with border + muted inactive.
- `BrandLogo` / `EgyptianDivider` (`lib/ui/useable-components/brand`) — login uses the
  full logo; drawer + profile fallbacks use the light symbol on deep turquoise.
- Old **Enatega splash video** (and an unused duplicate `lib/ui/splash-screen/`) removed;
  launch now fades from the brand splash.
- `app.json`: name "B Burgers Store", icon / adaptive icon / splash plugin from
  `assets/brand`, light UI style.

## Verified
- `npx tsc --noEmit`: 59 errors (baseline on main 67; none new).
- `npx expo export --platform ios` bundles.
- Verified on iPhone by the user (2026-12-10); merged to main.

## Not done
- RTL layout: the store app has no RTL handling at all (0 `isRTL`/`I18nManager`), even
  though `languages/ar.js` exists. Arabic text gets Cairo, but layouts stay LTR.
