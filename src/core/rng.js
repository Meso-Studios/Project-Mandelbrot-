// Deterministic randomness. Everything in a universe is derived from its seed by hashing
// a path (seed -> galaxy -> star -> planet -> ...). Nothing is stored, nothing is authored.

/** 32-bit avalanche mixer (PCG-style). Mirrored bit-for-bit in GLSL (see gfx/glsl.js). */
export function pcg(v) {
  v = (Math.imul(v >>> 0, 747796405) + 2891336453) >>> 0;
  const w = Math.imul(((v >>> ((v >>> 28) + 4)) ^ v) >>> 0, 277803737) >>> 0;
  return ((w >>> 22) ^ w) >>> 0;
}
export function hash2(a, b) { return pcg((pcg(a) ^ (b >>> 0)) >>> 0); }
export function hash3(a, b, c) { return pcg((hash2(a, b) ^ (c >>> 0)) >>> 0); }
export function hash4(a, b, c, d) { return pcg((hash3(a, b, c) ^ (d >>> 0)) >>> 0); }
export const u01 = (h) => (h >>> 0) / 4294967296;

export function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return pcg(h);
}

/** Split a possibly huge integer id (up to 2^53) into two words before hashing. */
export function hashId(seed, id) {
  return hash3(seed, id >>> 0, Math.floor(id / 4294967296) >>> 0);
}

/** sfc32 stream with the distributions physics needs. */
export class Rng {
  constructor(seed) {
    this.a = pcg(seed); this.b = pcg(seed ^ 0x9e3779b9); this.c = pcg(seed ^ 0x243f6a88); this.d = 1;
    this.spare = null;
    for (let i = 0; i < 12; i++) this.u32();
  }
  u32() {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }
  next() { return this.u32() / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(n) { return Math.floor(this.next() * n); }
  chance(p) { return this.next() < p; }
  pick(arr) { return arr[this.int(arr.length)]; }
  logRange(a, b) { return Math.exp(this.range(Math.log(a), Math.log(b))); }
  normal(mu = 0, sd = 1) {
    if (this.spare !== null) { const s = this.spare; this.spare = null; return mu + sd * s; }
    let u, v, s;
    do { u = 2 * this.next() - 1; v = 2 * this.next() - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    this.spare = v * m;
    return mu + sd * u * m;
  }
  lognormal(median, sigmaDex) { return median * Math.pow(10, this.normal(0, sigmaDex)); }
  exponential(rate) { return -Math.log(1 - this.next()) / rate; }
  rayleigh(s) { return s * Math.sqrt(-2 * Math.log(1 - this.next())); }
  poisson(lam) {
    if (lam <= 0) return 0;
    if (lam > 40) return Math.max(0, Math.round(this.normal(lam, Math.sqrt(lam))));
    const L = Math.exp(-lam); let k = 0, p = 1;
    do { k++; p *= this.next(); } while (p > L);
    return k - 1;
  }
  gamma(k, theta = 1) {
    if (k < 1) return this.gamma(k + 1, theta) * Math.pow(this.next(), 1 / k);
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = this.normal(); v = 1 + c * x; } while (v <= 0);
      v = v * v * v;
      const u = this.next();
      if (u < 1 - 0.0331 * x ** 4 || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v * theta;
    }
  }
  beta(a, b) { const x = this.gamma(a), y = this.gamma(b); return x / (x + y); }
  unitVec() {
    const z = this.range(-1, 1), p = this.range(0, 2 * Math.PI), r = Math.sqrt(1 - z * z);
    return [r * Math.cos(p), r * Math.sin(p), z];
  }
}

/** A brand-new random seed from the operating system's entropy pool. */
export function freshSeed() {
  const b = new Uint32Array(1);
  globalThis.crypto.getRandomValues(b);
  return b[0] >>> 0;
}
