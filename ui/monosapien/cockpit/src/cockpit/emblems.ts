/**
 * The twelve pillar emblems of the champagne look. Each one is drawn in code (paths and shapes on a 256 x 256 canvas) and then sampled to
 * particles: the brighter the pixel, the more particles land on it. Nothing is an image file. Index = pillar id - 1 (flywheel order):
 * Faith flame, Identity fingerprint spiral, Health heartbeat line, Time hourglass, People three linked rings, Learning open book,
 * Career rising stepped path, Brand eight-point star burst, Work gear, Finance stack of coins, Lifestyle sun over a wave, Legacy tree.
 * Output units: x, y in -1..1 over the 256 px canvas (y up), so an emblem of "scale" S px spans about +/- 0.78 S around its centre.
 */
type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const W = 4.2;   // fine line weight on the 256 px canvas
const circ = (c: C, x: number, y: number, r: number, w = W, a = 1): void => { c.globalAlpha = a; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke(); c.globalAlpha = 1; };
const poly = (c: C, pts: number[][], w = W, a = 1): void => { c.globalAlpha = a; c.lineWidth = w; c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.stroke(); c.globalAlpha = 1; };
const para = (c: C, f: (t: number) => number[], t0: number, t1: number, n: number, w = W, a = 1): void => { c.globalAlpha = a; c.lineWidth = w; c.beginPath(); for (let k = 0; k <= n; k++) { const p = f(t0 + ((t1 - t0) * k) / n); k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]); } c.stroke(); c.globalAlpha = 1; };
const ngon = (n: number, r: number, rot = -Math.PI / 2): number[][] => Array.from({ length: n }, (_, k) => [128 + Math.cos(rot + (k * TAU) / n) * r, 128 + Math.sin(rot + (k * TAU) / n) * r]);
/** a star polygon {n/k} */
const star = (c: C, n: number, k: number, r: number, w = W): void => { const p = ngon(n, r); c.lineWidth = w; c.beginPath(); for (let i = 0; i <= n; i++) { const q = p[(i * k) % n]; i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]); } c.stroke(); };

