// Makes every image texture the site uses, from maths alone (no photos, no downloads), as PNG files.
//   node tools/make-textures.mjs <out-folder>
// tools/pack.py then turns them into the WebP files in assets/img and the embedded WebGL textures.
// All tiles repeat without a seam: the noise is built on a lattice that wraps at the tile size.
import zlib from 'node:zlib';
import fs from 'node:fs';
import path from 'node:path';

const OUT = process.argv[2];
if (!OUT) { console.error('usage: node make-textures.mjs <out-folder>'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

// ---------- PNG ----------
const CRC = new Uint32Array(256);
for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function writePNG(name, w, h, rgb) {            // rgb: Uint8Array w*h*3
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
  fs.writeFileSync(path.join(OUT, name), png);
  console.log(name, w + 'x' + h, (png.length / 1024).toFixed(0) + ' KB');
}

// ---------- maths ----------
const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
const mix = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mod = (a, n) => ((a % n) + n) % n;
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash2(x, y, s) { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; }
// value noise on a lattice that wraps every px,py cells
function vnoise(x, y, px, py, seed) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
  const x0 = mod(xi, px), x1 = (x0 + 1) % px, y0 = mod(yi, py), y1 = (y0 + 1) % py;
  return mix(mix(hash2(x0, y0, seed), hash2(x1, y0, seed), u), mix(hash2(x0, y1, seed), hash2(x1, y1, seed), u), v);
}
// fractal noise over the unit square, 0..1; fx,fy = cells across the tile at the first octave
function fbm(u, v, fx, fy, oct, seed, gain = 0.5) {
  let a = 0.5, s = 0, n = 0;
  for (let o = 0; o < oct; o++) { s += a * vnoise(u * fx, v * fy, fx, fy, seed + o * 31); n += a; a *= gain; fx *= 2; fy *= 2; }
  return s / n;
}
function field(w, h, fn) { const f = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) f[y * w + x] = fn(x, y, x / w, y / h); return f; }
// normals from a height field (wraps); returns Float32Array w*h*3, y pointing down the image
function normals(H, w, h, strength, wrapY = true) {
  const N = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const xl = H[y * w + mod(x - 1, w)], xr = H[y * w + mod(x + 1, w)];
    const yu = H[(wrapY ? mod(y - 1, h) : Math.max(y - 1, 0)) * w + x], yd = H[(wrapY ? mod(y + 1, h) : Math.min(y + 1, h - 1)) * w + x];
    let nx = -(xr - xl) * strength, ny = -(yd - yu) * strength, nz = 1;
    const l = Math.hypot(nx, ny, nz); const i = (y * w + x) * 3; N[i] = nx / l; N[i + 1] = ny / l; N[i + 2] = nz / l;
  }
  return N;
}
// stamps a soft dot into a wrapping field, keeping the largest value
function stamp(F, w, h, cx, cy, r, amp, wrapY = true) {
  const R = Math.ceil(r * 2.5), s2 = 2 * r * r;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const xx = Math.round(cx) + dx, yy = Math.round(cy) + dy;
    if (!wrapY && (yy < 0 || yy >= h)) continue;
    const ddx = xx - cx, ddy = yy - cy, v = amp * Math.exp(-(ddx * ddx + ddy * ddy) / s2);
    const i = mod(yy, h) * w + mod(xx, w); if (v > F[i]) F[i] = v;
  }
}
// random scratches: thin grooves, mostly along one direction, slightly curved
function scratches(w, h, count, seed, opt = {}) {
  const S = new Float32Array(w * h), r = rng(seed);
  const { bias = 0, spread = 0.5, lenMin = 0.04, lenMax = 0.5, wMin = 0.45, wMax = 1.6, wrapY = true } = opt;
  for (let i = 0; i < count; i++) {
    let x = r() * w, y = r() * h;
    let ang = r() < 0.75 ? bias + (r() - 0.5) * spread : r() * Math.PI;
    const len = (lenMin + Math.pow(r(), 2.2) * (lenMax - lenMin)) * w, wd = wMin + Math.pow(r(), 3) * (wMax - wMin), amp = 0.25 + r() * 0.75, curve = (r() - 0.5) * 0.004;
    for (let t = 0; t < len; t += 0.6) {
      const fade = Math.min(1, t / 12, (len - t) / 12);
      stamp(S, w, h, x, y, wd, amp * fade * (0.75 + 0.25 * r()), wrapY);
      x += Math.cos(ang) * 0.6; y += Math.sin(ang) * 0.6; ang += curve;
    }
  }
  return S;
}
const rgbOut = (w, h, fn) => { const o = new Uint8Array(w * h * 3); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x, y, y * w + x); const i = (y * w + x) * 3; o[i] = clamp(c[0]) * 255 + 0.5; o[i + 1] = clamp(c[1]) * 255 + 0.5; o[i + 2] = clamp(c[2]) * 255 + 0.5; } return o; };
const light = (N, i, L) => N[i * 3] * L[0] + N[i * 3 + 1] * L[1] + N[i * 3 + 2] * L[2];
const norm3 = (v) => { const l = Math.hypot(...v); return v.map((c) => c / l); };
const KEY = norm3([-0.45, -0.6, 0.66]);            // light from the upper left, the way the page lights its panels
const HALF = norm3([KEY[0], KEY[1], KEY[2] + 1]);

