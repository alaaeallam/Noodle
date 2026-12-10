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
| 3 | Screen-by-screen sweep (hardcoded hex/radius/fonts, EGP formatter) | ⏳ |
| 4 | Native config: icon, splash, adaptive icon, `userInterfaceStyle: light` — needs store build (name → "B Burgers" already done in app.json + translations) | ⏳ |
| 5 | Verify on device (EN + AR), contrast | ⏳ |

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
