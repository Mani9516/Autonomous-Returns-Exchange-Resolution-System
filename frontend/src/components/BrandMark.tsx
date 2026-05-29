type BrandMarkProps = {
  size?: number;
  className?: string;
};

/** Logo mark (package + return). Swap `public/brand-logo.svg` for your PNG/SVG export. */
export function BrandMark({ size = 32, className = "" }: BrandMarkProps) {
  return (
    <img
      src="/brand-logo.svg"
      alt=""
      width={size}
      height={size}
      className={`shrink-0 object-contain ${className}`}
      aria-hidden
    />
  );
}