/** Twelve abstract fine-line geometries (index = pillar id - 1). No icons: rings, star polygons, a knot, a lattice sphere, orbits, a spiral. */
const DRAW: Array<(c: C) => void> = [
  // 0 Faith (neutral form, 10 Dec: no hexagram, no flower of life): three nested arcs rising from a horizon line, one point at their centre
  (c) => { [0, 1, 2].forEach((k) => { const r = 36 + k * 32; c.lineWidth = W; c.globalAlpha = 1 - k * 0.12; c.beginPath(); c.arc(128, 172, r, Math.PI, TAU); c.stroke(); }); c.globalAlpha = 1; c.lineWidth = W; c.beginPath(); c.moveTo(20, 172); c.lineTo(236, 172); c.stroke(); circ(c, 128, 172, 5, 4); },
  // 1 Identity: nine offset circles that make a rosette
  (c) => { for (let k = 0; k < 9; k++) { const a = (k * TAU) / 9; circ(c, 128 + Math.cos(a) * 26, 128 + Math.sin(a) * 26, 72, 3.4, 0.9); } circ(c, 128, 128, 5, 4); },
  // 2 Health: nested breathing circles, calm and concentric
  (c) => { circ(c, 128, 128, 106); circ(c, 128, 128, 80, 3.8, 0.85); circ(c, 128, 128, 56, 3.8, 0.7); circ(c, 128, 128, 32, 3.8, 0.55); circ(c, 128, 128, 6, 4); },
  // 3 Time (red): a spiral that tightens to the centre, with a thin outer ring
  (c) => { para(c, (t) => [128 + Math.cos(t) * (4 + t * 6.2), 128 + Math.sin(t) * (4 + t * 6.2)], 0, 16, 220, 4.4); circ(c, 128, 128, 108, 3, 0.55); },
  // 4 People: three interlocking rings
  (c) => { circ(c, 128, 94, 58); circ(c, 94, 154, 58); circ(c, 162, 154, 58); },
  // 5 Learning: a lattice sphere (outline, parallels, meridians)
  (c) => { circ(c, 128, 128, 104); for (const y of [-62, -31, 0, 31, 62]) { const rx = Math.sqrt(104 * 104 - y * y); c.lineWidth = 3.2; c.beginPath(); c.ellipse(128, 128 + y, rx, rx * 0.16, 0, 0, TAU); c.stroke(); } for (let k = 1; k < 4; k++) { c.lineWidth = 3.2; c.beginPath(); c.ellipse(128, 128, 104 * Math.cos((k * Math.PI) / 8 * 1.0 + 0.0) * 1, 104, 0, 0, TAU); c.stroke(); } },
  // 6 Career: a seven-point star {7/3}
  (c) => { star(c, 7, 3, 106); circ(c, 128, 128, 112, 3, 0.45); },
  // 7 Brand: a trefoil knot drawn as several fine parallel lines
  (c) => { for (let o = -1; o <= 1; o++) para(c, (t) => { const r = 54 + 24 * Math.cos(3 * t) + o * 7; return [128 + Math.cos(2 * t) * r * 1.0 + 0, 128 + Math.sin(2 * t) * r + 0]; }, 0, TAU, 240, 4, 0.95); },
  // 8 Work: a spirograph rosette (hypotrochoid)
  (c) => { para(c, (t) => { const R = 100, r = 28, d = 62; return [128 + (R - r) * Math.cos(t) + d * Math.cos(((R - r) / r) * t), 128 + (R - r) * Math.sin(t) - d * Math.sin(((R - r) / r) * t)]; }, 0, TAU * 7, 900, 3.6); circ(c, 128, 128, 112, 3.4, 0.5); },
  // 9 Finance: nested squares, each turned a little
  (c) => { for (let k = 0; k < 5; k++) poly(c, ngon(4, 104 - k * 18, -Math.PI / 4 + k * 0.2), 4, 1 - k * 0.08); },
  // 10 Lifestyle: three interlaced figure-eights
  (c) => { for (let k = 0; k < 3; k++) { c.save(); c.translate(128, 128); c.rotate((k * Math.PI) / 3); c.translate(-128, -128); para(c, (t) => [128 + 102 * Math.cos(t) / (1 + Math.sin(t) ** 2), 128 + 102 * Math.sin(t) * Math.cos(t) / (1 + Math.sin(t) ** 2)], 0, TAU, 160, W); c.restore(); } },
  // 11 Legacy: the flower of life, seven circles
  (c) => { circ(c, 128, 128, 40); for (let k = 0; k < 6; k++) circ(c, 128 + Math.cos((k * TAU) / 6) * 40, 128 + Math.sin((k * TAU) / 6) * 40, 40, W, 0.95); circ(c, 128, 128, 104, 3.2, 0.7); },
];

export interface EmblemPoints { pos: Float32Array; info: Float32Array; n: number }
function rng(seed: number): () => number { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** Draw emblem `i` (0..11) into a fresh 256 px canvas (white on transparent). Exposed so the shapes can be inspected. */
export function drawEmblem(i: number, px = 256): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = px; const c = cv.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  c.scale(px / 256, px / 256); c.fillStyle = '#fff'; c.strokeStyle = '#fff'; c.lineCap = 'round'; c.lineJoin = 'round'; DRAW[i](c); return cv;
}
/**
 * The same drawing as crisp vector: a tiny recorder that implements the canvas calls DRAW uses and writes SVG paths (viewBox 0 0 256 256),
 * so the overview tiles are real vector line art at any pixel ratio, never a sampled or bloomed bitmap.
 */
