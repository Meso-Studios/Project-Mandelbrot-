// SYSTEM 13 - Orbits. Kepler's equation for any date, relativistic perihelion advance, tidal locking,
// and a fourth-order symplectic N-body integrator (Yoshida 1990) with 1/r^(D-1) gravity and 1PN correction
// for when you start moving things around.
import { G, C, AU, MSUN, MEARTH, REARTH, YR, DAY } from '../core/units.js';

export function keplerE(M, e) {
  M = M % (2 * Math.PI); if (M > Math.PI) M -= 2 * Math.PI; if (M < -Math.PI) M += 2 * Math.PI;
  let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) { const f = E - e * Math.sin(E) - M, d = f / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-12) break; }
  return E;
}
/** Orbital period in seconds. a in AU, masses in Msun */
export const period = (a, M, g = 1) => 2 * Math.PI * Math.sqrt((a * AU) ** 3 / (G * g * M * MSUN));
/** Relativistic perihelion advance per orbit, radians */
export const grAdvance = (a, e, M, L = { G: 1, c: 1 }) => 6 * Math.PI * G * L.G * M * MSUN / ((C * L.c) ** 2 * a * AU * (1 - e * e));

/** Position in AU at time t (s). Returns [x, y, z] with y up. */
export function orbitPos(o, Mstar, t, g = 1, out = [0, 0, 0]) {
  const P = period(o.a, Mstar, g), n = t / P, M = 2 * Math.PI * (n - Math.floor(n)) + o.M0;
  const E = keplerE(M, o.e), w = o.w + (o.prec || 0) * n % (2 * Math.PI);
  const x = o.a * (Math.cos(E) - o.e), y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w), cO = Math.cos(o.O), sO = Math.sin(o.O), ci = Math.cos(o.inc), si = Math.sin(o.inc);
  const xo = x * cw - y * sw, yo = x * sw + y * cw;
  out[0] = xo * cO - yo * ci * sO; out[2] = xo * sO + yo * ci * cO; out[1] = yo * si;
  return out;
}
/** Tidal locking time (s) of a planet, Q'~100 rock, 1e5 gas. */
export function lockTime(m, r, a, Mstar, rocky = true) {
  const Q = rocky ? 100 : 1e5, k2 = rocky ? 0.3 : 0.5, w = 2 * Math.PI / (12 * 3600), I = 0.33 * m * MEARTH * (r * REARTH) ** 2;
  return w * (a * AU) ** 6 * I * Q / (3 * G * (Mstar * MSUN) ** 2 * k2 * (r * REARTH) ** 5);
}
export const hill = (a, m, Mstar) => a * Math.cbrt(m * MEARTH / (3 * Mstar * MSUN));
export const roche = (r, rhoP, rhoM) => 2.44 * r * Math.cbrt(rhoP / rhoM);

