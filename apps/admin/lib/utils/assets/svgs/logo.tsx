export interface AppLogoProps {
  // 'dark' = on a light/paper background (app-bar); 'light' = on the dark nile-deep sidebar
  variant?: 'dark' | 'light';
}

// B Burgers mark for the admin: the approved B symbol SVG (served unchanged
// from /public/brand, copied from apps/app/assets/brand) plus an "Admin" label.
/* eslint-disable @next/next/no-img-element */
export function AppLogo({ variant = 'dark' }: AppLogoProps) {
  const isLight = variant === 'light';
  return (
    <div
      className="relative flex items-center justify-center gap-2 p-2"
      dir="ltr"
      role="img"
      aria-label="B Burgers Admin"
    >
      <img
        src={isLight ? '/brand/logo-symbol-white.svg' : '/brand/logo-symbol-primary.svg'}
        alt=""
        className="h-9 w-auto"
        draggable={false}
      />
      <span
        className="font-brand text-[18px] font-bold leading-none"
        style={{ color: isLight ? '#FFFFFF' : '#1D1B19' }}
      >
        Admin
      </span>
    </div>
  );
}
