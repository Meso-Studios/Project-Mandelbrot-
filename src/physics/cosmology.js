// SYSTEM 3 - Expansion. Integrates the Friedmann equation from the hot bang to the far future for any
// mix of matter, radiation, curvature and dark energy, in any number of dimensions.
// SYSTEM 4 - Seeds. Eisenstein & Hu (1998) transfer function with baryon wiggles, sigma-8 normalised.
import { G, C, KB, HBAR, ME, EV, MPC, MSUN, YR, GYR, clamp, smooth } from '../core/units.js';
import { deriveLaws, nucleosynthesis } from './laws.js';

function gstar(T) {
  if (T >= 1.7e15) return 106.75; if (T >= 1.2e13) return 86; if (T >= 2.3e12) return 70;
  if (T >= 1.2e12) return 14; if (T >= 6e9) return 10.75;
  return 3.36 + (10.75 - 3.36) * smooth(1e9, 6e9, T);
}

export class Cosmology {
  constructor(laws) {
    this.L = laws;
    this.d = deriveLaws(laws);
    this.bbn = nucleosynthesis(laws, this.d);
    const h = (this.h = laws.H0 / 100);
    this.H0 = laws.H0 * 1000 / MPC;                                  // 1/s
    this.rhoc = 3 * this.H0 ** 2 / (8 * Math.PI * G * laws.G);       // kg/m^3
    const og = 2.473e-5 * (laws.Tcmb / 2.7255) ** 4 / (h * h) * laws.G / (laws.c ** 5 * laws.hbar ** 3);
    this.Og = og; this.Or = og * (1 + 0.2271 * laws.Neff);
    this.Ok = 1 - laws.Om - laws.OL - this.Or;
    this.D = laws.D;
    this.#integrate();
    this.#growth();
    this.#spectrum();
    this.#epochs();
  }

  /** H(a)^2 / H0^2 */
  E2(a) {
    const { Om, OL, w0, wa } = this.L, D = this.D;
    const T = this.L.Tcmb / a;
    const gf = T > 1e9 ? Math.pow(gstar(T) / 3.36, -1 / 3) * 1.6 : 1;   // relativistic species annihilating
    let de;
    if (a <= 1) de = Math.pow(a, -3 * (1 + w0 + wa)) * Math.exp(-3 * wa * (1 - a));
    else de = Math.pow(a, -3 * (1 + w0));
    return this.Or * gf * Math.pow(a, -(D + 1)) + Om * Math.pow(a, -D) + this.Ok / (a * a) + OL * de;
  }

