// SYSTEM 10 - Stars. Birth masses from Kroupa's initial mass function; structure from the Tout et al. (1996)
// zero-age fits; lifetimes from Hurley, Pols & Tout (2000); then giants, supernovae, white dwarfs,
// neutron stars and black holes. Homology relations re-scale everything when the laws change.
import { u01, hash2, Rng } from '../core/rng.js';
import { clamp, smooth, lerp, TSUN, GYR, MYR, YR, blackbodyRGB, G, C, HBAR, KB, MSUN } from '../core/units.js';

const K = [[0.01, 0.08, 0.3], [0.08, 0.5, 1.3], [0.5, 150, 2.3]];
const kw = (() => { let c = 1, o = [], tot = 0; for (let i = 0; i < 3; i++) { const [a, b, s] = K[i]; if (i) c *= Math.pow(a, K[i][2] - K[i - 1][2]); const n = c * (Math.pow(b, 1 - s) - Math.pow(a, 1 - s)) / (1 - s); o.push(n); tot += n; } return o.map((x) => x / tot); })();
/** Inverse CDF of the Kroupa IMF from 0.08 to 150 (units of this universe's stellar mass scale). */
export function imf(u, brown = false) {
  const w0 = brown ? kw[0] : 0, tot = w0 + kw[1] + kw[2]; u *= tot;
  let i = 0; if (u >= w0) { u -= w0; i = 1; if (u >= kw[1]) { u -= kw[1]; i = 2; } }
  const [a, b, s] = K[i], f = clamp(u / kw[i], 0, 1), e = 1 - s;
  return Math.pow(Math.pow(a, e) + f * (Math.pow(b, e) - Math.pow(a, e)), 1 / e);
}
const Lz = (M) => (0.3970417 * M ** 5.5 + 8.527626 * M ** 11) / (0.00025546 + M ** 3 + 5.432889 * M ** 5 + 5.563579 * M ** 7 + 0.7886606 * M ** 8 + 0.00586685 * M ** 9.5);
const Rz = (M) => (1.715359 * M ** 2.5 + 6.597788 * M ** 6.5 + 10.08855 * M ** 11 + 1.012495 * M ** 19 + 0.07490166 * M ** 19.5) / (0.01077422 + 3.082234 * M ** 2 + 17.84778 * M ** 8.5 + M ** 18.5 + 0.00022582 * M ** 19.5);
const tBGB = (M) => (1593.89 + 2706.708 * M ** 4 + 146.6143 * M ** 5.5 + M ** 7) / (0.0414196 * M ** 2 + 0.3426349 * M ** 7);  // Myr
export const PHASES = ['Unborn', 'Protostar', 'Main sequence', 'Subgiant', 'Red giant', 'Helium burning', 'Asymptotic giant', 'Supergiant', 'Supernova', 'White dwarf', 'Neutron star', 'Black hole', 'Brown dwarf', 'Black dwarf'];

/** Lifetime on the main sequence, seconds */
export function msLife(M, d) { const m = M / d.M0; return m < 0.075 ? 1e13 * YR : 0.95 * tBGB(clamp(m, 0.08, 150)) * MYR * d.life / (d.M0 * d.M0); }

