import { WORLD } from './config.js';

// Ground texture: fractal Perlin noise rendered once at boot into an offscreen
// canvas (1 sample per SCALE world px, smoothed up when drawn), so the per-frame
// cost is a single drawImage.
const SCALE = 4;
const SEED = 1337; // fixed: the ground looks the same every run

// Color stops from low to high noise value: moss -> grass -> dry grass -> dirt.
const STOPS = [
  [0.00, [0x23, 0x28, 0x1e]],
  [0.40, [0x2c, 0x33, 0x22]],
  [0.58, [0x3b, 0x3a, 0x26]],
  [0.78, [0x46, 0x40, 0x2c]],
  [1.00, [0x51, 0x47, 0x33]],
];

function mulberry32(seed) {
  let a = seed;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Classic 2D Perlin noise over a shuffled permutation table.
function makePerlin(seed) {
  const rand = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];

  const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  const grad = (h, x, y) => {
    switch (h & 7) {
      case 0: return x + y;  case 1: return x - y;
      case 2: return -x + y; case 3: return -x - y;
      case 4: return x;      case 5: return -x;
      case 6: return y;      default: return -y;
    }
  };

  return (x, y) => {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    x -= Math.floor(x); y -= Math.floor(y);
    const u = fade(x), v = fade(y);
    const aa = perm[perm[X] + Y], ab = perm[perm[X] + Y + 1];
    const ba = perm[perm[X + 1] + Y], bb = perm[perm[X + 1] + Y + 1];
    return lerp(
      lerp(grad(aa, x, y), grad(ba, x - 1, y), u),
      lerp(grad(ab, x, y - 1), grad(bb, x - 1, y - 1), u),
      v,
    );
  };
}

function colorAt(t) {
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    if (t <= t1 || i === STOPS.length - 1) {
      const [t0, c0] = STOPS[i - 1];
      const f = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      return [
        c0[0] + (c1[0] - c0[0]) * f,
        c0[1] + (c1[1] - c0[1]) * f,
        c0[2] + (c1[2] - c0[2]) * f,
      ];
    }
  }
}

let tex = null;

export function initTerrain() {
  const noise = makePerlin(SEED);
  const w = Math.ceil(WORLD.w / SCALE), h = Math.ceil(WORLD.h / SCALE);
  tex = document.createElement('canvas');
  tex.width = w;
  tex.height = h;
  const ctx = tex.getContext('2d');
  const img = ctx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // 4-octave fBm, mapped from roughly [-1,1] to [0,1]
      let v = 0, amp = 1, freq = 0.015, norm = 0;
      for (let o = 0; o < 4; o++) {
        v += noise(x * freq, y * freq) * amp;
        norm += amp;
        amp *= 0.5;
        freq *= 2;
      }
      const [r, g, b] = colorAt(v / norm * 0.5 + 0.5);
      const i = (y * w + x) * 4;
      img.data[i] = r;
      img.data[i + 1] = g;
      img.data[i + 2] = b;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
}

export function drawTerrain(ctx) {
  ctx.drawImage(tex, 0, 0, WORLD.w, WORLD.h);
}
