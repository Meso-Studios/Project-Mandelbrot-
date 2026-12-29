// SYSTEM 7 - Gravity. Particle-mesh N-body in D dimensions (2 to 5): Gaussian random field -> Zel'dovich start ->
// symplectic kick-drift-kick with an FFT Poisson solver. The cosmic web is not drawn, it falls together.
// SYSTEM 8 - Galaxies. Sub-halo abundance matching: tracers sitting in collapsed matter become galaxies.
import { pcg, hash2, u01, Rng } from '../core/rng.js';
import { clamp } from '../core/units.js';

class FFT {
  constructor(n) {
    this.n = n; this.cos = new Float64Array(n / 2); this.sin = new Float64Array(n / 2); this.rev = new Uint32Array(n);
    for (let i = 0; i < n / 2; i++) { this.cos[i] = Math.cos(2 * Math.PI * i / n); this.sin[i] = Math.sin(2 * Math.PI * i / n); }
    const b = Math.log2(n);
    for (let i = 0; i < n; i++) { let r = 0; for (let j = 0; j < b; j++) if (i & (1 << j)) r |= 1 << (b - 1 - j); this.rev[i] = r; }
    this.re = new Float64Array(n); this.im = new Float64Array(n);
  }
  run(sign) {
    const { n, re, im, cos, sin } = this;
    for (let s = 2; s <= n; s <<= 1) {
      const h = s >> 1, st = n / s;
      for (let i = 0; i < n; i += s) for (let j = 0, k = 0; j < h; j++, k += st) {
        const a = i + j, b = a + h, wr = cos[k], wi = sign * sin[k];
        const xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
      }
    }
  }
}
/** In-place complex FFT over an n^D grid. sign -1 forward, +1 inverse (unnormalised). */
export function fftn(re, im, n, D, sign, plan = new FFT(n)) {
  const N = n ** D, { re: a, im: b, rev } = plan;
  for (let ax = 0, stride = 1; ax < D; ax++, stride *= n) {
    const block = stride * n;
    for (let base = 0; base < N; base += block) for (let o = 0; o < stride; o++) {
      const s = base + o;
      for (let i = 0, p = s; i < n; i++, p += stride) { const r = rev[i]; a[r] = re[p]; b[r] = im[p]; }
      plan.run(sign);
      for (let i = 0, p = s; i < n; i++, p += stride) { re[p] = a[i]; im[p] = b[i]; }
    }
  }
}
const gammaHalf = (D) => { let g = D % 2 ? Math.sqrt(Math.PI) : 1, x = D % 2 ? 0.5 : 1; while (x < D / 2 - 1e-9) { g *= x; x += 1; } return g; };

export const GRID = {            // mesh cells per side for each dimension and graphics setting
  2: [256, 512, 1024], 3: [64, 64, 128], 4: [16, 16, 32], 5: [8, 8, 8],
};

/**
 * Run the simulation. Calls out(i, snapshot) as each snapshot completes.
 * Positions are returned as fractions of the box in Uint16 (first four axes) plus axes 5-6 in `ext`.
 */
