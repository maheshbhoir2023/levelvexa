import Link from "next/link";

/** Original LevelVexa mark: a hexagon "level" frame with a V whose right stroke rises into an arrow (level up). */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <linearGradient id="lvx-g" x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#b14dff" />
          <stop offset="1" stopColor="#2f8cff" />
        </linearGradient>
      </defs>
      <path d="M24 2 43 13v22L24 46 5 35V13Z" fill="#0e0c16" stroke="url(#lvx-g)" strokeWidth="2.5" />
      <path d="M13 16 22.5 35 33 14" fill="none" stroke="url(#lvx-g)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M27.5 14.5 33.5 12.5 35.5 18.5" fill="none" stroke="#2f8cff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2.5" aria-label="LevelVexa home">
      <LogoMark />
      <span className="font-display text-[1.35rem] font-bold leading-none tracking-wide">
        LEVEL<span className="text-gradient">VEXA</span>
      </span>
    </Link>
  );
}
