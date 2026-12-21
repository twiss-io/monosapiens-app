/**
 * One-off analysis of the figure still (CPU, about 6 ms), used by the living idle:
 *  - map: RGBA8 at 192 px wide, y down (sample with the still's uv): r,g = fold tangent (cos, sin of the local fold direction, scaled by how clear the direction is, 0.5 = none),
 *    b = how far inside the body (a wide blur of the silhouette: 1 deep inside, 0 outside), a = a blurred luminance (the height of the silk: bright = near the viewer).
 *  - lut: float RGBA, 512 x 1: where particles are released. Entries 0..339 sit on the outline (shoulders, neck, back of the head), 340..511 on the fold edges inside.
 *    r,g = uv of the point, b,a = the unit direction pointing away from the body there (outline) or away from the chest (fold edge).
 */
import * as THREE from 'three';

export const LUT_N = 512, LUT_EDGE = 340;
/** extra box-blur radius (texels of the 192 px map, applied twice) of the fold axis the ripple uses */
const RIP_R = Number(new URLSearchParams(location.search).get('srr') ?? 5);

function box(src: Float32Array, W: number, H: number, R: number): Float32Array {
  const tmp = new Float32Array(W * H), out = new Float32Array(W * H);
  for (let y = 0; y < H; y++) { let a = 0; for (let x = -R; x <= R; x++) a += src[y * W + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { tmp[y * W + x] = a / (2 * R + 1); a += src[y * W + Math.min(W - 1, x + R + 1)] - src[y * W + Math.max(0, x - R)]; } }
  for (let x = 0; x < W; x++) { let a = 0; for (let y = -R; y <= R; y++) a += tmp[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { out[y * W + x] = a / (2 * R + 1); a += tmp[Math.min(H - 1, y + R + 1) * W + x] - tmp[Math.max(0, y - R) * W + x]; } }
  return out;
}

export interface FigMaps { map: THREE.DataTexture; dir: THREE.DataTexture; lut: THREE.DataTexture; cx: number; cy: number }

export function buildFigMaps(img: HTMLImageElement, seed = 31): FigMaps {
  const W = 192, H = Math.round((W * img.height) / img.width);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D; x.drawImage(img, 0, 0, W, H);
  const px = x.getImageData(0, 0, W, H).data; const L = new Float32Array(W * H), S = new Float32Array(W * H);
  for (let k = 0; k < W * H; k++) { const l = (0.3 * px[k * 4] + 0.59 * px[k * 4 + 1] + 0.11 * px[k * 4 + 2]) / 255; L[k] = l; const t = Math.min(1, Math.max(0, (l - 0.05) / 0.13)); S[k] = t * t * (3 - 2 * t); }
  const Lb = box(box(L, W, H, 1), W, H, 1), body = box(box(S, W, H, 5), W, H, 5), Sb = box(S, W, H, 2), height = box(box(L, W, H, 5), W, H, 5);
  // structure tensor of the (lightly blurred) luminance: the fold direction is perpendicular to the gradient
  const gxx = new Float32Array(W * H), gxy = new Float32Array(W * H), gyy = new Float32Array(W * H);
  for (let yy = 1; yy < H - 1; yy++) for (let xx = 1; xx < W - 1; xx++) { const k = yy * W + xx; const gx = Lb[k + 1] - Lb[k - 1], gy = Lb[k + W] - Lb[k - W]; gxx[k] = gx * gx; gxy[k] = gx * gy; gyy[k] = gy * gy; }
  const Txx = box(gxx, W, H, 4), Txy = box(gxy, W, H, 4), Tyy = box(gyy, W, H, 4);
  const d = new Uint8Array(W * H * 4);
  for (let yy = 0; yy < H; yy++) for (let xx = 0; xx < W; xx++) {
    const k = yy * W + xx; const a = Txx[k], b = Txy[k], cc = Tyy[k];
    const ang = 0.5 * Math.atan2(2 * b, a - cc);   // dominant gradient direction; the tangent is +90 deg
    const tr = a + cc, diff = Math.hypot(a - cc, 2 * b); const coh = tr > 1e-6 ? diff / tr : 0;   // 0 = no clear direction
    const tx = -Math.sin(ang) * coh, ty = Math.cos(ang) * coh;
    const o = k * 4; d[o] = Math.round((tx * 0.5 + 0.5) * 255); d[o + 1] = Math.round((ty * 0.5 + 0.5) * 255); d[o + 2] = Math.round(Math.min(1, body[k] * 1.25) * 255); d[o + 3] = Math.round(Math.min(1, height[k] * 1.8) * 255);
  }
  const map = new THREE.DataTexture(d, W, H, THREE.RGBAFormat); map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearFilter; map.wrapS = map.wrapT = THREE.ClampToEdgeWrapping; map.needsUpdate = true;
  // dir: the fold axis as a DOUBLE-ANGLE vector (cos 2t, sin 2t) times the clarity, so it has no sign: a direction (t) and its opposite (t + 180 deg) are the same fold axis, and bilinear sampling never passes through a
  // zero between two texels that point opposite ways (that zero was a hairline of extreme shear in the silk motion: the dark jagged cracks). rg = the axis the folds themselves follow (the flow), ba = the same, blurred
  // wider, for the cross-fold ripple (its displacement changes over a long distance, so nothing is stretched or torn).
  const dd = new Uint8Array(W * H * 4);
  { const nx = new Float32Array(W * H), ny = new Float32Array(W * H), tr = new Float32Array(W * H);
    for (let k = 0; k < W * H; k++) { nx[k] = Txx[k] - Tyy[k]; ny[k] = 2 * Txy[k]; tr[k] = Txx[k] + Tyy[k]; }
    const pack = (a: Float32Array, b: Float32Array, c: Float32Array, ch: number): void => {
      for (let k = 0; k < W * H; k++) { const m = 1 / (c[k] + 2e-5); const cx = Math.max(-1, Math.min(1, -a[k] * m)), cy = Math.max(-1, Math.min(1, -b[k] * m)); dd[k * 4 + ch] = Math.round((cx * 0.5 + 0.5) * 255); dd[k * 4 + ch + 1] = Math.round((cy * 0.5 + 0.5) * 255); }
    };
    pack(nx, ny, tr, 0); pack(box(box(nx, W, H, RIP_R), W, H, RIP_R), box(box(ny, W, H, RIP_R), W, H, RIP_R), box(box(tr, W, H, RIP_R), W, H, RIP_R), 2); }
  const dir = new THREE.DataTexture(dd, W, H, THREE.RGBAFormat); dir.magFilter = THREE.LinearFilter; dir.minFilter = THREE.LinearFilter; dir.wrapS = dir.wrapT = THREE.ClampToEdgeWrapping; dir.needsUpdate = true;
  // release points
  let s = seed; const rnd = (): number => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const edge: number[] = [], fold: number[] = []; const CX = 0.44 * W, CY = 0.6 * H;
  const bsb = box(S, W, H, 6);   // a wider blur: its gradient points into the body
  for (let yy = 3; yy < H - 3; yy++) for (let xx = 3; xx < W - 3; xx++) {
    const k = yy * W + xx, v = yy / H;
    if (v > 0.86) continue;
    if (Sb[k] > 0.35 && Sb[k] < 0.75 && L[k] > 0.1) edge.push(k);   // the outline: where the silhouette crosses its half level
    else if (Sb[k] > 0.98 && L[k] > 0.3) { const g = Math.hypot(Lb[k + 1] - Lb[k - 1], Lb[k + W] - Lb[k - W]); if (g > 0.09 && Math.hypot(xx - CX, yy - CY) > 0.1 * H) fold.push(k); }   // a crisp fold edge, away from the chest
  }
  const lut = new Float32Array(LUT_N * 4);
  const put = (i: number, k: number, outline: boolean): void => {
    const xx = k % W, yy = (k / W) | 0; let nx: number, ny: number;
    if (outline) { nx = -(bsb[k + 3] - bsb[k - 3]); ny = -(bsb[k + 3 * W] - bsb[k - 3 * W]); } else { nx = xx - CX; ny = (yy - CY) * (W / H); }
    const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m;
    lut[i * 4] = (xx + 0.5) / W; lut[i * 4 + 1] = (yy + 0.5) / H; lut[i * 4 + 2] = nx; lut[i * 4 + 3] = ny;
  };
  for (let i = 0; i < LUT_EDGE; i++) put(i, edge.length ? edge[Math.floor(rnd() * edge.length)] : (H >> 1) * W + (W >> 1), true);
  for (let i = LUT_EDGE; i < LUT_N; i++) put(i, fold.length ? fold[Math.floor(rnd() * fold.length)] : (H >> 1) * W + (W >> 1), false);
  const lt = new THREE.DataTexture(lut, LUT_N, 1, THREE.RGBAFormat, THREE.FloatType); lt.magFilter = THREE.NearestFilter; lt.minFilter = THREE.NearestFilter; lt.needsUpdate = true;
  return { map, dir, lut: lt, cx: 0.44, cy: 0.62 };
}