export function simulate({ cosmo, seed, D, quality, box = 140, nsnap = 12, tracers = 1, progress = () => {}, snapshot }) {
  const n = GRID[D][quality], N = n ** D, plan = new FFT(n), L = box;              // box in Mpc/h
  const dk = 2 * Math.PI / L;
  const re = new Float32Array(N), im = new Float32Array(N);
  // White noise, one deviate per cell, from the universe's seed
  for (let i = 0; i < N; i++) {
    const a = u01(hash2(seed, i * 2)), b = u01(hash2(seed, i * 2 + 1));
    re[i] = Math.sqrt(-2 * Math.log(a + 1e-12)) * Math.cos(2 * Math.PI * b);
  }
  fftn(re, im, n, D, -1, plan);
  const SD = 2 * Math.PI ** (D / 2) / gammaHalf(D), idx = new Int32Array(D);
  const wave = (i) => { let q = i, k2 = 0; for (let d = 0; d < D; d++) { let m = q % n; q = (q / n) | 0; if (m > n / 2) m -= n; idx[d] = m; k2 += m * m; } return k2; };
  const tab = new Float64Array(2048);                                            // tabulate sqrt(P_D) in ln k
  const lk0 = Math.log(dk * 0.9), lk1 = Math.log(dk * n * Math.sqrt(D));
  for (let i = 0; i < 2048; i++) {
    const k = Math.exp(lk0 + (lk1 - lk0) * i / 2047), D2 = k ** 3 * cosmo.P(k) / (2 * Math.PI ** 2);
    tab[i] = Math.sqrt(D2 * (2 * Math.PI) ** D / (SD * k ** D) * N / L ** D);
  }
  for (let i = 0; i < N; i++) {
    const k2 = wave(i); if (!k2) { re[i] = im[i] = 0; continue; }
    const s = tab[Math.min(2047, Math.round((Math.log(dk * Math.sqrt(k2)) - lk0) / (lk1 - lk0) * 2047))];
    re[i] *= s; im[i] *= s;
  }
  // Zel'dovich displacement: psi_k = i k / k^2 * delta_k   (two real fields per transform)
  const psi = [];
  for (let ax = 0; ax < D; ax += 2) {
    const a = new Float32Array(N), b = new Float32Array(N), two = ax + 1 < D;
    for (let i = 0; i < N; i++) {
      const k2 = wave(i); if (!k2) continue;
      const kx = idx[ax] === n / 2 ? 0 : idx[ax], ky = two ? (idx[ax + 1] === n / 2 ? 0 : idx[ax + 1]) : 0, f = 1 / (dk * k2);
      const xr = -im[i] * kx * f, xi = re[i] * kx * f, yr = -im[i] * ky * f, yi = re[i] * ky * f;
      a[i] = xr - yi; b[i] = xi + yr;
    }
    fftn(a, b, n, D, 1, plan);
    const s = n / L / N;                                                         // to grid units
    for (let i = 0; i < N; i++) { a[i] *= s; b[i] *= s; }
    psi.push(a); if (two) psi.push(b);
    progress(0.02 + 0.06 * (ax + 2) / D);
  }
  // Particles: x in grid units, p = a^2 dx/dt / H0
  const { Om } = cosmo.L, x = [], p = [];
  const Dend = Math.min(cosmo.Dmax * 0.985, 2.4), Di = Math.min(0.03, Dend * 0.1), ai = cosmo.aAtGrowth(Di);
  const f1 = (a) => 1 / (a * Math.sqrt(Math.max(1e-12, cosmo.E2(a))));           // 1 / (da/dt / H0)
  const dDda = (cosmo.growth(ai * 1.01) - cosmo.growth(ai * 0.99)) / (0.02 * ai);
  const pv = ai * ai / f1(ai) * dDda;
  const q = new Int32Array(D);
  for (let d = 0; d < D; d++) { x.push(new Float32Array(N)); p.push(new Float32Array(N)); }
  for (let i = 0; i < N; i++) {
    let r = i;
    for (let d = 0; d < D; d++) {
      const qq = r % n; r = (r / n) | 0; const ps = psi[d][i];
      let v = qq + Di * ps; v -= n * Math.floor(v / n); x[d][i] = v; p[d][i] = pv * ps;
    }
  }
  const rho = new Float32Array(N), corners = 1 << D, st = Array.from({ length: D }, (_, d) => n ** d);
  const lo = new Int32Array(D), hi = new Int32Array(D), fr = new Float64Array(D);
  const cloud = (i) => { for (let d = 0; d < D; d++) { const v = x[d][i]; let c = Math.floor(v); fr[d] = v - c; if (c >= n) c -= n; if (c < 0) c += n; lo[d] = c * st[d]; hi[d] = (c + 1 === n ? 0 : c + 1) * st[d]; } };
  const deposit = () => {
    rho.fill(0);
    if (D === 3) {
      const [X, Y, Z] = x, n2 = n * n;
      for (let i = 0; i < N; i++) {
        let a = X[i] | 0, b = Y[i] | 0, c = Z[i] | 0; const u = X[i] - a, v = Y[i] - b, w = Z[i] - c;
        a %= n; b %= n; c %= n;
        const a1 = a + 1 === n ? 0 : a + 1, b0 = b * n, b1 = (b + 1 === n ? 0 : b + 1) * n, c0 = c * n2, c1 = (c + 1 === n ? 0 : c + 1) * n2;
        const u1 = 1 - u, v1 = 1 - v, w1 = 1 - w;
        rho[a + b0 + c0] += u1 * v1 * w1; rho[a1 + b0 + c0] += u * v1 * w1; rho[a + b1 + c0] += u1 * v * w1; rho[a1 + b1 + c0] += u * v * w1;
        rho[a + b0 + c1] += u1 * v1 * w; rho[a1 + b0 + c1] += u * v1 * w; rho[a + b1 + c1] += u1 * v * w; rho[a1 + b1 + c1] += u * v * w;
      }
      return;
    }
    for (let i = 0; i < N; i++) {
      cloud(i);
      for (let c = 0; c < corners; c++) { let j = 0, w = 1; for (let d = 0; d < D; d++) if (c >> d & 1) { j += hi[d]; w *= fr[d]; } else { j += lo[d]; w *= 1 - fr[d]; } rho[j] += w; }
    }
  };
  const sample = (F) => { let s = 0; for (let c = 0; c < corners; c++) { let j = 0, w = 1; for (let d = 0; d < D; d++) if (c >> d & 1) { j += hi[d]; w *= fr[d]; } else { j += lo[d]; w *= 1 - fr[d]; } s += w * F[j]; } return s; };
  const green = new Float32Array(N), s2 = Array.from({ length: n }, (_, m) => 4 * Math.sin(Math.PI * m / n) ** 2);
  for (let i = 0; i < N; i++) { let r = i, s = 0; for (let d = 0; d < D; d++) { s += s2[r % n]; r = (r / n) | 0; } green[i] = s ? -1 / s / N : 0; }
  const poisson = D === 2 ? 1 : (D * (D - 2)) / 2;
  const phi = re, zero = im;
  const kick = (a, da) => {
    deposit();
    const amp = poisson * Om * Math.pow(a, -(D - 2));                            // ∇²φ = (3/2) Ωm δ / a  in 3D
    for (let i = 0; i < N; i++) { phi[i] = rho[i] - 1; zero[i] = 0; }
    fftn(phi, zero, n, D, -1, plan);
    for (let i = 0; i < N; i++) { phi[i] *= green[i] * amp; zero[i] *= green[i] * amp; }
    fftn(phi, zero, n, D, 1, plan);
    const F = f1(a) * da;
    for (let d = 0; d < D; d++) {                                                // centred gradient, then CIC back to particles
      const s = st[d], g = zero, P = p[d];
      for (let i = 0; i < N; i++) { const m = ((i / s) | 0) % n; g[i] = 0.5 * (phi[m === n - 1 ? i - (n - 1) * s : i + s] - phi[m === 0 ? i + (n - 1) * s : i - s]); }
      if (D === 3) {
        const [X, Y, Z] = x, n2 = n * n;
        for (let i = 0; i < N; i++) {
          let a0 = X[i] | 0, b = Y[i] | 0, c = Z[i] | 0; const u = X[i] - a0, v = Y[i] - b, w = Z[i] - c;
          a0 %= n; b %= n; c %= n;
          const a1 = a0 + 1 === n ? 0 : a0 + 1, b0 = b * n, b1 = (b + 1 === n ? 0 : b + 1) * n, c0 = c * n2, c1 = (c + 1 === n ? 0 : c + 1) * n2, u1 = 1 - u, v1 = 1 - v;
          P[i] -= F * ((1 - w) * (v1 * (u1 * g[a0 + b0 + c0] + u * g[a1 + b0 + c0]) + v * (u1 * g[a0 + b1 + c0] + u * g[a1 + b1 + c0]))
            + w * (v1 * (u1 * g[a0 + b0 + c1] + u * g[a1 + b0 + c1]) + v * (u1 * g[a0 + b1 + c1] + u * g[a1 + b1 + c1])));
        }
      } else for (let i = 0; i < N; i++) { cloud(i); P[i] -= F * sample(g); }
    }
  };
  const drift = (a, da) => {
    const F = f1(a) / (a * a) * da;
    for (let d = 0; d < D; d++) { const X = x[d], P = p[d]; for (let i = 0; i < N; i++) { let v = X[i] + F * P[i]; v -= n * Math.floor(v / n); X[i] = v >= n ? 0 : v; } }
  };

  // Tracers: extra sample points on the dark-matter sheet (Abel, Hahn & Kaehler 2012)
  const T = N * tracers, off = [];
  for (let d = 0; d < D; d++) { const o = new Float32Array(T); for (let i = 0; i < T; i++) o[i] = u01(hash2(seed ^ (0xa5a5 + d), i)); off.push(o); }
  const emit = (k, Dk, a) => {
    deposit();
    const pos = new Uint16Array(T * 4), ext = D > 4 ? new Uint16Array(T * 2) : null, den = new Uint8Array(T);
    const qd = new Int32Array(D), y = new Float64Array(D);
    for (let c = 0; c < N; c++) {
      let r = c; for (let d = 0; d < D; d++) { qd[d] = r % n; r = (r / n) | 0; }
      for (let t = 0; t < tracers; t++) {
        const i = c * tracers + t; y.fill(0);
        for (let k = 0; k < corners; k++) {
          let j = 0, w = 1;
          for (let d = 0; d < D; d++) { const o = off[d][i]; if (k >> d & 1) { w *= o; j += (qd[d] + 1 === n ? 0 : qd[d] + 1) * st[d]; } else { w *= 1 - o; j += qd[d] * st[d]; } }
          for (let d = 0; d < D; d++) { let u = x[d][j] - (qd[d] + (k >> d & 1)); u -= n * Math.round(u / n); y[d] += w * u; }
        }
        let g = 0, s = 0; const F = fr;
        for (let d = 0; d < D; d++) {
          let v = qd[d] + off[d][i] + y[d]; v -= n * Math.floor(v / n); if (v >= n) v = 0;
          if (d < 4) pos[i * 4 + d] = v / n * 65535; else ext[i * 2 + d - 4] = v / n * 65535;
          const cc = Math.floor(v); F[d] = v - cc; lo[d] = cc * st[d]; hi[d] = (cc + 1 === n ? 0 : cc + 1) * st[d];
        }
        g = sample(rho);
        den[i] = clamp(Math.log10(Math.max(g, 0.02)) * 60 + 100, 0, 255);
      }
    }
    for (let i = 0; D < 4 && i < T; i++) pos[i * 4 + 3] = 32768;
    if (D === 2) for (let i = 0; i < T; i++) pos[i * 4 + 2] = 32768;
    snapshot(k, { D: Dk, a, pos, ext, den, n: T });
  };
  // Snapshots evenly spaced in growth factor; the web is linear between neighbours to good accuracy.
  let a = ai, Dc = Di;
  const Ds = [0]; for (let k = 1; k < nsnap; k++) Ds.push(Dend * Math.pow(k / (nsnap - 1), 1.15));
  // snapshot 0 is the uniform state before gravity acts
  { const keep = x.map((v) => v.slice()); for (let i = 0; i < N; i++) { let r = i; for (let d = 0; d < D; d++) { x[d][i] = r % n; r = (r / n) | 0; } } emit(0, 0, 1e-4); for (let d = 0; d < D; d++) x[d].set(keep[d]); }
  const sub = D === 3 && n === 128 ? 2 : 3;
  let steps = 0; const total = (nsnap - 1) * sub;
  for (let k = 1; k < nsnap; k++) {
    const from = Math.max(Dc, Di), to = Math.max(Ds[k], from * 1.0001);
    for (let s = 0; s < sub; s++) {
      const a0 = cosmo.aAtGrowth(from + (to - from) * s / sub), a1 = cosmo.aAtGrowth(from + (to - from) * (s + 1) / sub), am = (a0 + a1) / 2;
      if (!(a1 > a0)) continue;
      drift((a0 + am) / 2, am - a0); kick(am, a1 - a0); drift((am + a1) / 2, a1 - am);
      a = a1; progress(0.08 + 0.92 * ++steps / total);
    }
    Dc = to; emit(k, Ds[k], a);
  }
  return { T, Ds };
}