// ---------- 1. scratched steel plate: the WebGL material (normal + masks) and the dark panel tile ----------
{
  const W = 1024, H = 1024;
  const S = scratches(W, H, 190, 11, { bias: 0.05, spread: 0.7 });
  const pits = new Float32Array(W * H); { const r = rng(5); for (let i = 0; i < 320; i++) stamp(pits, W, H, r() * W, r() * H, 0.8 + Math.pow(r(), 3) * 3.2, 0.3 + r() * 0.7); }
  const dents = new Float32Array(W * H); { const r = rng(9); for (let i = 0; i < 9; i++) stamp(dents, W, H, r() * W, r() * H, 22 + r() * 46, 0.5 + r() * 0.5); }
  const streak = field(W, H, (x, y, u, v) => fbm(u, v, 5, 380, 2, 21) * 0.7 + fbm(u, v, 12, 900, 1, 22) * 0.3);
  const low = field(W, H, (x, y, u, v) => fbm(u, v, 3, 3, 4, 31));
  const mid = field(W, H, (x, y, u, v) => fbm(u, v, 24, 24, 4, 37));
  const fine = field(W, H, (x, y, u, v) => fbm(u, v, 160, 160, 2, 41));
  const hgt = field(W, H, (x, y) => { const i = y * W + x; return (fine[i] - 0.5) * 0.07 + (streak[i] - 0.5) * 0.14 + (low[i] - 0.5) * 0.9 - S[i] * 0.55 - pits[i] * 0.6 - dents[i] * 1.5; });
  const N = normals(hgt, W, H, 5.5);
  // normal map, y down the image like the height field
  writePNG('plate_n.png', W, H, rgbOut(W, H, (x, y, i) => [N[i * 3] * 0.5 + 0.5, N[i * 3 + 1] * 0.5 + 0.5, N[i * 3 + 2] * 0.5 + 0.5]));
  // masks: R tone and dirt, G roughness, B wear (scratches, speckle)
  const dirt = (i) => clamp(sstep(0.52, 0.8, low[i] * 0.6 + mid[i] * 0.4) + pits[i] * 0.8);
  writePNG('plate_arm.png', W, H, rgbOut(W, H, (x, y, i) => [
    clamp(0.55 + (low[i] - 0.5) * 0.5 + (mid[i] - 0.5) * 0.25 - dirt(i) * 0.3 + S[i] * 0.3),
    clamp(0.4 + (streak[i] - 0.5) * 0.3 + (mid[i] - 0.5) * 0.25 + dirt(i) * 0.3 - S[i] * 0.2),
    clamp(S[i] * 0.9 + sstep(0.72, 0.9, fine[i]) * 0.5 + sstep(0.62, 0.8, mid[i]) * 0.35),
  ]));
  // the dark gunmetal panel tile for CSS, lit from the upper left
  writePNG('metal-dark.png', W, H, rgbOut(W, H, (x, y, i) => {
    const d = light(N, i, KEY), sp = Math.pow(Math.max(light(N, i, HALF), 0), 60);
    const l = 0.082 + (low[i] - 0.5) * 0.05 + (streak[i] - 0.5) * 0.045 + (d - 0.66) * 0.16 + sp * 0.05 + S[i] * 0.05 - dirt(i) * 0.028;
    return [l * 0.93, l * 0.99, l * 1.13];
  }));
}