/** State of a star of birth mass M (Msun) at age (s). d = deriveLaws() */
export function starState(M, age, d) {
  const m = M / d.M0, sL = d.lum * d.M0 ** 3, sR = d.rad * d.M0, sig = d.sigma;
  const Teff = (L, R) => TSUN * Math.pow(L / (R * R * sig), 0.25);
  const mk = (phase, L, R, mass, x = {}) => { const T = Teff(L, R); return { phase, name: PHASES[phase], L, R, T, M: mass, rgb: blackbodyRGB(T), ...x }; };
  if (age < 0) return { phase: 0, name: PHASES[0], L: 0, R: 0, T: 0, M: 0, rgb: [0, 0, 0] };
  if (m < 0.075 || d.stars < 0.1) {                                              // no steady fusion: cools for ever
    const t = Math.max(age / GYR, 1e-3), L = 1e-4 * (m / 0.05) ** 2.6 * t ** -1.3 * sL;
    return mk(12, L, 0.1 * sR, M, { life: Infinity });
  }
  const mm = clamp(m, 0.08, 150), tb = tBGB(mm) * MYR * d.life / (d.M0 * d.M0), tms = 0.95 * tb, L0 = Lz(mm) * sL, R0 = Rz(mm) * sR;
  const tpre = Math.min(3e7 * YR * Math.pow(mm, -2.2), 0.01 * tms), life = tms * (mm > 8 ? 1.12 : 1.16);
  const x = { life, tms };
  if (age < tpre) { const f = age / tpre; return mk(1, L0 * lerp(8, 1, Math.sqrt(f)), R0 * lerp(5, 1, Math.pow(f, 0.4)), M, x); }
  if (age < tms) {
    const u = age / tms;
    const L = L0 * Math.exp(0.655 * u + 0.49 * u * u), R = R0 * Math.exp(0.07 * u + (mm > 1.3 ? 0.75 : 0.52) * u * u);
    return mk(2, L, R, M, x);
  }
  const LT = L0 * Math.exp(1.145), RT = R0 * Math.exp(mm > 1.3 ? 0.82 : 0.59);
  if (mm <= 8) {
    if (age < life) {
      const u = (age - tms) / (life - tms), Ltip = 2500 * sL * Math.max(1, (mm / 1.5) ** 2), Lhe = 50 * sL * Math.max(1, (mm / 1.5) ** 2.8);
      const Rg = (L) => 40 * sR * Math.pow(L / (450 * sL), 0.62) * Math.pow(mm, -0.27);
      if (u < 0.35) { const f = u / 0.35, L = LT * (1 + 0.6 * f); return mk(3, L, lerp(RT, Math.max(RT, Rg(L)), f * f), M, x); }
      if (u < 0.82) { const f = (u - 0.35) / 0.47, L = LT * 1.6 * Math.pow(Math.max(1.1, Ltip / (LT * 1.6)), f ** 2.4); return mk(4, L, Math.max(RT, Rg(L)), M * (1 - 0.12 * f ** 8), x); }
      if (u < 0.955) return mk(5, Lhe, 10.5 * sR * Math.max(1, mm / 2), M * 0.88, x);
      const f = (u - 0.955) / 0.045, L = Lhe * Math.pow(Math.max(2, 1.2e4 * sL * mm ** 0.8 / Lhe), f ** 1.4);
      return mk(6, L, Rg(L) * 1.15, M * (0.88 - 0.25 * f ** 3), x);
    }
    const mw = Math.min(0.109 * mm + 0.394, 1.38) * d.M0, q = mw / (1.44 * d.M0), t = Math.max((age - life) / GYR, 1e-5);
    const R = 0.0112 * Math.sqrt(q ** (-2 / 3) - q ** (2 / 3)) * sR / d.M0 ** 0.667, L = Math.min(8.4e-4 * (mw / d.M0) * t ** -1.4, 200) * sL;
    const st = mk(9, L, R, mw, { ...x, nebula: smooth(6e4, 0, (age - life) / YR) });
    if (st.T < 60) { st.phase = 13; st.name = PHASES[13]; }
    return st;
  }
  if (age < life) {
    const u = (age - tms) / (life - tms), L = Math.min(LT * lerp(1, 1.6, u), 2.5e6 * sL), wr = mm > 32;
    const T = wr ? lerp(28000, 90000, u ** 3) : lerp(18000, 3600, smooth(0.05, 0.4, u));
    return mk(7, L, Math.sqrt(L / sig) * (TSUN / T) ** 2, M * (1 - (wr ? 0.55 : 0.25) * u), { ...x, wr });
  }
  const sinceSN = age - life, sn = Math.exp(-sinceSN / (0.25 * YR));
  if (mm < 22) { const Mn = clamp(1.25 + 0.03 * (mm - 8), 1.2, 2.1) * d.M0; const P0 = 0.02, P = Math.sqrt(P0 * P0 + 2 * 4e-13 * sinceSN * P0); return { ...mk(sn > 0.01 ? 8 : 10, 1e-5 * sL + sn * 4e9, 1.7e-5 * sR * (1 + sn * 4e6), Mn, x), T: 6e5, rgb: [0.6, 0.75, 1], spin: P, snr: sinceSN, sn }; }
  const Mb = clamp(0.35 * mm - 2, 3, 70) * d.M0;
  return { ...mk(sn > 0.01 ? 8 : 11, sn * 6e9, 4.24e-6 * Mb * (1 + sn * 4e6), Mb, x), T: hawkingT(Mb), rgb: [0, 0, 0], snr: sinceSN, sn, spin: clamp(0.2 + 0.015 * mm, 0, 0.95) };
}

/** SYSTEM 11 - Black hole thermodynamics */
export const hawkingT = (M, L = { G: 1, c: 1, hbar: 1 }) => HBAR * L.hbar * (C * L.c) ** 3 / (8 * Math.PI * G * L.G * M * MSUN * KB);
export const evaporation = (M, L = { G: 1, c: 1, hbar: 1 }) => 5120 * Math.PI * (G * L.G) ** 2 * (M * MSUN) ** 3 / (HBAR * L.hbar * (C * L.c) ** 4);
export const schwarzschild = (M, L = { G: 1, c: 1 }) => 2 * G * L.G * M * MSUN / (C * L.c) ** 2;
/** Gravitational-wave inspiral time (Peters 1964), masses in Msun, a in m */
export const petersTime = (m1, m2, a) => 5 / 256 * C ** 5 * a ** 4 / (G ** 3 * m1 * m2 * (m1 + m2) * MSUN ** 3);

/** SYSTEM 12 - Habitable zone, Kopparapu et al. (2013), scaled to where liquid water exists in this chemistry. */
export function habitableZone(st, d) {
  const T = clamp(st.T, 2600, 7200) - 5780, k = Math.pow(d.Tchem, 4) || 1;
  const inn = 1.107 + 1.332e-4 * T + 1.58e-8 * T * T - 8.308e-12 * T ** 3 - 1.931e-15 * T ** 4;
  const out = 0.356 + 6.171e-5 * T + 1.698e-9 * T * T - 3.198e-12 * T ** 3 - 5.575e-16 * T ** 4;
  return [Math.sqrt(st.L / inn / k), Math.sqrt(st.L / out / k)];
}
export function spectralType(T, phase) {
  if (phase >= 9 && phase <= 11) return ['WD', 'NS', 'BH'][phase - 9];
  const c = [[30000, 'O', 50000], [10000, 'B', 30000], [7500, 'A', 10000], [6000, 'F', 7500], [5200, 'G', 6000], [3700, 'K', 5200], [2400, 'M', 3700], [1300, 'L', 2400], [500, 'T', 1300], [0, 'Y', 500]];
  for (const [lo, n, hi] of c) if (T >= lo) return n + Math.floor(clamp((hi - T) / (hi - lo) * 10, 0, 9.9)) + (phase === 2 || phase === 1 ? ' V' : phase === 3 ? ' IV' : phase === 7 ? ' I' : phase >= 4 && phase <= 6 ? ' III' : '');
  return '–';
}