export function emblemSVG(i: number, weight = 1): string {
  type M = [number, number, number, number, number, number];
  let m: M = [1, 0, 0, 1, 0, 0]; const stack: M[] = []; let d = '', lw = W, ga = 1; const out: string[] = [];
  const tp = (x: number, y: number): string => `${(m[0] * x + m[2] * y + m[4]).toFixed(2)} ${(m[1] * x + m[3] * y + m[5]).toFixed(2)}`;
  const curve = (f: (t: number) => [number, number], a0: number, a1: number, n: number, first: boolean): void => { for (let k = 0; k <= n; k++) { const [x, y] = f(a0 + ((a1 - a0) * k) / n); d += (k === 0 && first ? 'M' : 'L') + tp(x, y); } };
  const rec = {
    set lineWidth(v: number) { lw = v; }, get lineWidth(): number { return lw; },
    set globalAlpha(v: number) { ga = v; }, get globalAlpha(): number { return ga; },
    lineCap: 'round', lineJoin: 'round', fillStyle: '#fff', strokeStyle: '#fff',
    beginPath(): void { d = ''; }, closePath(): void { d += 'Z'; },
    moveTo(x: number, y: number): void { d += 'M' + tp(x, y); }, lineTo(x: number, y: number): void { d += (d ? 'L' : 'M') + tp(x, y); },
    arc(x: number, y: number, r: number, a0: number, a1: number): void { curve((t) => [x + Math.cos(t) * r, y + Math.sin(t) * r], a0, a1, Math.max(24, Math.round(r * 1.2)), !d || d.endsWith('Z')); },
    ellipse(x: number, y: number, rx: number, ry: number, rot: number, a0: number, a1: number): void { const cr = Math.cos(rot), sr = Math.sin(rot); curve((t) => { const ex = Math.cos(t) * rx, ey = Math.sin(t) * ry; return [x + ex * cr - ey * sr, y + ex * sr + ey * cr]; }, a0, a1, 96, !d || d.endsWith('Z')); },
    stroke(): void { if (d) out.push(`<path d="${d}" stroke-width="${(lw * weight).toFixed(2)}"${ga < 1 ? ` opacity="${ga.toFixed(2)}"` : ''}/>`); },
    save(): void { stack.push([...m] as M); }, restore(): void { m = stack.pop() ?? [1, 0, 0, 1, 0, 0]; },
    translate(x: number, y: number): void { m = [m[0], m[1], m[2], m[3], m[4] + m[0] * x + m[2] * y, m[5] + m[1] * x + m[3] * y]; },
    rotate(a: number): void { const c = Math.cos(a), s = Math.sin(a); m = [m[0] * c + m[2] * s, m[1] * c + m[3] * s, m[2] * c - m[0] * s, m[3] * c - m[1] * s, m[4], m[5]]; },
  };
  DRAW[i](rec as unknown as C);
  return `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${out.join('')}</g>`;
}
/**
 * Sample n particles for the emblem. info = (rnd, weight, rnd2, emblem index). Weight is the pixel brightness (1 on a stroke, lower on fills);
 * about 12 % of the particles are loose "dust" scattered a few pixels off the shape so the edge glows instead of cutting.
 */
export function emblemPoints(i: number, n: number): EmblemPoints {
  const cv = drawEmblem(i); const d = (cv.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, 256, 256).data; const cdf = new Float64Array(65536); let sum = 0;
  for (let k = 0; k < 65536; k++) { sum += d[k * 4 + 3] / 255; cdf[k] = sum; }
  const r = rng(9001 + i * 77); const pos = new Float32Array(n * 3), info = new Float32Array(n * 4);
  for (let p = 0; p < n; p++) {
    const t = r() * sum; let lo = 0, hi = 65535; while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < t) lo = m + 1; else hi = m; }
    const dust = r() < 0.05; const jx = dust ? (r() - 0.5) * 12 : 0, jy = dust ? (r() - 0.5) * 12 : 0;
    const px = (lo % 256) + r() + jx, py = Math.floor(lo / 256) + r() + jy; const w = d[lo * 4 + 3] / 255;
    pos[p * 3] = (px - 128) / 128; pos[p * 3 + 1] = -(py - 128) / 128; pos[p * 3 + 2] = (r() - 0.5) * 0.04;
    info[p * 4] = r(); info[p * 4 + 1] = dust ? 0.3 : 0.55 + 0.45 * w; info[p * 4 + 2] = r(); info[p * 4 + 3] = i;
  }
  return { pos, info, n };
}
