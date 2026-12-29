// Turns simulated state into what the planet shaders need: colours from chemistry, haze from air, plates from the seed.
import { Rng, hash2, hash3, u01 } from '../core/rng.js';
import { clamp, lerp, smooth, blackbodyRGB } from '../core/units.js';
import { planetElements } from '../physics/matter.js';

export const hsl = (h, s, l) => { const f = (n) => { const k = (n + h * 12) % 12; return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1)); }; return [f(0), f(8), f(4)]; };
const lin = (c) => c.map((v) => Math.pow(v, 2.2)), mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Mineral tints of elements when they are abundant in a crust
const TINT = { 5: [0.8, 0.78, 0.7], 6: [0.12, 0.12, 0.13], 11: [0.85, 0.82, 0.76], 12: [0.55, 0.56, 0.52], 13: [0.72, 0.68, 0.64], 14: [0.7, 0.64, 0.56], 16: [0.86, 0.74, 0.22], 19: [0.76, 0.66, 0.54], 20: [0.86, 0.84, 0.78], 22: [0.3, 0.3, 0.36], 24: [0.25, 0.5, 0.35], 25: [0.55, 0.32, 0.42], 26: [0.62, 0.28, 0.14], 27: [0.2, 0.3, 0.62], 28: [0.36, 0.55, 0.42], 29: [0.2, 0.52, 0.45], 30: [0.62, 0.62, 0.68], 79: [0.8, 0.6, 0.2], 80: [0.7, 0.16, 0.14], 82: [0.36, 0.36, 0.42], 92: [0.62, 0.66, 0.2] };
export const elementRGB = (Z) => TINT[Z] || hsl((Z * 0.137) % 1, 0.45, 0.45);
/** What colour is a leaf whose pigment soaks up light best at this point of the spectrum? */
export function pigmentRGB(p) { const nm = 350 + 500 * p; if (nm > 760) return [0.05, 0.045, 0.06]; const hueAbs = nm < 440 ? 0.72 : nm < 490 ? 0.62 : nm < 530 ? 0.45 : nm < 580 ? 0.28 : nm < 620 ? 0.09 : 0.0, k = clamp((nm - 420) / 260, 0, 1); const h = (hueAbs + 0.5) % 1; return lin(hsl(nm > 620 ? 0.32 + 0.08 * (1 - (nm - 620) / 140) : h, 0.55, 0.36 - 0.1 * k)); }