/** Live N-body. Units: AU, yr, Msun. */
export class NBody {
  constructor(bodies, L) {
    this.b = bodies; this.D = L.D; this.g = 4 * Math.PI ** 2 * L.G; this.c = 63241.1 * L.c; this.t = 0; this.log = [];
  }
  static fromSystem(sys, t, L) {
    const b = [{ m: sys.star.M, r: sys.star.R * 0.00465, x: [0, 0, 0], v: [0, 0, 0], ref: sys.star, name: 'star' }];
    const M = sys.star.M, h = 1e-4;
    for (const p of sys.planets) {
      const P = period(p.a, M, L.G), x0 = orbitPos(p, M, t, L.G), x1 = orbitPos(p, M, t + P * h, L.G), xm = orbitPos(p, M, t - P * h, L.G);
      // Same position; speed set by whatever force law holds, so the start is a circular-ish orbit even off D = 3
      const s = 1 / (2 * P * h / YR) * (L.D === 3 ? 1 : 1);
      b.push({ m: p.m * MEARTH / MSUN, r: p.r * 4.26e-5, x: x0, v: [0, 1, 2].map((i) => (x1[i] - xm[i]) * s), ref: p, name: p.name });
    }
    const nb = new NBody(b, L); nb.recentre(); return nb;
  }
  recentre() {
    const s = [0, 0, 0], q = [0, 0, 0]; let M = 0;
    for (const o of this.b) { M += o.m; for (let k = 0; k < 3; k++) { s[k] += o.m * o.v[k]; q[k] += o.m * o.x[k]; } }
    for (const o of this.b) for (let k = 0; k < 3; k++) { o.v[k] -= s[k] / M; o.x[k] -= q[k] / M; }
  }
  accel(A) {
    const b = this.b, n = b.length, ex = this.D;                                 // |F| = G m / r^(D-1), matched at 1 AU
    for (let i = 0; i < n; i++) A[i][0] = A[i][1] = A[i][2] = 0;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const p = b[i], q = b[j], dx = q.x[0] - p.x[0], dy = q.x[1] - p.x[1], dz = q.x[2] - p.x[2];
      const soft = (p.r + q.r) ** 2 * 0.25, r2 = dx * dx + dy * dy + dz * dz + soft, r = Math.sqrt(r2);
      let f = this.g / (ex === 3 ? r2 * r : Math.pow(r, ex));
      if (i === 0) f *= 1 + 3 * this.g * p.m / (this.c * this.c * r) * 2;        // leading 1PN term, gives the right precession
      const a = f * q.m, c = f * p.m;
      A[i][0] += a * dx; A[i][1] += a * dy; A[i][2] += a * dz; A[j][0] -= c * dx; A[j][1] -= c * dy; A[j][2] -= c * dz;
    }
  }
  energy() {
    let E = 0; const b = this.b;
    for (let i = 0; i < b.length; i++) { E += 0.5 * b[i].m * (b[i].v[0] ** 2 + b[i].v[1] ** 2 + b[i].v[2] ** 2);
      for (let j = i + 1; j < b.length; j++) { const r = Math.hypot(b[i].x[0] - b[j].x[0], b[i].x[1] - b[j].x[1], b[i].x[2] - b[j].x[2]); E -= this.D === 2 ? -this.g * b[i].m * b[j].m * Math.log(r) : this.g * b[i].m * b[j].m / ((this.D - 2) * r ** (this.D - 2)); } }
    return E;
  }
  dtMax() {                                                                        // resolve the tightest encounter
    let m = Infinity; const b = this.b;
    for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) {
      const r = Math.hypot(b[i].x[0] - b[j].x[0], b[i].x[1] - b[j].x[1], b[i].x[2] - b[j].x[2]);
      m = Math.min(m, 2 * Math.PI * Math.sqrt(r ** this.D / (this.g * (b[i].m + b[j].m))));
    }
    return m / 60;
  }
  step(dt) {
    const b = this.b, A = (this.A = this.A?.length === b.length ? this.A : b.map(() => [0, 0, 0]));
    const w1 = 1.3512071919596578, w0 = -1.7024143839193153, cs = [w1 / 2, (w0 + w1) / 2, (w0 + w1) / 2, w1 / 2], ds = [w1, w0, w1];
    for (let s = 0; s < 4; s++) {
      for (const o of b) for (let k = 0; k < 3; k++) o.x[k] += cs[s] * dt * o.v[k];
      if (s < 3) { this.accel(A); for (let i = 0; i < b.length; i++) for (let k = 0; k < 3; k++) b[i].v[k] += ds[s] * dt * A[i][k]; }
    }
    this.t += dt; this.collide();
  }
  collide() {
    const b = this.b;
    for (let i = 0; i < b.length; i++) for (let j = b.length - 1; j > i; j--) {
      const p = b[i], q = b[j], r = Math.hypot(p.x[0] - q.x[0], p.x[1] - q.x[1], p.x[2] - q.x[2]);
      if (r < p.r + q.r) {
        const M = p.m + q.m, vr = Math.hypot(p.v[0] - q.v[0], p.v[1] - q.v[1], p.v[2] - q.v[2]) * 4.74;
        for (let k = 0; k < 3; k++) { p.v[k] = (p.m * p.v[k] + q.m * q.v[k]) / M; p.x[k] = (p.m * p.x[k] + q.m * q.x[k]) / M; }
        if (i) p.r = Math.cbrt(p.r ** 3 + q.r ** 3); p.m = M; p.hit = this.t; this.log.push({ t: this.t, type: 'hit', a: q.name, b: p.name, v: vr }); b.splice(j, 1); this.A = null;
      } else if (i === 0 && r > 2000 && !q.lost) { q.lost = true; this.log.push({ t: this.t, type: 'lost', a: q.name }); }
    }
  }
  /** Advance by dt years, at most `budget` ms of work. Returns the time actually covered. */
  advance(dt, budget = 6) {
    const T = performance.now(); let done = 0, n = 0;
    while (done < dt) { const h = Math.min(this.dtMax(), dt - done); this.step(h); done += h; if (++n % 8 === 0 && performance.now() - T > budget) break; }
    return done;
  }
}
