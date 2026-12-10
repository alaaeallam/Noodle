// B Burgers logo: the approved SVGs from the brand kit, served unchanged from
// /public/brand (copied from apps/app/assets/brand). No redrawn glyphs.
//
// Kept the old props so existing call sites still work: a white `fillColor`
// picks the white logo (for dark/turquoise backgrounds), anything else the
// primary deep-turquoise logo. `symbol` shows the standalone B.

/* eslint-disable @next/next/no-img-element */
const isWhite = (c?: string) => !!c && /^#?f{3,8}$/i.test(c.replace("#", "").trim());

const Logo = ({
  className = "",
  fillColor,
  symbol = false,
}: {
  className?: string;
  fillColor?: string;
  darkmode?: string;
  symbol?: boolean;
}) => {
  const variant = isWhite(fillColor) ? "white" : "primary";
  const src = symbol ? `/brand/logo-symbol-${variant}.svg` : `/brand/logo-${variant}.svg`;
  return <img src={src} alt="B Burgers" className={className} draggable={false} />;
};

export default Logo;
