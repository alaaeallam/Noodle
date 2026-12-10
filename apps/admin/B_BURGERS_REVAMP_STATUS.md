# B Burgers Rebrand — Admin Panel (`apps/admin`)

Brand source + decisions: `apps/app/B_BURGERS_REVAMP_STATUS.md`. Same approach as `apps/web`.
Branch `rebrand/admin` — pushing `apps/admin/**` to `main` triggers `deploy-admin.yml` (live).

## Done
- Fonts: Google Baloo / IBM Plex Sans Arabic / Anton replaced with local Montserrat + Cairo
  (`app/layout.tsx`); `--font-body/--font-display/--font-brand` built in global.css,
  Cairo first under `[dir="rtl"]`. IBM Plex Mono kept for monospace.
- Tokens remapped in tailwind.config.ts + global.css (kept in sync): nile/mango/primary =
  Deep Turquoise, nile-deep/ink = Kohl, canvas = Desert Cream, chili = Carnelian,
  mint = Malachite, amber = Gold, line/smoke = brand border/muted.
- `bg-mango` buttons switched from dark to white text (71); template black `#18181B`
  buttons → turquoise; white-on-light-gray hovers fixed.
- `AppLogo`: supplied B symbol SVG (primary / white on sidebar) + "Admin" label.
- Uppercase/tracking classes removed; title "B Burgers Admin"; favicon; BTB → B Burgers in
  all 6 locales (+ fixed an Azerbaijani string in fr.json).

## Verified
- Clean `npm ci && npm run build` passes (MISSING_MESSAGE warnings are pre-existing).
- Login page rendered: cream background, B logo, turquoise button.
- Dashboard screens not checked by me (need a login); user previewed and approved (2026-12-10), merged to main.

## Left as is
- Support search placeholder `BTB-104` is a sample order-ID format, not branding.
