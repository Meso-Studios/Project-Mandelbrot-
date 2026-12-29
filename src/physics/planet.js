// SYSTEM 14 - Planet interiors: mass-radius relations for iron, rock, water and gas (Zeng+2016, Lopez & Fortney 2014).
// SYSTEM 15 - Climate: latitude-resolved energy balance with ice-albedo feedback, grey greenhouse and water-vapour runaway.
// SYSTEM 16 - Air: outgassing, weathering thermostat, Jeans escape and starlight stripping.
import { clamp, smooth, lerp, SIGMA_SB, G, MEARTH, REARTH, KB, MP, LSUN, AU, GYR, YR } from '../core/units.js';

export function planetRadius({ m, cmf = 0.325, water = 0, env = 0, F = 1, age = 5 }) {
  const mc = m * (1 - env);
  let rc = (1.07 - 0.21 * cmf) * Math.pow(mc, 1 / 3.7) * (1 + 0.30 * Math.pow(water, 0.75));
  if (mc < 0.02) rc = Math.cbrt(mc / (lerp(1.0, 0.45, smooth(0, 0.5, water)) * lerp(0.55, 0.75, cmf)));
  if (env < 1e-5) return rc;
  const thin = rc + 2.06 * Math.pow(Math.max(m, 0.5), -0.21) * Math.pow(env / 0.05, 0.59) * Math.pow(Math.max(F, 0.01), 0.044) * Math.pow(age / 5, -0.18);
  const l = Math.log10(m), pts = [[1, 3.4], [1.23, 3.9], [1.978, 9.3], [2.502, 11.0], [3, 11.4], [3.6, 11.5], [4.2, 10.4]];
  let big = l <= 1 ? 3.4 * 10 ** (0.5 * (l - 1)) : 10.4;
  for (let i = 0; i < pts.length - 1; i++) if (l >= pts[i][0] && l < pts[i + 1][0]) big = lerp(pts[i][1], pts[i + 1][1], (l - pts[i][0]) / (pts[i + 1][0] - pts[i][0]));
  big *= 1 + 0.4 * smooth(150, 3000, F);                                         // hot Jupiters puff up
  return lerp(thin, big, smooth(0.12, 0.55, env));
}
export function gravity(m, r) { return 9.81 * m / (r * r); }
export function escapeV(m, r) { return 11.186 * Math.sqrt(m / r); }               // km/s

export const psat = (T, k = 1) => { const t = clamp(T / k, 120, 640); return 0.006112 * Math.exp(17.67 * (t - 273.15) / (t - 29.65)); };
export function opticalDepth(g, T, k, RH = 0.7, water = 1) {
  const P = Math.max(1e-9, totalP(g)), vap = Math.min(RH * psat(T, k), water * 270);
  const c = 5.0 * Math.pow(Math.max(g.CO2, 0), 0.40) * Math.pow(P, 0.33);
  const steam = Math.min(4 * vap, Math.max(0.3, (SIGMA_SB * T ** 4 / 285 - 1) / 0.75 - c));             // Simpson-Nakajima limit: wet air can shed at most ~285 W/m²
  const v = (2.02 * Math.pow(vap, 0.29) + steam) * Math.pow(Math.min(1, P + vap), 0.15);   // line wings, then steam continuum
  return { tau: c + v + 1.9 * Math.pow(Math.max(g.CH4, 0), 0.42) + 0.9 * Math.pow(Math.max(g.H2, 0), 0.75), vap };
}
export const totalP = (g) => (g.N2 || 0) + (g.O2 || 0) + (g.CO2 || 0) + (g.CH4 || 0) + (g.H2 || 0) + (g.Ar || 0);

const NB = 24;
/**
 * Solve the latitude bands to steady state. S in W/m^2 at the planet, gases in bar.
 * `T0` is last epoch's temperature: a planet that was frozen tends to stay frozen (hysteresis is real).
 */
