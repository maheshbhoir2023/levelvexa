import { useId } from "react";

/**
 * Original procedural SVG artwork used as placeholder imagery in Phase 1.
 * No stock photos or third-party game assets are used, so there are no licensing issues.
 * Replace with licensed press images or your own screenshots in later phases.
 */
export type ArtVariant = "grid" | "city" | "orbs" | "shards" | "blocks";

function rng(seed: number) {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const W = 1600;
const H = 900;

export default function Artwork({
  variant,
  hue,
  className = "",
  label,
}: {
  variant: ArtVariant;
  hue: number;
  className?: string;
  label?: string;
}) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const c1 = `hsl(${hue} 95% 66%)`;
  const c2 = `hsl(${(hue + 70) % 360} 95% 62%)`;
  const deep = `hsl(${hue} 70% 9%)`;
  const r = rng(hue * 31 + variant.length * 997);

  let scene: React.ReactNode = null;

  if (variant === "grid") {
    const lines = [];
    for (let i = 0; i <= 12; i++) {
      const y = 560 + (i * i * 340) / 144;
      lines.push(<line key={`h${i}`} x1={0} x2={W} y1={y} y2={y} />);
    }
    for (let i = -14; i <= 14; i++) {
      lines.push(<line key={`v${i}`} x1={W / 2 + i * 18} y1={560} x2={W / 2 + i * 150} y2={H} />);
    }
    scene = (
      <>
        <circle cx={W / 2} cy={500} r={230} fill={`url(#sun${uid})`} />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x={W / 2 - 240} y={520 + i * 32} width={480} height={6 + i * 3} fill={deep} />
        ))}
        <polygon
          points={`0,560 180,430 320,500 470,380 640,560 900,560 1080,410 1220,480 1380,360 1600,520 1600,560`}
          fill={deep}
          stroke={c1}
          strokeOpacity={0.5}
          strokeWidth={2}
        />
        <rect x={0} y={560} width={W} height={340} fill={deep} />
        <g stroke={c2} strokeOpacity={0.55} strokeWidth={2}>
          {lines}
        </g>
      </>
    );
  } else if (variant === "city") {
    const towers = [];
    let x = -20;
    while (x < W) {
      const w = 70 + r() * 110;
      const h = 220 + r() * 420;
      const wins = [];
      for (let wy = H - h + 24; wy < H - 20; wy += 34) {
        for (let wx = x + 14; wx < x + w - 18; wx += 26) {
          if (r() > 0.62) wins.push(<rect key={`${wx}-${wy}`} x={wx} y={wy} width={10} height={14} fill={r() > 0.5 ? c1 : c2} opacity={0.55 + r() * 0.45} />);
        }
      }
      towers.push(
        <g key={x}>
          <rect x={x} y={H - h} width={w} height={h} fill="#07060c" stroke={c1} strokeOpacity={0.25} />
          {wins}
        </g>,
      );
      x += w + 6 + r() * 20;
    }
    scene = (
      <>
        <circle cx={W * 0.72} cy={260} r={150} fill={`url(#sun${uid})`} opacity={0.9} />
        <g opacity={0.35}>
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={i * 190 - 30} y={H - 520 - r() * 120} width={160} height={600} fill={`hsl(${hue} 60% 14%)`} />
          ))}
        </g>
        {towers}
      </>
    );
  } else if (variant === "orbs") {
    scene = (
      <>
        {[420, 330, 240, 150].map((rad, i) => (
          <circle key={rad} cx={W / 2} cy={H / 2 + 40} r={rad} fill="none" stroke={i % 2 ? c2 : c1} strokeOpacity={0.35 + i * 0.12} strokeWidth={3 + i} strokeDasharray={i % 2 ? "14 18" : undefined} />
        ))}
        <circle cx={W / 2} cy={H / 2 + 40} r={110} fill={`url(#sun${uid})`} />
        {Array.from({ length: 22 }, (_, i) => (
          <circle key={i} cx={r() * W} cy={r() * H} r={3 + r() * 18} fill={r() > 0.5 ? c1 : c2} opacity={0.25 + r() * 0.6} filter={`url(#blur${uid})`} />
        ))}
      </>
    );
  } else if (variant === "shards") {
    scene = (
      <>
        {Array.from({ length: 16 }, (_, i) => {
          const cx = r() * W;
          const cy = 150 + r() * 700;
          const s = 60 + r() * 220;
          return (
            <polygon
              key={i}
              points={`${cx},${cy - s} ${cx + s * 0.45},${cy} ${cx},${cy + s * 0.6} ${cx - s * 0.4},${cy + s * 0.1}`}
              fill={i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : deep}
              opacity={i % 3 === 2 ? 0.9 : 0.18 + r() * 0.5}
              stroke={i % 2 ? c1 : c2}
              strokeOpacity={0.7}
              strokeWidth={2}
            />
          );
        })}
        <line x1={0} y1={H * 0.8} x2={W} y2={H * 0.2} stroke={c1} strokeWidth={4} opacity={0.6} />
      </>
    );
  } else {
    // isometric blocks
    const cubes = [];
    const s = 70;
    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 16; col++) {
        const hgt = Math.floor(r() * 3);
        const bx = col * s * 1.7 - (row % 2) * s * 0.85 - 40;
        const by = 360 + row * s * 0.5 - hgt * s * 0.6;
        const top = `${bx},${by} ${bx + s * 0.85},${by - s * 0.5} ${bx + s * 1.7},${by} ${bx + s * 0.85},${by + s * 0.5}`;
        const left = `${bx},${by} ${bx + s * 0.85},${by + s * 0.5} ${bx + s * 0.85},${by + s * 1.5} ${bx},${by + s}`;
        const right = `${bx + s * 1.7},${by} ${bx + s * 0.85},${by + s * 0.5} ${bx + s * 0.85},${by + s * 1.5} ${bx + s * 1.7},${by + s}`;
        cubes.push(
          <g key={`${row}-${col}`}>
            <polygon points={left} fill={`hsl(${hue} 55% 16%)`} />
            <polygon points={right} fill={`hsl(${hue} 55% 11%)`} />
            <polygon points={top} fill={r() > 0.85 ? c2 : `hsl(${hue} 60% ${22 + hgt * 8}%)`} stroke={c1} strokeOpacity={0.35} />
          </g>,
        );
      }
    }
    scene = (
      <>
        <circle cx={W * 0.2} cy={200} r={110} fill={`url(#sun${uid})`} />
        {cubes}
      </>
    );
  }

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="xMidYMid slice"
      className={`block h-full w-full ${className}`}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`bg${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={deep} />
          <stop offset="1" stopColor="#05040a" />
        </linearGradient>
        <radialGradient id={`sun${uid}`}>
          <stop offset="0" stopColor="#fff" stopOpacity={0.95} />
          <stop offset="0.35" stopColor={c1} />
          <stop offset="1" stopColor={c2} stopOpacity={0.15} />
        </radialGradient>
        <radialGradient id={`glow${uid}`} cx="0.5" cy="0.35" r="0.7">
          <stop offset="0" stopColor={c1} stopOpacity={0.35} />
          <stop offset="1" stopColor={c1} stopOpacity={0} />
        </radialGradient>
        <filter id={`blur${uid}`}>
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width={W} height={H} fill={`url(#bg${uid})`} />
      <rect width={W} height={H} fill={`url(#glow${uid})`} />
      {scene}
    </svg>
  );
}