export function landform(p) {
  const r = new Rng(hash2(p.seed, 0x7ec)), n = p.nplates || 8, P = new Float32Array(64), Q = new Float32Array(64), alive = (p.plates ?? 0) > 0.3;
  for (let i = 0; i < 16; i++) { const v = r.unitVec(), k = r.unitVec(); P.set([v[0], v[1], v[2], r.range(-0.5, 1)], i * 4); Q.set([k[0], k[1], k[2], r.range(0.002, 0.012) * (r.chance(0.5) ? 1 : -1)], i * 4); }
  return { P, Q, n: Math.min(16, n), seed: p.seed, mode: p.relief2 ? 2 : alive ? 1 : 0, relief: clamp((p.relief || 8) / 8.5, 0.35, 2.4), crater: 0, land: clamp(0.62 - 0.25 * (1 - (p.ocean ?? 0.7)), 0.4, 0.62), stepMyr: 2, base: p.relief2?.tex, ver: p.relief2?.ver };
}
/** Rock colours from the crust's own mix of elements */
export function groundColor(matter, p, f, ageS) {
  f = f || { O2: 0, ocean: 0, P: 0, rough: true }; const seed = p.seed >>> 0, P = f.P; if (!p.el || Math.abs(p.elAge - ageS) > 3e15) { p.el = planetElements(matter, p, f.rough ? null : f, ageS); p.elAge = ageS; }
  const cr = p.el.crust, r = new Rng(hash2(seed, 0xc01)); let c = [0, 0, 0], W = 0; for (const z of [11, 12, 13, 14, 16, 19, 20, 22, 24, 25, 26, 27, 28, 29, 6]) { const w = Math.pow(cr[z], 0.55) * r.lognormal(1, 0.28) * (z === 26 ? 1 + 2.2 * smooth(1e-3, 0.02, f.O2) + 1.1 * (f.ocean < 0.05 && P > 1e-3 ? 1 : 0) : 1), t = elementRGB(z); for (let i = 0; i < 3; i++) c[i] += w * t[i]; W += w; }
  c = c.map((x) => x / (W || 1)); { const rust = 0.5 * smooth(1e-3, 0.03, f.O2) + 0.18 * (P > 1e-3 ? 1 : 0); c = mix3(c, [0.64, 0.49, 0.32], rust); } const famous = elementRGB(p.el.famous); return { rockA: lin(mix3(c, famous, 0.18)), rockB: lin(mix3(mix3(c, [0.2, 0.19, 0.2], 0.55), famous, 0.1)) };
}
export function lookOf(p, f, star, ctx) {
  // ctx: {matter, ageS, civ, veg, gfx, q, time, spinAngle, tMyr}
  const { matter, ageS } = ctx, gas = p.env > 0.05, P = f.P, seed = p.seed >>> 0, sunC = star.rgb.map((c) => c * 1.0), H = clamp(0.0085 * (f.T / 288) * (9.81 / p.g) / p.r * 1.3, 0.0025, 0.05);
  let tauR = [0, 0, 0], tauM = [1, 1, 1, 0];
  if (!gas) {
    const a = Math.min(Math.pow(Math.max(P, 0), 0.85), 5) * clamp(9.81 / p.g, 0.4, 3); tauR = [0.046 * a, 0.108 * a, 0.265 * a]; const dust = f.ocean < 0.1 && P > 0.002 && f.T < 700 ? 0.22 * smooth(0.001, 0.02, P) : 0.02 * Math.min(P, 2), organic = f.CH4 > 4e-4 && f.O2 < 1e-3 ? 0.5 * smooth(4e-4, 4e-3, f.CH4) : 0, thick = f.CO2 > 3 ? 2.6 * smooth(3, 40, f.CO2) : f.H2O > 1 ? 1.6 * smooth(1, 20, f.H2O) : 0, sm = ctx.civ ? clamp(ctx.civ.co2 * 0.12, 0, 0.2) : 0;
    const w = dust + organic + thick + sm + 1e-6, col = [0, 1, 2].map((i) => ([1, 0.72, 0.48][i] * dust + [1, 0.62, 0.25][i] * organic + (f.CO2 > 3 ? [1, 0.86, 0.58] : [0.95, 0.97, 1])[i] * thick + [0.7, 0.62, 0.5][i] * sm) / w); tauM = [...col, w];
  } else { const a = p.env > 0.3 ? 0.6 : 0.9; tauR = [0.03 * a, 0.075 * a, 0.19 * a]; tauM = [0.9, 0.92, 1, 0.03]; }
  const v = { seed, sun: [1, 0, 0], sunC, tauR, tauM, H: gas ? 0.008 : H, as: ctx.far ? 5 : ctx.q.atmo, time: ctx.time, spin: ctx.spin, ring: p.ring ? [p.ring.in, p.ring.out, p.ring.tau, 0] : null, ringC: p.ring ? (p.ring.ice === false ? [0.6, 0.5, 0.42] : p.ringRGB || [0.95, 0.88, 0.76]) : null, ringSeed: p.ring?.seed, ringT: p.ringT, far: ctx.far };
  if (gas) { v.gas = giantLook(p, f, ctx); return v; }
  const { rockA, rockB } = groundColor(matter, p, f, ageS);
  const dark = f.ocean < 0.02 && P < 0.01 ? 0.65 : 1;
  const L = p.L || (p.L = landform(p)), clean = clamp(P / 0.3, 0, 1) * 0.6 + clamp(f.ocean * 2, 0, 1) * 0.6 + (p.plates > 0.3 ? 0.4 : 0) + (f.T > 1000 ? 1 : 0); L.crater = clamp(1 - clean, 0, 1) * (p.isMoon && p.tide > 0.5 ? 0.05 : 1); if (L.crBaked !== undefined && Math.abs(L.crBaked - L.crater) > 0.2) { L.ver = (L.ver || 0) + 1; L.crBaked = L.crater; } if (L.crBaked === undefined) L.crBaked = L.crater; L.crater = L.crBaked;
  v.L = L; const cover = f.T > 250 && f.ocean > 0.01 ? clamp(0.28 + 0.36 * smooth(0.002, 0.03, f.H2O) + 0.3 * smooth(0.05, 1, f.H2O), 0, 1) * smooth(0.01, 0.2, P) : f.CO2 > 8 ? 1 : f.P > 0.05 ? 0.12 : 0;
  v.rock = {
    uBand: ctx.gfx.bands(p.key || p.name, f.bands), uSea: 0, uOcean: f.ocean, uLapse: 6.5 * Math.min(1, P * 2) * p.g / 9.81, uBio: clamp(f.landBio * 1.5, 0, 1), uCloud: clamp(cover, 0, 1), uCity: ctx.civ ? clamp((ctx.civ.tech - 0.05) * 0.55, 0, 1.4) : 0, uLava: smooth(900, 1500, f.T) + (p.isMoon ? clamp((p.tide - 0.5) * 0.06, 0, 0.3) : 0) + (ageS < 3e15 ? smooth(3e15, 3e14, ageS) : 0), uIceA: f.water > 1e-4 || f.ice > 0.01 ? 1 : 0, uKelv: matter.bond, uGeo: clamp(1.1 / p.r, 0.6, 2.5) * (ctx.far ? 1.4 : 1), uSat: 1,
    uRockA: rockA.map((x) => x * dark), uRockB: rockB.map((x) => x * dark), uVeg: ctx.veg || [0.05, 0.1, 0.03], uSeaC: ctx.sea || [0.006, 0.035, 0.09], uIceC: p.water > 0.02 && P < 0.01 ? [0.72, 0.68, 0.62] : [0.82, 0.88, 0.95], uCloudC: f.CO2 > 8 ? [0.92, 0.8, 0.55] : [0.95, 0.96, 1], uOre: ctx.ore || [0, 0, 0, 0], uHitD: ctx.hit || [0, 0, 1, 0],
  }; return v;
}
function giantLook(p, f, ctx) {
  const T = f.T, cls = T < 80 ? 0 : T < 150 ? 1 : T < 260 ? 2 : T < 800 ? 3 : T < 1350 ? 4 : 5, key = p.key || p.name; let G = p.gl;
  if (!G || G.cls !== cls) {
    const r = new Rng(hash2(p.seed, 0x6a5)), n = 96, px = new Uint8Array(n * 4), ice = p.env < 0.3 || p.m < 50, jets = Math.round(clamp(14 * Math.sqrt(10.5 / (f.rot || 10)) * Math.sqrt(p.r / 11), 3, 26)), hue = r.next();
    if (p.library?.giant) { const b = p.library.giant; for (let i = 0; i < n; i++) { const g = [b.bands[i * 3], b.bands[i * 3 + 1], b.bands[i * 3 + 2]].map((v) => 255 * Math.pow(v / 255, 2.0)); px.set([...g, clamp(b.wind[i] / 512 * 127 + 128, 0, 255)], i * 4); } }
    else {
      const pal = ice && cls < 3 ? [[0.42, 0.72, 0.82], [0.25, 0.5, 0.82], [0.62, 0.84, 0.86]] : [[[0.62, 0.66, 0.7], [0.45, 0.55, 0.7], [0.8, 0.8, 0.78]], [[0.92, 0.86, 0.74], [0.62, 0.4, 0.26], [0.84, 0.68, 0.48]], [[0.95, 0.95, 0.94], [0.7, 0.72, 0.76], [0.86, 0.82, 0.76]], [[0.3, 0.45, 0.72], [0.18, 0.28, 0.55], [0.45, 0.6, 0.8]], [[0.16, 0.13, 0.16], [0.26, 0.17, 0.14], [0.1, 0.1, 0.14]], [[0.4, 0.26, 0.2], [0.2, 0.12, 0.1], [0.55, 0.4, 0.3]]][cls];
      const tw = hsl(hue, 0.5, 0.5), sh = pal.map((c) => c.map((x, i) => clamp(x * (0.86 + 0.28 * r.next()) * 0.86 + tw[i] * 0.14, 0, 1))), ph = r.range(0, 6), ph2 = r.range(0, 6), w2 = r.range(1.7, 3.1), eq = r.range(0.2, 1) * (ice ? -1 : 1);
      for (let i = 0; i < n; i++) { const la = -90 + (i + 0.5) / n * 180, x = la / 180 * Math.PI, j = Math.sin(x * jets + ph) * 0.6 + 0.4 * Math.sin(x * jets * w2 + ph2), k = clamp(0.5 + 0.55 * j, 0, 1), c = mix3(mix3(sh[0], sh[1], k), sh[2], 0.5 + 0.5 * Math.sin(x * jets * 0.5 + ph2)), pole = smooth(55, 88, Math.abs(la)); const q = mix3(c, mix3(sh[1], [0.35, 0.4, 0.5], 0.4), pole * 0.6).map((v) => 255 * Math.pow(v, 2.0)); px.set([...q, clamp(128 + 70 * eq * Math.exp(-((la / 14) ** 2)) + 48 * Math.sin(x * jets + ph + 1.3), 0, 255)], i * 4); }
    }
    const tex = ctx.gfx.g.texture(1, n, { f: 'rgba8', data: px }), spot = new Float32Array(48), sc = new Float32Array(48); let ns = 0; const put = (la, lo, s, q, c) => { if (ns < 12) { spot.set([la, lo, s, 0], ns * 4); sc.set([...c, q], ns * 4); ns++; } };
    if (p.library?.giant) p.library.giant.spots.filter((s) => s.on).forEach((s) => put(s.lat * Math.PI / 180, s.lon * Math.PI / 180, s.size * Math.PI / 180, s.squash, s.rgb.map((v) => Math.pow(v / 255, 2))));
    else { const k = r.poisson(ice ? 1.2 : 4); for (let i = 0; i < k; i++) { const s = clamp(r.lognormal(0.045, 0.3), 0.015, 0.28); put(r.range(-1, 1), r.range(-3, 3), s, r.range(0.45, 0.85), hsl(r.pick([0.04, 0.07, 0.6, 0.1]), 0.5, r.range(0.25, 0.6))); } }
    if (G) ctx.gfx.g.free(G.tex); G = p.gl = { cls, tex, spot, spotC: sc, ns, turb: p.library ? 0.8 : clamp((ice ? 0.35 : 1) * r.lognormal(1, 0.12), 0.2, 1.4), poly: p.library ? p.library.giant.ring.poly : r.chance(0.35) ? 3 + r.int(6) : 0, haze: cls === 0 || ice ? 0.6 : 0.3, flow: 0.06 };
  }
  G.glow = T > 900 ? T : 0; return G;
}
/** Body -> equatorial frame: spin about +y, eastward positive. Column-major. */
export const spinMatrix = (a) => { const c = Math.cos(a), s = Math.sin(a); return new Float32Array([c, 0, -s, 0, 1, 0, s, 0, c]); };