  #integrate() {
    const lnA = [], T = [], x0 = Math.log(1e-13), dx = 0.02;
    const H = (x) => { const e = this.E2(Math.exp(x)); return e > 0 ? this.H0 * Math.sqrt(e) : -1; };
    let x = x0, h0 = H(x), t = 1 / (((this.D + 1) / 2) * h0);
    lnA.push(x); T.push(t);
    this.fate = 'freeze'; this.tEnd = Infinity;
    const xMax = Math.log(1e9);
    while (x < xMax) {
      let step = dx, x1 = x + step, h1 = H(x1), hm = H(x + step / 2);
      if (h1 <= 0 || hm <= 0) {
        // Turnaround: bisect to a_max, then mirror the expansion in time.
        let lo = x, hi = x1;
        for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (H(m) > 0) lo = m; else hi = m; }
        const amax = Math.exp(lo), a0 = Math.exp(x), n = 24;
        for (let i = 1; i <= n; i++) {                                // sqrt substitution tames 1/H at the turn
          const s0 = Math.sqrt(1 - (i - 1) / n), s1 = Math.sqrt(1 - i / n), sm = (s0 + s1) / 2;
          const am = amax - (amax - a0) * sm * sm, ea = this.E2(am);
          t += 2 * sm * (amax - a0) * (s0 - s1) / (am * this.H0 * Math.sqrt(Math.max(ea, 1e-12)));
          lnA.push(Math.log(amax - (amax - a0) * s1 * s1)); T.push(t);
        }
        this.fate = 'crunch'; this.tTurn = t; this.aMax = amax; this.tEnd = 2 * t;
        break;
      }
      t += (step / 6) * (1 / h0 + 4 / hm + 1 / h1);
      x = x1; h0 = h1; lnA.push(x); T.push(t);
    }
    this.xT = Float64Array.from(lnA); this.tT = Float64Array.from(T);
    if (this.fate !== 'crunch') {
      const n = T.length, H1 = H(x), eps = -(Math.log(H(x)) - Math.log(H(x - 0.2))) / 0.2;
      this.tail = { t: T[n - 1], x, H: H1, eps };
      if (eps < -1e-3) { this.fate = 'rip'; this.tEnd = T[n - 1] + 1 / (-eps * H1); }
      else if (eps > 0.02) this.fate = 'coast';
    }
    this.t0 = this.tOf(1);                                            // age when a = 1
  }

  /** ln(scale factor) at time t in seconds */
  lnaOf(t) {
    if (t <= 0) return -Infinity;
    if (this.fate === 'crunch' && t > this.tTurn) { t = this.tEnd - t; if (t <= 0) return -Infinity; }
    if (t < this.tT[0]) {
      const x = this.xT[0] + (2 / (this.D + 1)) * Math.log(t / this.tT[0]);
      const tInf = 1e-32;                                             // before this: ~60 e-folds of inflation
      return t < tInf ? this.xT[0] + (2 / (this.D + 1)) * Math.log(tInf / this.tT[0]) - 60 * (1 - clamp(Math.log(t / 1e-36) / Math.log(1e4), 0, 1)) : x;
    }
    const n = this.tT.length;
    if (t >= this.tT[n - 1]) {
      if (this.fate === 'crunch') return this.xT[n - 1];
      const { t: tt, x, H, eps } = this.tail;
      if (this.fate === 'rip') { if (t >= this.tEnd) return Infinity; return x + Math.log1p(eps * H * (t - tt)) / eps; }
      if (Math.abs(eps) < 0.02) return x + H * (t - tt);
      return x + Math.log1p(eps * H * (t - tt)) / eps;
    }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.tT[m] <= t) lo = m; else hi = m; }
    const f = Math.log(t / this.tT[lo]) / Math.log(this.tT[hi] / this.tT[lo]);
    return this.xT[lo] + f * (this.xT[hi] - this.xT[lo]);
  }
  aOf(t) { return Math.exp(this.lnaOf(t)); }
  tOf(a) {
    const x = Math.log(a), X = this.xT, n = X.length;
    if (x <= X[0]) return this.tT[0] * Math.exp((x - X[0]) * (this.D + 1) / 2);
    if (x >= X[n - 1]) {
      if (this.fate === 'crunch') return this.tTurn;
      const { t, x: x1, H, eps } = this.tail;
      return Math.abs(eps) < 1e-6 ? t + (x - x1) / H : t + (Math.expm1(eps * (x - x1))) / (eps * H);
    }
    let lo = 0, hi = n - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (X[m] <= x) lo = m; else hi = m; }
    const f = (x - X[lo]) / (X[hi] - X[lo]);
    return Math.exp(Math.log(this.tT[lo]) + f * Math.log(this.tT[hi] / this.tT[lo]));
  }
  HOf(t) { const a = this.aOf(t); return this.H0 * Math.sqrt(Math.max(0, this.E2(a))) * (this.fate === 'crunch' && t > this.tTurn ? -1 : 1); }
  /** Temperature of the radiation bath */
  TOf(t) {
    const T = this.L.Tcmb * Math.exp(-this.lnaOf(t));
    return T > 5e9 ? T * Math.pow(3.91 / (gstar(T) * 1.0), 1 / 3) : T;
  }

  /** Linear growth factor: D'' + (2 + dlnH/dlna) D' = (D(D-2)/2) Om(a) D */
  #growth() {
    const n = 700, x0 = Math.log(1e-5), x1 = this.fate === 'crunch' ? Math.log(this.aMax * 0.98) : Math.log(1e4);
    const dx = (x1 - x0) / n, Dm = this.D, k = Dm === 2 ? 1 : (Dm * (Dm - 2)) / 2;
    const f = (x, y, v) => {
      const a = Math.exp(x), e = this.E2(a), e1 = this.E2(a * 1.001);
      const dl = (Math.log(Math.max(e1, 1e-30)) - Math.log(Math.max(e, 1e-30))) / 0.001999;                                                      // = dlnH/dlna
      const om = this.L.Om * Math.pow(a, -Dm) / Math.max(e, 1e-30);
      return -(2 + dl) * v + k * om * y;
    };
    const X = new Float64Array(n + 1), Y = new Float64Array(n + 1);
    let y = 1, v = 0;                                                // frozen (Meszaros) before equality
    for (let i = 0; i <= n; i++) {
      const x = x0 + i * dx; X[i] = x; Y[i] = y;
      const k1y = v, k1v = f(x, y, v);
      const k2y = v + dx / 2 * k1v, k2v = f(x + dx / 2, y + dx / 2 * k1y, v + dx / 2 * k1v);
      const k3y = v + dx / 2 * k2v, k3v = f(x + dx / 2, y + dx / 2 * k2y, v + dx / 2 * k2v);
      const k4y = v + dx * k3v, k4v = f(x + dx, y + dx * k3y, v + dx * k3v);
      y += dx / 6 * (k1y + 2 * k2y + 2 * k3y + k4y); v += dx / 6 * (k1v + 2 * k2v + 2 * k3v + k4v);
      if (!Number.isFinite(y)) { y = Y[i]; v = 0; }
    }
    this.gX = X; this.gY = Y;
    const d1 = this.fate === 'crunch' && this.aMax < 1 ? Y[n] : this.#gy(0);
    for (let i = 0; i <= n; i++) Y[i] /= d1;
    this.Dmax = Y[n];
  }
  #gy(x) {
    const X = this.gX, Y = this.gY, n = X.length - 1, f = clamp((x - X[0]) / (X[n] - X[0]) * n, 0, n - 1e-9), i = Math.floor(f);
    return Y[i] + (Y[i + 1] - Y[i]) * (f - i);
  }
  growth(a) { return this.#gy(Math.log(a)); }
  growthRate(a) { const x = Math.log(a); return (Math.log(this.#gy(x + 0.02)) - Math.log(this.#gy(x - 0.02))) / 0.04; }
  growthAt(t) { return this.growth(Math.max(1e-5, Math.min(1e4, this.aOf(t)))); }

  #spectrum() {
    const { Om, Ob, Tcmb, ns, s8, wdm } = this.L, h = this.h;
    const fb = clamp(Ob / Om, 0.0001, 0.9999), om = Om * h * h, ob = Ob * h * h, th = Tcmb / 2.7, fc = 1 - fb;
    const zeq = 2.5e4 * om * th ** -4, keq = 0.0746 * om * th ** -2;
    const b1 = 0.313 * om ** -0.419 * (1 + 0.607 * om ** 0.674), b2 = 0.238 * om ** 0.223;
    const zd = 1291 * om ** 0.251 / (1 + 0.659 * om ** 0.828) * (1 + b1 * ob ** b2);
    const R = (z) => 31.5 * ob * th ** -4 * (1000 / z);
    const Rd = R(zd), Req = R(zeq);
    const s = 2 / (3 * keq) * Math.sqrt(6 / Req) * Math.log((Math.sqrt(1 + Rd) + Math.sqrt(Rd + Req)) / (1 + Math.sqrt(Req)));
    const ksilk = 1.6 * ob ** 0.52 * om ** 0.73 * (1 + (10.4 * om) ** -0.95);
    const a1 = (46.9 * om) ** 0.670 * (1 + (32.1 * om) ** -0.532), a2 = (12.0 * om) ** 0.424 * (1 + (45.0 * om) ** -0.582);
    const ac = a1 ** -fb * a2 ** -(fb ** 3);
    const bb1 = 0.944 / (1 + (458 * om) ** -0.708), bb2 = (0.395 * om) ** -0.0266;
    const bc = 1 / (1 + bb1 * (fc ** bb2 - 1));
    const y = (1 + zeq) / (1 + zd);
    const Gy = y * (-6 * Math.sqrt(1 + y) + (2 + 3 * y) * Math.log((Math.sqrt(1 + y) + 1) / (Math.sqrt(1 + y) - 1)));
    const ab = 2.07 * keq * s * (1 + Rd) ** -0.75 * Gy;
    const bnode = 8.41 * om ** 0.435, bb = 0.5 + fb + (3 - 2 * fb) * Math.sqrt((17.2 * om) ** 2 + 1);
    const T0 = (k, a, b) => {
      const q = k / (13.41 * keq), CC = 14.2 / a + 386 / (1 + 69.9 * q ** 1.08), l = Math.log(Math.E + 1.8 * b * q);
      return l / (l + CC * q * q);
    };
    const alphaWdm = 0.049 * wdm ** -1.11 * ((Om - Ob) / 0.25) ** 0.11 * (h / 0.7) ** 1.22;   // Viel+05, Mpc/h
    this.soundHorizon = s; this.zeq = zeq;
    this.transfer = (kh) => {
      const k = kh * h; if (k < 1e-9) return 1;
      const f = 1 / (1 + (k * s / 5.4) ** 4);
      const Tc = f * T0(k, 1, bc) + (1 - f) * T0(k, ac, bc);
      const st = s / Math.cbrt(1 + (bnode / (k * s)) ** 3), xx = k * st;
      const Tb = (T0(k, 1, 1) / (1 + (k * s / 5.2) ** 2) + ab / (1 + (bb / (k * s)) ** 3) * Math.exp(-((k / ksilk) ** 1.4))) * Math.sin(xx) / xx;
      const Tw = Math.pow(1 + (alphaWdm * kh) ** 2.24, -4.46);
      return (fb * Tb + fc * Tc) * Tw;
    };
    this.A = 1;
    this.A = (s8 / this.sigmaR(8)) ** 2;
    this.structure = clamp((this.Dmax * this.sigmaM(1e12) - 0.7) / 1.2, 0, 1);
  }
  /** Matter power spectrum today, (Mpc/h)^3 with k in h/Mpc */
  P(k) { const T = this.transfer(k); return this.A * Math.pow(k, this.L.ns) * T * T; }
  sigmaR(R) {
    let s = 0; const n = 220, a = Math.log(1e-4), b = Math.log(60 / Math.max(R, 1e-3) + 10), d = (b - a) / n;
    for (let i = 0; i <= n; i++) {
      const k = Math.exp(a + i * d), x = k * R, W = x < 0.01 ? 1 : 3 * (Math.sin(x) - x * Math.cos(x)) / x ** 3;
      s += (i === 0 || i === n ? 0.5 : 1) * k ** 3 * this.P(k) * W * W;
    }
    return Math.sqrt(s * d / (2 * Math.PI ** 2));
  }
  /** rms fluctuation on halo mass M (Msun) */
  sigmaM(M) { return this.sigmaR(Math.cbrt(3 * M * this.h / (4 * Math.PI * 2.775e11 * this.L.Om))); }
  /** SYSTEM 5 - Sheth-Tormen halo abundance, dn/dlnM per comoving Mpc^3 */
  haloMF(M, a = 1) {
    const D = this.growth(a), s = this.sigmaM(M) * D, s2 = this.sigmaM(M * 1.1) * D, dls = -Math.log(s2 / s) / Math.log(1.1);
    const nu = 1.686 / s, aa = 0.707, p = 0.3, A = 0.3222, an = aa * nu * nu;
    const f = A * Math.sqrt(2 * an / Math.PI) * (1 + an ** -p) * Math.exp(-an / 2);
    return 2.775e11 * this.L.Om * this.h ** 2 / M * f * Math.abs(dls);
  }

  /** Ionised fraction from the Saha equation */
  xe(T, a) {
    const L = this.L, nb = this.L.Ob * this.rhoc / 1.6726e-27 * a ** -3 * (1 - this.bbn.Y / 2) + 1e-30;
    const me = ME * L.me, B = 13.605693 * EV * this.d.rydberg;
    const S = Math.pow(me * KB * T / (2 * Math.PI * (HBAR * L.hbar) ** 2), 1.5) * Math.exp(-Math.min(700, B / (KB * T))) / nb;
    if (S > 1e6) return 1;
    return (-S + Math.sqrt(S * S + 4 * S)) / 2;
  }

  #epochs() {
    const L = this.L, tT = (T) => this.tOf(L.Tcmb / T);
    let lo = 100 * this.d.rydberg, hi = 20000 * this.d.rydberg;
    for (let i = 0; i < 50; i++) { const m = Math.sqrt(lo * hi); if (this.xe(m, L.Tcmb / m) > 0.5) hi = m; else lo = m; }
    this.Tdec = lo * 0.79; this.aDec = L.Tcmb / this.Tdec; this.tDec = this.tOf(this.aDec);
    const ev = [];
    const add = (t, n, d) => { if (t > 0 && t < this.tEnd && Number.isFinite(t)) ev.push({ t, n, d }); };
    const tp = 5.391e-44 * Math.sqrt(L.hbar * L.G / L.c ** 5);
    add(tp, 'Planck time', 'Space and time become things you can speak of.');
    add(1e-36, 'Inflation begins', 'Space doubles again and again, about 86 times.');
    add(1e-32, 'Inflation ends', 'Quantum ripples are frozen in. They will become galaxies.');
    add(tT(1.8e15), 'Electroweak split', 'Light and the weak force part ways. Particles gain mass.');
    add(tT(1.8e12), 'Quarks bind', 'Protons and neutrons condense out of the quark soup.');
    add(tT(1.0e10), 'Neutrinos fly free', 'The first particles to escape the crowd.');
    add(tT(8.5e8), 'First nuclei', `${(this.bbn.Y * 100).toFixed(1)}% of ordinary matter becomes helium.`);
    if (L.Om > 0) add(this.tOf(this.Or / L.Om), 'Matter takes over', 'Gravity from matter now beats the pressure of light.');
    add(this.tDec, 'First light', `Atoms form at ${Math.round(this.Tdec)} K and the fog clears.`);
    // First stars: 3.5-sigma peaks of a 10^6 Msun halo collapse (atomic/H2 cooling)
    const nu = (M, s) => { const need = 1.686 / (s * this.sigmaM(M)); return this.aAtGrowth(need); };
    this.aFirst = this.d.stars > 0.2 ? nu(1e6, 4) : NaN; this.aGal = nu(1e11, 2.8); this.aReion = nu(1e9, 1.9);
    if (this.aFirst) add(this.tOf(this.aFirst), 'First stars', 'Dark halos pull in gas until it burns.');
    if (this.aGal) add(this.tOf(this.aGal), 'First big galaxies', 'Halos merge into spinning cities of stars.');
    if (this.aReion && this.d.stars > 0.2) add(this.tOf(this.aReion), 'Reionisation', 'Starlight strips the gas between galaxies.');
    if (L.OL > 0 && this.fate !== 'crunch') {
      let a = 0.02; const q = (a) => { const e = this.E2(a), e1 = this.E2(a * 1.001); return -1 - 0.5 * Math.log(e1 / e) / Math.log(1.001); };
      while (a < 50 && q(a) > 0) a *= 1.01;
      if (a < 50) add(this.tOf(a), 'Dark energy wins', 'Expansion stops slowing and starts to speed up.');
    }
    add(this.t0, 'Scale factor 1', 'The moment that matches our own present day.');
    const lastStar = 1.2e13 * this.d.life * Math.pow(this.d.Mmin / 0.075, -2.0) * YR;
    if (this.d.stars > 0.2) add(1e14 * YR < lastStar * 10 ? 1e14 * YR : lastStar * 10, 'Stars go out', 'The last red dwarfs fade. Only embers remain.');
    add(1e15 * YR, 'Planets torn loose', 'Close passes strip dead stars of their worlds.');
    add(1e20 * YR, 'Galaxies evaporate', 'Dead stars drift apart or fall into black holes.');
    add(1e37 * YR, 'Protons decay', 'If grand unified theory is right, matter itself rots away.');
    const kBH = 2.1e67 * YR / (L.hbar * L.c ** 4) * L.G ** 2;
    add(kBH, 'Black holes evaporate', 'Star-sized holes finish leaking Hawking light.');
    add(kBH * 1e33, 'Last black hole', 'A final flash, then nothing left to change.');
    if (this.fate === 'rip') ev.push({ t: this.tEnd * (1 - 1e-9), n: 'Big Rip', d: 'Dark energy tears apart galaxies, stars, then atoms.' });
    if (this.fate === 'crunch') { add(this.tTurn, 'Turnaround', 'Expansion halts. Everything begins to fall back.'); ev.push({ t: this.tEnd * (1 - 1e-9), n: 'Big Crunch', d: 'All of space meets itself again.' }); }
    ev.sort((a, b) => a.t - b.t);
    this.events = ev;
  }
  aAtGrowth(D) {
    const X = this.gX, Y = this.gY, n = X.length;
    for (let i = 1; i < n; i++) if (Y[i] >= D) return Math.exp(X[i - 1] + (X[i] - X[i - 1]) * (D - Y[i - 1]) / Math.max(1e-12, Y[i] - Y[i - 1]));
    return NaN;
  }
  era(t) { let e = null; for (const x of this.events) if (x.t <= t) e = x; return e; }

  /** SYSTEM 6 - Cosmic star formation: Madau & Dickinson shape, timed by this universe's own halo growth. */
  sfr(t) {
    if (!(this.aFirst > 0) || this.d.stars < 0.05) return 0;
    const a = this.aOf(t); if (!(a > this.aFirst) || !Number.isFinite(a)) return 0;
    const map = this.growth(Math.min(a, 1e4)), zEq = map > 0 ? 1 / Math.max(map, 1e-3) - 1 : 50;
    const z = Math.max(-0.9, 1.28 * zEq);
    const rho = 0.015 * (1 + z) ** 2.7 / (1 + ((1 + z) / 2.9) ** 5.6);
    const past = Math.max(0, t - this.t0) / (6 * GYR);
    return rho * Math.exp(-past) * this.structure;
  }
  metallicity(t) { const x = t / this.t0; return 0.02 * clamp(Math.pow(x, 0.9) * this.structure, 0, 3) * (this.d.stars > 0.2 ? 1 : 0); }
}
