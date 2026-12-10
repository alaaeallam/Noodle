# B Burgers Rebrand — Customer App (`apps/app`)

Supersedes the red "BTB" revamp in `BTB_APP_REVAMP_STATUS.md` (kept for history; its
red/Anton/Archivo/square-corner brand is retired).

Source of truth: `B_Burgers_Brand_Guide.pdf` + `B_Burgers_Brand_Assets.zip` (user's
Downloads, 2026-12-10). Written tokens in the guide beat the concept imagery
(e.g. no crown/lotus above the B, even though the concept board shows one).

Scope agreed: **all apps**, starting with `apps/app`; then store, rider, web, admin.

## Phases
| # | Phase | Status |
|---|---|---|
| 0 | Brand assets → `assets/brand/` | ✅ done |
| 1 | Tokens, theme remap, Montserrat/Cairo, TextDefault | ✅ done (bundle verified) |
| 2 | Shared components (BrandLogo, Button, inputs, header, tabs, states) | ✅ done (bundle verified) |
| 3 | Screen-by-screen sweep (hardcoded hex/radius/fonts, EGP formatter) | ✅ done |
| 4 | Native config: icon, splash, adaptive icon, notification icon, `userInterfaceStyle: light` | ✅ config done (verified with `expo config`); takes effect on next store build |
| 5 | Verify on device (EN + AR), contrast | ✅ user confirmed working on iPhone (2026-12-10, local `.alaadev` build) |

## Decisions
- **Single light theme.** `App.js` always uses `Pink`; `themeColors.Dark` is the same
  object. Don't reintroduce a dark palette without a brand-approved design.
- **Fonts are language-aware getters** (`src/utils/typography.js`): Montserrat for LTR,
  Cairo for RTL languages. `fontStyles.*` / `textStyles.*` resolve at read time, so
  styles built at render follow the language; styles frozen in a module-level
  `StyleSheet.create` stay Latin (Phase 3 sweeps those).
- Legacy font keys (`Anton`, `Archivo*`, `MuseoSans*`) are aliases onto brand roles;
  old font files were deleted.
- Static font TTFs come from `@expo-google-fonts/*` tarballs (vendored, no runtime dep);
  verified each has a unique PostScript name (the old Archivo bug).
- Default body text `Normal` is 14 (was 12); `H4` = 16 body.
- Derived neutrals (`surfaceMuted`, `kohlSoft`, tints) live in `src/theme/tokens.js`
  as blends of palette colors — no new hues.
- Selection controls use Deep Turquoise (Turquoise on cream is < 3:1).

## Phase 2 notes
- `src/components/Brand/`: `BrandLogo` (variant primary/dark/light/white, `symbol`) and
  `EgyptianDivider` render the supplied SVGs via `SvgXml`. Their XML is generated into
  `brandSvgs.js` by `node scripts/sync-brand-svgs.js` — re-run it if `assets/brand/` changes.
- `src/theme/components.js`: shared button / input / card / chip styles. `Button` now
  takes `variant` (primary | secondary | soft | danger) and `loading`.
- Bottom tab bar: white bar, Feather line icons, deep-turquoise active state, 48pt
  targets, reversed order in RTL.
- Legacy hex literals in `src/components` + `src/ui` mapped onto the palette
  (old red → deep turquoise, error reds → carnelian, greys → brand neutrals);
  square corners restored to 6/10/16.
- Not yet using `BrandLogo` on any screen — that happens in Phase 3 (Login, Home header).

## Phase 3 notes
- Legacy hex literals in `src/screens` remapped (same table as Phase 2; script logic in
  commit history). Zero `#FF1D02` / Anton / Archivo references remain.
- Square corners → 6/10/16 chosen by style name (controls 10, cards/sheets 16, chips pill).
  Shadows with opacity ≥ 0.3 softened to 0.1 (guide: no heavy shadows).
- All-caps transforms and wide letter-spacing (Anton-era) removed app-wide.
- **EGP formatting is centralised in `ConfigurationProvider`**: `currencySymbol` is
  localised for display (EN `EGP`, AR `ج.م`) — every one of the ~77 price render sites
  picks it up. `configuration.currency` (used by payments) is untouched. New code should
  use `src/utils/formatPrice.js`. Latin digits kept in Arabic on purpose.
- Stack header titles (27 screens) now use the brand title font.
- CreateAccount (sign-in landing): generic 25.7 MB login GIF replaced by the reversed
  cream logo on deep turquoise + Egyptian pattern edge; GIF deleted.
- Home top bar: deep turquoise with the light B symbol, white cart button.
- Category chips use the shared `chip()` style (selected = turquoise + Kohl text).
- Unrouted legacy files (`*V2.js`, `* copy.js`, `OldMain.js`, `RestaurantOld.js`,
  `NewRestaurantDetailDesign`) got only the mechanical colour pass — candidates for deletion.
- Not done (needs on-device review first): concept-level layout changes such as icon
  category tiles and a greeting block on Home.

## Phase 4 notes
- `app.json` points at `assets/brand/`: `app-icon.png` (iOS + legacy Android icon),
  `adaptive-icon.png` on `#006B64`, `splash-logo.png` on Desert Cream via the
  `expo-splash-screen` plugin (`imageWidth` 180), white `notification-icon.png`
  tinted `#006B64`. `userInterfaceStyle` is `light` everywhere; Android status bar cream
  + dark content. Old root `assets/icon|splash|splash-old|adaptive-icon|not-icon.png` deleted.
- `splash-logo.png` is now the tightly cropped primary logo (the 1024 padded version
  from Phase 0 was replaced) because the splash plugin sizes it by `imageWidth`.
- **Native changes need a new binary** (`eas build`). The local `ios/` and `android/`
  folders are untracked prebuild output — run `npx expo prebuild --clean` before any
  local native build or they keep the old icon/splash.
- **Deployment gotcha found this session:** `.github/workflows/ota-app.yml` publishes an
  `eas update` to the `production` channel on every push touching `apps/app/**`, and
  `runtimeVersion` is the fixed string `1.0.98` — so every rebrand commit (Phases 0–3)
  went live OTA to installed 1.0.98 apps immediately, before on-device verification.