export function climate({ S, gases, grav = 9.81, obliq = 0.41, rotH = 24, ocean = 0.7, water = 1, k = 1, starT = 5772, T0 = 288, locked = false }) {
  const P = totalP(gases), T = T0 instanceof Float64Array ? T0.slice() : new Float64Array(NB).fill(T0), dx = 2 / NB;
  const D = clamp(0.47 * Math.pow(P, 0.8) * Math.pow(rotH / 24, 0.6) * 9.81 / grav + 0.03, 0.03, 60);
  const s2 = -(5 / 8) * (3 * Math.cos(obliq) ** 2 - 1) / 2 * 1.0;
  const iceA = lerp(0.35, 0.62, smooth(3000, 6500, starT)), haze = Math.max(0.765 * smooth(4, 40, gases.CO2), 0.35 * smooth(2, 12, P - gases.CO2));
  const ray = 0.08 * (1 - Math.exp(-P)) * lerp(0.3, 1, smooth(3000, 6500, starT));
  const tau = new Float64Array(NB), a = new Float64Array(NB), b = new Float64Array(NB), c = new Float64Array(NB), r = new Float64Array(NB);
  let Am = 0, vap = 0, ice = 0;
  const alb = (t) => {
    const tk = t / k, fi = water > 1e-4 ? smooth(269, 255, tk) : 0;
    const surf = lerp(ocean * 0.07 + (1 - ocean) * 0.24, iceA, fi);
    const cl = water > 1e-4 && ocean > 0 ? 0.62 * clamp(psat(t, k) / 0.012, 0, 1) ** 0.25 * smooth(0.01, 0.3, P) : 0.04;
    const A = 1 - (1 - surf) * (1 - ray) * (1 - 0.262 * cl);
    return Math.max(A, haze);
  };
  for (let it = 0; it < 40; it++) {
    let mx = 0; Am = 0; vap = 0; ice = 0; let sw = 0;
    for (let i = 0; i < NB; i++) {
      const x = -1 + (i + 0.5) * dx, ins = S / 4 * Math.max(0.05, 1 + s2 * (3 * x * x - 1) / 2);
      const od = opticalDepth(gases, T[i], k, 0.7, water); tau[i] = od.tau; vap += od.vap / NB;
      const A = clamp(alb(T[i]) + 0.13 * (3 * x * x - 1) / 2 * (1 - haze), 0.02, 0.95), olr = SIGMA_SB * T[i] ** 4 / (1 + 0.75 * tau[i]), o2 = opticalDepth(gases, T[i] + 1, k, 0.7, water).tau;
      const B = Math.max(0.6, SIGMA_SB * (T[i] + 1) ** 4 / (1 + 0.75 * o2) - olr);
      const xm = x - dx / 2, xp = x + dx / 2, dm = i ? D * (1 - xm * xm) / (dx * dx) : 0, dp = i < NB - 1 ? D * (1 - xp * xp) / (dx * dx) : 0;
      a[i] = -dm; c[i] = -dp; b[i] = B + dm + dp + 0.4;
      r[i] = ins * (1 - A) - olr + (i ? dm * (T[i - 1] - T[i]) : 0) + (i < NB - 1 ? dp * (T[i + 1] - T[i]) : 0);
      Am += A * ins; sw += ins; if (T[i] / k < 263 && water > 1e-4) ice += 1 / NB;
    }
    Am /= sw;
    for (let i = 1; i < NB; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; r[i] -= w * r[i - 1]; }
    let y = 0;
    for (let i = NB - 1; i >= 0; i--) { y = (r[i] - c[i] * (i < NB - 1 ? y : 0)) / b[i]; const s = clamp(y, -25, 25 + T[i] * 0.1); T[i] = clamp(T[i] + s, 3, 4000); mx = Math.max(mx, Math.abs(s)); }
    if (mx < 0.05) break;
  }
  let m = 0, lo = 1e9, hi = 0; for (const t of T) { m += t / NB; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  // Seas exist while vapour pressure is below what the whole inventory could supply and below the critical point (647 K)
  const inv = water * 270, seas = water > 1e-4 && vap < 0.96 * inv && m / k < 640, run = !seas && water > 1e-4 && m / k > 330;
  return { T: m, bands: T, Tmin: lo, Tmax: hi, albedo: Am, ice, vap, P: P + vap, snowball: ice > 0.93, runaway: run, liquid: seas && P + vap > 0.0061 && hi / k > 271 };
}

export const insolation = (Lsun, a) => Lsun * LSUN / (4 * Math.PI * (a * AU) ** 2);
/** Jeans escape parameter for a gas of molecular mass mu at exobase temperature T */
export const jeans = (m, r, mu, T) => G * m * MEARTH * mu * MP / (KB * T * r * REARTH);
export const WEIGHT = { H2: 2, CH4: 16, H2O: 18, N2: 28, O2: 32, Ar: 40, CO2: 44 };

export function classify(p, st) {
  if (p.env > 0.3) return p.m > 4100 ? 'Brown dwarf' : st && st.T > 1000 ? 'Hot giant' : 'Gas giant';
  if (p.env > 0.03 && p.m > 8) return 'Ice giant';
  if (p.env > 0.001) return 'Mini-Neptune';
  if (!st) return p.water > 0.1 ? 'Ice world' : 'Rocky world';
  if (st.T > 1300) return 'Lava world';
  if (st.runaway || (st.P > 20 && st.T > 500)) return 'Furnace world';
  if (st.liquid && !st.snowball) return p.ocean > 0.97 ? 'Ocean world' : st.ocean < 0.15 ? 'Dry world' : 'Living-zone world';
  if (st.ice > 0.6 || (p.water > 0.05 && st.T < 260)) return p.m < 0.02 ? 'Icy dwarf' : 'Ice world';
  if (st.P < 1e-3) return p.m < 0.02 ? 'Dwarf planet' : 'Bare rock';
  return 'Desert world';
}
/** Radiogenic heat from ²³⁸U, ²³⁵U, ²³²Th, ⁴⁰K relative to a 4.56-Gyr-old rock like ours */
export function radiogenic(ageGyr) {
  const t = 4.56 - ageGyr, h = (f, hl) => f * Math.pow(2, t / hl);
  return h(0.40, 4.468) + h(0.015, 0.704) + h(0.42, 14.05) + h(0.165, 1.248);
}