// ---------- 2. bright brushed steel, for the chrome lettering ----------
{
  const W = 512, H = 512;
  const S = scratches(W, H, 70, 51, { bias: 0, spread: 0.25, lenMax: 0.7, wMax: 1.1 });
  writePNG('metal-light.png', W, H, rgbOut(W, H, (x, y, i) => {
    const u = x / W, v = y / H;
    const st = fbm(u, v, 3, 256, 2, 61) * 0.65 + fbm(u, v, 9, 512, 1, 62) * 0.35, lo = fbm(u, v, 2, 2, 3, 63);
    const l = 0.74 + (st - 0.5) * 0.42 + (lo - 0.5) * 0.2 - S[i] * 0.22;
    return [l * 0.97, l * 1.0, l * 1.05];
  }));
}

// ---------- 3. carbon fibre, 2x2 twill ----------
{
  const T = 24, W = T * 4, H = T * 4;            // one weave repeat is four tows
  writePNG('carbon.png', W, H, rgbOut(W, H, (x, y) => {
    const cx = Math.floor(x / T), cy = Math.floor(y / T), fx = (x % T) / T, fy = (y % T) / T;
    const warp = mod(cx + cy, 4) < 2;                          // which tow is on top here
    const across = warp ? fx : fy, along = warp ? y : x;
    const round = Math.sin(across * Math.PI);                  // each tow is a shallow cylinder
    const fibre = 0.5 + 0.5 * Math.sin(across * Math.PI * 14 + hash2(cx, cy, 3) * 6);
    const gl = hash2(Math.floor(along / 3), warp ? cx : cy, 7);
    let l = (warp ? 0.105 : 0.06) + round * (warp ? 0.085 : 0.05) + fibre * 0.018 + gl * 0.012;
    l *= 0.55 + 0.45 * sstep(0, 0.12, Math.min(across, 1 - across));   // dark gap between tows
    return [l * 0.95, l, l * 1.1];
  }));
}

// ---------- 4. hexagonal mesh ----------
{
  const s = 60, W = 180, H = 208;                               // hex side 60 px: the pattern repeats every 3s by sqrt(3)s
  const hexDist = (x, y) => {                                   // distance to the nearest cell centre, in the hex metric
    const sy = H / 2, sx = W; let best = 1e9;
    for (const [ox, oy] of [[0, 0], [sx / 2, sy / 2]]) {
      const px = mod(x - ox + sx / 2, sx) - sx / 2, py = mod(y - oy + sy / 2, sy) - sy / 2;
      const ax = Math.abs(px), ay = Math.abs(py), d = Math.max(ax * 0.5 + ay * 0.8660254, ax);
      if (d < best) best = d;
    }
    return best;
  };
  const R = s * 0.8660254;                                      // inradius scale of a cell
  const hgt = field(W, H, (x, y) => sstep(R * 0.74, R * 0.9, hexDist(x, y)));     // 0 in the hole, 1 on the web
  const N = normals(hgt, W, H, 3.2);
  writePNG('hex.png', W, H, rgbOut(W, H, (x, y, i) => {
    const web = hgt[i], d = light(N, i, KEY), sp = Math.pow(Math.max(light(N, i, HALF), 0), 30);
    const g = fbm(x / W, y / H, 12, 14, 3, 71);
    const l = mix(0.016, 0.07 + (g - 0.5) * 0.03, web) + web * (d - 0.66) * 0.2 + sp * 0.07 * web;
    return [l * 0.95, l, l * 1.12];
  }));
}

