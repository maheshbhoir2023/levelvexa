/**
 * Original cover art, drawn by code for each story (1600×900).
 * It uses abstract shapes only: no game logos, characters, screenshots or stock photos,
 * so there is nothing to license. The same seed always draws the same picture.
 */

export const ART_SCENES = ["skyline", "arena", "peaks", "circuit", "voxels"] as const;
export type ArtScene = (typeof ART_SCENES)[number];

const W = 1600;
const H = 900;

function seedFrom(text: string) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function rng(seed: number) {
  let t = seed;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (v: number) => v.toFixed(1);

export function renderArtwork(seedText: string, scene: ArtScene, hue: number): string {
  const r = rng(seedFrom(seedText));
  const between = (a: number, b: number) => a + r() * (b - a);
  const h1 = ((Math.round(hue) % 360) + 360) % 360;
  const h2 = (h1 + between(45, 110)) % 360;
  const c1 = `hsl(${h1},95%,65%)`;
  const c2 = `hsl(${n(h2)},92%,62%)`;
  const dark = (l: number) => `hsl(${h1},55%,${n(l)}%)`;
  const sunX = between(0.22, 0.78) * W;
  const sunY = between(230, 380);
  const out: string[] = [];

  // stars
  for (let i = 0; i < 90; i++) out.push(`<circle cx="${n(r() * W)}" cy="${n(r() * 560)}" r="${n(between(0.6, 2.4))}" fill="#fff" opacity="${n(between(0.15, 0.8))}"/>`);

  if (scene === "skyline") {
    out.push(`<circle cx="${n(sunX)}" cy="${n(sunY)}" r="${n(between(120, 200))}" fill="url(#sun)"/>`);
    for (const layer of [0, 1, 2]) {
      let x = -between(0, 80);
      while (x < W) {
        const w = between(60, 150) + layer * 10;
        const h = between(180, 480) - layer * 45;
        const y = H - h;
        out.push(`<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${dark(16 - layer * 5)}"${layer === 2 ? ` stroke="${c1}" stroke-opacity=".3"` : ""}/>`);
        if (layer && r() > 0.55) out.push(`<path d="M${n(x + w / 2)} ${n(y)}v-${n(between(25, 80))}" stroke="${c2}" stroke-width="3"/>`);
        if (layer) {
          for (let wy = y + 22; wy < H - 20; wy += 32) {
            for (let wx = x + 14; wx < x + w - 20; wx += 26) {
              if (r() > 0.66) out.push(`<rect x="${n(wx)}" y="${n(wy)}" width="10" height="14" fill="${r() > 0.5 ? c1 : c2}" opacity="${n(between(0.3, 0.95))}"/>`);
            }
          }
        }
        x += w + between(2, 22);
      }
    }
  } else if (scene === "arena") {
    const cx = W / 2 + between(-120, 120);
    for (let i = 0; i < 9; i++) {
      const top = between(0, W);
      out.push(`<polygon points="${n(top)},-20 ${n(cx + between(-500, 500))},760 ${n(cx + between(-500, 500))},760" fill="${i % 2 ? c1 : c2}" opacity="${n(between(0.1, 0.22))}"/>`);
    }
    for (let i = 0; i < 7; i++) out.push(`<ellipse cx="${n(cx)}" cy="700" rx="${160 + i * 115}" ry="${34 + i * 25}" fill="none" stroke="${i % 2 ? c2 : c1}" stroke-width="${n(7 - i * 0.8)}" opacity="${n(0.95 - i * 0.1)}"/>`);
    out.push(`<ellipse cx="${n(cx)}" cy="700" rx="150" ry="30" fill="url(#sun)"/>`);
    const spikes = Math.round(between(5, 9));
    for (let i = 0; i < spikes; i++) {
      const x = cx + (i - (spikes - 1) / 2) * 62;
      const h = between(140, 330);
      out.push(`<polygon points="${n(x)},${n(690 - h)} ${n(x + 22)},${n(690 - h * 0.55)} ${n(x + 10)},690 ${n(x - 10)},690 ${n(x - 22)},${n(690 - h * 0.55)}" fill="${i % 2 ? c1 : c2}" fill-opacity=".55" stroke="#fff" stroke-opacity=".5" stroke-width="2"/>`);
    }
  } else if (scene === "peaks") {
    out.push(`<circle cx="${n(sunX)}" cy="${n(sunY + 60)}" r="${n(between(150, 230))}" fill="url(#sun)"/>`);
    for (let layer = 0; layer < 5; layer++) {
      const base = 480 + layer * 95;
      const pts = [`0,${H}`];
      for (let x = 0; x <= W + 80; x += 80) pts.push(`${x},${n(base - between(0, 210 - layer * 30))}`);
      pts.push(`${W},${H}`);
      out.push(`<polygon points="${pts.join(" ")}" fill="${dark(24 - layer * 4.5)}" stroke="${layer % 2 ? c2 : c1}" stroke-opacity="${n(0.65 - layer * 0.1)}" stroke-width="2.5"/>`);
    }
  } else if (scene === "circuit") {
    for (let i = 0; i < 46; i++) {
      let x = Math.round(between(0, W / 40)) * 40;
      let y = Math.round(between(0, H / 40)) * 40;
      let d = `M${x} ${y}`;
      for (let s = 0; s < 4; s++) {
        const len = Math.round(between(1, 6)) * 40 * (r() > 0.5 ? 1 : -1);
        if (s % 2) y += len;
        else x += len;
        d += `L${x} ${y}`;
      }
      const c = r() > 0.5 ? c1 : c2;
      out.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${n(between(2, 5))}" stroke-linejoin="round" opacity="${n(between(0.25, 0.85))}"/><circle cx="${x}" cy="${y}" r="${n(between(5, 11))}" fill="${c}"/>`);
    }
    out.push(`<circle cx="${n(sunX)}" cy="${n(H / 2)}" r="210" fill="${dark(7)}" stroke="${c1}" stroke-width="6"/><circle cx="${n(sunX)}" cy="${n(H / 2)}" r="135" fill="url(#sun)"/>`);
  } else {
    out.push(`<circle cx="${n(sunX)}" cy="200" r="${n(between(90, 140))}" fill="url(#sun)"/>`);
    const s = 74;
    const phase = between(0, 6);
    for (let row = 0; row < 13; row++) {
      for (let col = -1; col < 13; col++) {
        const lift = Math.max(0, Math.round(1.8 + 2.2 * Math.sin(col * 0.7 + phase) * Math.cos(row * 0.5 + phase) + between(-0.8, 0.8)));
        const x = col * s * 2 + (row % 2) * s;
        const y = 440 + row * s * 0.5 - lift * 38;
        const top = r() > 0.9 ? c2 : dark(16 + lift * 6);
        out.push(
          `<polygon points="${n(x)},${n(y)} ${n(x + s)},${n(y + s / 2)} ${n(x + s)},${H} ${n(x)},${H}" fill="${dark(13)}"/>` +
            `<polygon points="${n(x + 2 * s)},${n(y)} ${n(x + s)},${n(y + s / 2)} ${n(x + s)},${H} ${n(x + 2 * s)},${H}" fill="${dark(8)}"/>` +
            `<polygon points="${n(x)},${n(y)} ${n(x + s)},${n(y - s / 2)} ${n(x + 2 * s)},${n(y)} ${n(x + s)},${n(y + s / 2)}" fill="${top}" stroke="${c1}" stroke-opacity=".45" stroke-width="2"/>`,
        );
      }
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
<linearGradient id="bg" x1="0" y1="0" x2="${n(between(0, 0.5))}" y2="1"><stop offset="0" stop-color="${dark(9)}"/><stop offset=".6" stop-color="hsl(${n(h2)},50%,13%)"/><stop offset="1" stop-color="#05040a"/></linearGradient>
<radialGradient id="sun"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="${c1}"/><stop offset="1" stop-color="${c2}" stop-opacity=".2"/></radialGradient>
<radialGradient id="glow" gradientUnits="userSpaceOnUse" cx="${n(sunX)}" cy="${n(sunY)}" r="900"><stop offset="0" stop-color="${c1}" stop-opacity=".42"/><stop offset="1" stop-color="${c1}" stop-opacity="0"/></radialGradient>
<linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop offset=".65" stop-color="#05040a" stop-opacity="0"/><stop offset="1" stop-color="#05040a" stop-opacity=".75"/></linearGradient>
</defs>
<rect width="${W}" height="${H}" fill="url(#bg)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
${out.join("\n")}
<rect width="${W}" height="${H}" fill="url(#fade)"/>
</svg>`;
}