/** Pick which tracers host galaxies and give each a stellar mass by rank against a Schechter function. */
export function matchGalaxies({ snaps, seed, count, cosmo, D }) {
  let ref = snaps.length - 1; for (let i = 0; i < snaps.length; i++) if (snaps[i].D >= 1) { ref = i; break; }
  const den = snaps[ref].den, T = den.length, ids = [];
  const rate = Math.min(1, count * 5 / T);
  for (let i = 0; i < T && ids.length < count * 4; i++) {
    const j = Math.floor(u01(hash2(seed ^ 0x51, i)) * T), d = Math.pow(10, (den[j] - 100) / 60);
    const p = clamp((d - 1.2) / 5, 0, 1) * clamp(12 / d, 0.1, 1);
    if (u01(hash2(seed ^ 0x52, i)) < p * rate * 2) ids.push(j);
  }
  const uniq = [...new Set(ids)].slice(0, count);
  const rng = new Rng(seed ^ 0x53);
  const score = uniq.map((j) => [j, den[j] / 60 + rng.normal(0, 0.45)]).sort((a, b) => b[1] - a[1]);
  // Schechter (alpha -1.2, M* = 10^10.8), cumulative by number
  const lm = [], cum = []; let c = 0;
  for (let m = 12.2; m > 8; m -= 0.02) { const xx = Math.pow(10, m - 10.8); c += Math.pow(xx, -0.2) * Math.exp(-xx); lm.push(m); cum.push(c); }
  const n = score.length, id = new Uint32Array(n), mass = new Float32Array(n), dens = new Uint8Array(n);
  let k = 0;
  for (let i = 0; i < n; i++) {
    const target = (i + 0.5) / n * c; while (cum[k] < target) k++;
    id[i] = score[i][0]; mass[i] = lm[k] + rng.normal(0, 0.01); dens[i] = den[score[i][0]];
  }
  const pos = snaps.map((s) => { const p = new Uint16Array(n * 4); for (let i = 0; i < n; i++) for (let d = 0; d < 4; d++) p[i * 4 + d] = s.pos[id[i] * 4 + d]; return p; });
  return { n, id, mass, dens, pos, ref };
}
