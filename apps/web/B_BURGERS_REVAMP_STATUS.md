# B Burgers Rebrand — Web App (`apps/web`)

Brand source + decisions: `apps/app/B_BURGERS_REVAMP_STATUS.md`.
Branch `rebrand/web` — pushing `apps/web/**` to `main` triggers `deploy-web.yml`
(live site), so merge only after review.

## Done
- Fonts: Montserrat + Cairo via `next/font/local` (`lib/config/fonts.ts`); `--font-body`
  leads with Montserrat, or Cairo under `[dir="rtl"]` (global.css). Old Anton/Archivo removed.
- Tailwind: brand palette (`brand.*`), sky/blue scales remapped to turquoise, the
  square-corner override removed (default radii back), font families → `--font-body`.
- global.css brand layer: tokens, PrimeReact buttons/inputs/dialogs rounded and turquoise,
  turquoise focus ring, headlines bold sentence case.
- 162 hardcoded old colours remapped; uppercase/tracking classes removed; dark text on
  turquoise-filled buttons switched to white.
- `Logo` renders the supplied SVGs from `public/brand` (primary in header, white in the
  turquoise footer).
- Favicon, PWA icons (144/192/512), Apple splash, manifest, theme-color, title,
  `APP_NAME`; "BTB" → "B Burgers" in en/fr/ar values.

## Verified
- Clean `npm ci && npm run build` (same as CI) passes.
- Home, About rendered in headless Chrome; Arabic returns `dir="rtl"`.
- Previewed locally by the user (2026-12-10); merged to main (live deploy).

## Not done / outside code
- Chatwoot chat bubble colour is set in Chatwoot (Inbox → Settings → Widget colour);
  set it to #006B64.
- Local `apps/web/node_modules` is stale (Next 14 vs 15 in lockfile); run `npm ci` there.