// ---------- 5. tread plate ----------
{
  const C = 64, W = 256, H = 256;
  const S = scratches(W, H, 60, 81, { spread: 3, lenMax: 0.4, wMax: 1.2 });
  const hgt = field(W, H, (x, y, u, v) => {
    let hsum = 0;
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
      const cx = Math.floor(x / C) + ox, cy = Math.floor(y / C) + oy;
      const px = x - (cx + 0.5) * C, py = y - (cy + 0.5) * C, a = mod(cx + cy, 2) ? 0.7854 : -0.7854;
      const rx = px * Math.cos(a) + py * Math.sin(a), ry = -px * Math.sin(a) + py * Math.cos(a);
      hsum = Math.max(hsum, 1 - sstep(0.55, 1.0, Math.hypot(rx / 26, ry / 7.5)));
    }
    return hsum + (fbm(u, v, 40, 40, 3, 83) - 0.5) * 0.12 - S[y * W + x] * 0.25;
  });
  const N = normals(hgt, W, H, 2.4);
  writePNG('tread.png', W, H, rgbOut(W, H, (x, y, i) => {
    const d = light(N, i, KEY), sp = Math.pow(Math.max(light(N, i, HALF), 0), 24), g = fbm(x / W, y / H, 6, 6, 4, 85);
    const l = 0.07 + (g - 0.5) * 0.045 + (d - 0.66) * 0.24 + sp * 0.11 + S[i] * 0.04;
    return [l * 0.94, l, l * 1.12];
  }));
}

// ---------- 6. hazard stripes with chipped paint (repeats sideways only) ----------
{
  const W = 512, H = 96, P = 64;
  const S = scratches(W, H, 46, 91, { spread: 1.2, lenMax: 0.35, wMax: 1.3, wrapY: false });
  const chip = field(W, H, (x, y, u) => fbm(u, y / W, 10, 10, 5, 93, 0.58));
  const hgt = field(W, H, (x, y) => { const i = y * W + x; return sstep(0.62, 0.6, chip[i]) * 0.5 - S[i] * 0.4 + (fbm(x / W, y / W, 90, 90, 2, 95) - 0.5) * 0.08; });
  const N = normals(hgt, W, H, 2.6, false);
  writePNG('hazard.png', W, H, rgbOut(W, H, (x, y, i) => {
    const stripe = mod(x + y, P) < P / 2;
    const paint = stripe ? [1.0, 0.62, 0.06] : [0.055, 0.058, 0.066];
    const worn = clamp(sstep(0.585, 0.63, chip[i]) + S[i] * 1.3);                 // bare steel shows through
    const d = light(N, i, KEY), dirt = fbm(x / W, y / W, 5, 5, 4, 97), edge = sstep(0, 14, Math.min(y, H - 1 - y));
    const steel = 0.13 + (dirt - 0.5) * 0.08;
    const sh = (0.8 + (d - 0.66) * 0.9) * (0.62 + 0.38 * edge) * (0.82 + (dirt - 0.5) * 0.5);
    return [mix(paint[0], steel * 0.95, worn) * sh, mix(paint[1], steel, worn) * sh, mix(paint[2], steel * 1.1, worn) * sh];
  }));
}

// ---------- 7. grime overlay (mid grey = no change) and film grain ----------
{
  const W = 1024, H = 1024;
  const S = scratches(W, H, 120, 101, { spread: 3.1, lenMax: 0.3, wMax: 1.0 });
  writePNG('grunge.png', W, H, rgbOut(W, H, (x, y, i) => {
    const u = x / W, v = y / H;
    const cloud = fbm(u, v, 4, 4, 6, 103, 0.55), drip = fbm(u, v, 90, 5, 3, 105), speck = sstep(0.8, 0.95, fbm(u, v, 140, 140, 2, 107));
    const l = 0.5 + (cloud - 0.5) * 0.75 + (drip - 0.5) * 0.22 * sstep(0.45, 0.7, cloud) - speck * 0.25 + S[i] * 0.3;
    return [l, l, l];
  }));
  const G = 256, r = rng(111);
  writePNG('grain.png', G, G, rgbOut(G, G, () => { const l = 0.5 + (r() + r() + r() - 1.5) * 0.36; return [l, l, l]; }));
}
console.log('done');
