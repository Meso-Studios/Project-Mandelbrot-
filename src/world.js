// The world model: what exists where. Everything is a pure function of (seed, laws, index), worked out when you look.
import { Rng, hash2, hash3, hash4, pcg, u01 } from './core/rng.js';
import { clamp, lerp, smooth, YR, MYR, GYR, blackbodyRGB, MPC } from './core/units.js';
import { Cosmology } from './physics/cosmology.js';
import { Matter } from './physics/matter.js';
import { defaultLaws } from './physics/laws.js';
import { starState, schwarzschild } from './physics/stars.js';
import { formSystem, properName } from './physics/disk.js';
import { insolation, gravity } from './physics/planet.js';

export const BOX = 140;                                                            // comoving Mpc/h per side
const imfInv = (u) => { const w1 = 0.7617, w2 = 0.2383; if (u < w1) { const f = u / w1; return Math.pow(Math.pow(0.08, -0.3) + f * (Math.pow(0.5, -0.3) - Math.pow(0.08, -0.3)), -1 / 0.3); } const f = (u - w1) / w2; return Math.pow(Math.pow(0.5, -1.3) + f * (Math.pow(150, -1.3) - Math.pow(0.5, -1.3)), -1 / 1.3); };
const msLife = (m) => 0.95 * (1593.89 + 2706.708 * m ** 4 + 146.6143 * m ** 5.5 + m ** 7) / (0.0414196 * m * m + 0.3426349 * m ** 7);

export class Universe {
  constructor(seed, laws = defaultLaws(), name) {
    this.seed = seed >>> 0; this.laws = { ...defaultLaws(), ...laws }; this.cosmo = new Cosmology(this.laws); this.d = this.cosmo.d; this.matter = new Matter(this.laws, this.d, this.cosmo.bbn, this.seed);
    this.name = name || properName(new Rng(this.seed ^ 0xa3), 2) + ' universe'; this.t = 0; this.cat = null; this.sys = new Map(); this.gals = new Map();
  }
  get D() { return this.laws.D; }
  /** Attach the galaxies found by the N-body run and give each its nature. */
  attach(g) {
    const n = g.n, type = new Float32Array(n), born = new Float32Array(n), blue = new Float32Array(n), c = this.cosmo; this.cat = { ...g, type, born, blue };
    const lit = this.d.stars > 0.1 && c.aGal > 0 ? 1 : 0;
    for (let i = 0; i < n; i++) {
      const h = hash3(this.seed, 0x6a1, i), den = (g.dens[i] - 100) / 60, pE = clamp(0.06 + 0.22 * (g.mass[i] - 10) + 0.16 * (den - 0.8), 0.03, 0.85); type[i] = u01(h) < pE ? 0 : g.mass[i] < 9 && u01(pcg(h)) < 0.6 ? 2 : 1;
      const need = lerp(0.12, 0.42, u01(pcg(h ^ 5))) * (type[i] === 0 ? 0.75 : 1) / Math.max(0.2, c.L.s8 / 0.811); born[i] = lit ? need : 1e9; blue[i] = type[i] === 0 ? 0.05 + 0.15 * u01(h ^ 9) : 0.45 + 0.5 * u01(pcg(h ^ 11));
    }
    this.gals.clear(); return this.cat;
  }
  /** Position (box fractions) of galaxy i when the growth factor is D */
  galaxyPos(i, D, snaps) { const p = this.cat.pos; let k = 0; while (k < p.length - 2 && snaps[k + 1].D <= D) k++; const f = clamp((D - snaps[k].D) / Math.max(1e-6, snaps[k + 1].D - snaps[k].D), 0, 1), o = [0, 0, 0, 0]; for (let d = 0; d < 4; d++) { const a = p[k][i * 4 + d] / 65535; let q = p[k + 1][i * 4 + d] / 65535 - a; q -= Math.round(q); o[d] = a + q * f; } return o; }
  galaxy(i) {
    if (this.gals.has(i)) return this.gals.get(i);
    const seed = hash3(this.seed, 0x9a1, i), r = new Rng(seed), logM = this.cat ? this.cat.mass[i] : 10.7, type = this.cat ? this.cat.type[i] : 1, M = 10 ** logM, ell = type === 0, irr = type === 2, c = this.cosmo;
    const tForm = this.cat && this.cat.born[i] < 1e8 ? c.tOf(c.aAtGrowth(Math.min(this.cat.born[i], c.Dmax * 0.9)) || 0.1) : c.tOf(0.12), spin = clamp(r.lognormal(0.035, 0.22), 0.01, 0.12), bulge = ell ? 1 : irr ? 0.02 : clamp(r.lognormal(0.16, 0.25) * Math.pow(M / 5e10, 0.2), 0.03, 0.6);
    const kpc = 26 * Math.pow(M / 6e10, 0.36) * (ell ? 0.8 : clamp(spin / 0.035, 0.6, 1.7)), v = 220 * Math.pow(M / 6e10, 0.25) * Math.sqrt(this.laws.G), arms = ell || irr ? 0 : r.pick([2, 2, 2, 3, 4, 4, 5]);
    const G = {
      i, seed, name: properName(r) + ' galaxy', logM, type, ell, irr, spin, bulge, kpc, vkms: v, nStars: M / 0.42, formMyr: tForm / MYR, tau: ell ? 700 : irr ? 9000 : r.lognormal(4800, 0.16), arms, pitch: r.range(0.17, 0.46) * (bulge > 0.3 ? 0.75 : 1), armA: arms ? r.range(0.5, 0.95) : 0, bar: !ell && !irr && r.chance(0.6) ? r.range(0.3, 1) : 0,
      vflat: v / 978 / kpc, rd: 0.24 * r.range(0.8, 1.15), thick: irr ? 0.05 : 0.0075, gas: ell ? 0.03 : irr ? 1.2 : clamp(r.lognormal(1, 0.14), 0.5, 1.6), dust: ell ? 0 : clamp(r.lognormal(1, 0.2), 0.3, 2.2), smbh: 10 ** (8.2 + 1.1 * (logM + Math.log10(bulge) - 10.7) + r.normal(0, 0.3)), young: [0.5, 0.68, 1.0], oldRGB: [1.0, 0.76, 0.5], lifeK: this.d.life / (this.d.M0 ** 2), agnSeed: r.u32(),
    };
    G.vflat *= 1; G.omP = G.vflat / Math.sqrt(0.55 ** 2 + 0.0036); this.gals.set(i, G); return G;
  }
  /** Fill in what the galaxy is doing at time t (s) */
  galaxyNow(G, t) {
    const age = t / MYR - G.formMyr, sf = Math.exp(-Math.max(0, age - 3000) / G.tau * 0.6); G.gasNow = age < 0 ? 0 : G.gas * clamp(age / 400, 0, 1) * (G.ell ? 0.02 : sf); G.lightNow = age < 0 ? 0 : clamp(Math.exp(-Math.max(0, age - 14000) / 3e5), 0, 1);
    const cyc = Math.floor(age / 180), on = u01(hash3(G.agnSeed, 3, cyc)) < 0.035 + 0.5 * Math.exp(-age / 2500); G.agnNow = age > 100 && on ? 0.2 + 0.8 * u01(hash3(G.agnSeed, 4, cyc)) : 0.012; G.sfr = G.ell ? 0.01 : 10 ** (G.logM - 10.7) * 5.5 * sf * (age > 0 ? 1 : 0); return G;
  }
  /** Same arithmetic as STARS in gfx/galaxy.js */
  star(G, id, t) {
    const T = t / MYR, a = hash2(G.seed, id), b = pcg(a), c = pcg(b), d = pcg(c), e = pcg(d), u1 = u01(a), u2 = u01(b), u3 = u01(c), u4 = u01(d), u5 = u01(e), bulge = u1 <= G.bulge, om = (r) => G.vflat / Math.sqrt(r * r + 0.0036);
    let th = u3 * 2 * Math.PI, pos;
    if (bulge || G.ell) { let r = (G.ell ? 0.34 : 0.085) * u2 ** 1.6 / (1.02 - 0.97 * u2 ** 0.8) * 0.5; r = Math.min(r, 1.25); const z = 2 * u4 - 1, s = Math.sqrt(1 - z * z), o = om(r + 0.05) * T * 0.35; pos = [r * s * Math.cos(th + o), r * z * (G.ell ? lerp(0.62, 1, u01(G.seed)) : 0.72), r * s * Math.sin(th + o)]; if (G.bar > 0 && !G.ell) { const ph = -G.omP * T, x = pos[0] * (1 + 2.2 * G.bar), y = pos[2] * 0.75; pos[0] = Math.cos(ph) * x + Math.sin(ph) * y; pos[2] = -Math.sin(ph) * x + Math.cos(ph) * y; } }
    else { let r = Math.min(-G.rd * Math.log(1 - u2 * 0.985 + 1e-4) * (0.55 + 0.45 * u5) * 1.35, 1.3); const g = u4 * 2 - 1, z = G.thick * Math.sign(g) * Math.abs(g) ** 2.4 * (1 + r); th += om(r) * T; if (G.arms) { const ph = G.arms * (th - G.omP * T) - G.arms * Math.log(Math.max(r, 0.03) / 0.1) / Math.tan(G.pitch); th -= G.armA / G.arms * Math.sin(ph) * smooth(0.05, 0.2, r); } pos = [r * Math.cos(th), z, r * Math.sin(th)]; }
    const k = hash3(G.seed, id, 91), u = u01(k), m = imfInv(id < 1048576 ? 1 - (1 - u) * 0.10 : u), life = msLife(m) * G.lifeK, v = u01(pcg(k)); let birth, gen = 0, alive;
    if (life * 1.4 < 4000 && !bulge && !G.ell) { const cy = Math.max(life * 2.2, 30), ph = v * cy, n = Math.floor((T - G.formMyr - ph) / cy); gen = Math.max(0, n); birth = G.formMyr + ph + n * cy; const sf = G.gas * Math.exp(-Math.max(0, T - G.formMyr - 3000) / G.tau * 0.6); alive = n >= 0 && u01(hash4(G.seed, id, gen, 7)) <= sf && T - birth < life * 1.16; }
    else { birth = G.formMyr + (bulge || G.ell ? 900 * v : -G.tau * Math.log(1 - v * (1 - Math.exp(-14000 / G.tau)))); alive = T >= birth && T - birth < life * 1.16; }
    return { id, gen, M: m * this.d.M0, birth: birth * MYR, pos, alive, lifeMyr: life, bulge };
  }
  metal(G, st) { const r = Math.hypot(st.pos[0], st.pos[2]); return clamp(0.014 * Math.pow(Math.max(st.birth / this.cosmo.t0, 1e-3), 0.45) * Math.pow(10, 0.35 - 0.95 * r + 0.25 * (G.logM - 10.7)) * (0.7 + 0.6 * u01(hash3(G.seed, st.id, 17))), 1e-5, 0.09); }
  system(G, id, t, gen) {
    const s = this.star(G, id, t); if (gen !== undefined && gen !== s.gen) { const cy = Math.max(s.lifeMyr * 2.2, 30); s.birth += (gen - s.gen) * cy * MYR; s.gen = gen; }
    const key = `${G.i}:${id}:${s.gen}`; if (this.sys.has(key)) return this.sys.get(key);
    const S = formSystem({ seed: hash4(G.seed, id >>> 0, Math.floor(id / 4294967296), s.gen), M: s.M, Z: this.metal(G, s), birth: s.birth, laws: this.laws, d: this.d, matter: this.matter }); Object.assign(S, { key, gal: G.i, id, gen: s.gen, pos: s.pos }); if (this.sys.size > 400) this.sys.delete(this.sys.keys().next().value); this.sys.set(key, S); return S;
  }
  starAt(S, t) { const st = starState(S.M, t - S.birth, this.d); if (S.massK) { st.M *= S.massK; } return st; }
  bh(G) { return { M: G.smbh, rs: schwarzschild(G.smbh, this.laws), accretion: G.agnNow }; }
}
/** Treat a moon as a small planet so the same machinery can simulate and draw it */
export function moonWorld(m, p, sys) {
  if (m.world) return m.world; const r = new Rng(m.seed), g2 = m.m * m.m / m.r ** 4;
  return (m.world = { ...m, a: p.a, e: p.e, i: p.i, hits: 0, F: p.F, rot0: m.period / 3600, period: p.period, lock: 0, obliq: 0, parent: p, vol: { N2: 1.9 * g2 * (m.water > 0.02 ? 3 : 0.4), CO2: 20 * g2 * (m.water > 0.02 ? 0.02 : 1), H2O: 270 * (m.water / 2.6e-4) * g2, Ar: 0.01 * g2 }, relief: clamp(8.5 * 9.81 / m.g, 1, 40), ocean: m.water > 1e-5 ? clamp(Math.sqrt(m.water / 2.6e-4) * 0.71, 0, 1) : 0, plates: 0.1, nplates: 6, moons: [], oceans: m.water / 2.6e-4 * m.m, rot: m.period / 3600, prec: 0, inc: 0, O: 0, w: 0, M0: p.M0 });
}
export function frameAt(h, t) {   // state of a simulated world at age t (s)
  const f = h.frames; if (!f.length) return null; let lo = 0, hi = f.length - 1; if (t <= f[0].t) return f[0]; if (t >= f[hi].t) return f[hi]; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (f[m].t <= t) lo = m; else hi = m; }
  const a = f[lo], b = f[hi], k = (t - a.t) / (b.t - a.t), o = { ...a }; for (const q of ['T', 'Tmin', 'Tmax', 'ice', 'P', 'N2', 'O2', 'CO2', 'CH4', 'H2', 'Ar', 'H2O', 'ocean', 'water', 'biomass', 'landBio', 'L', 'S', 'heat', 'rot']) o[q] = a[q] + (b[q] - a[q]) * k; o.bands = a.bands.map((v, i) => v + (b.bands[i] - v) * k); o.t = t; return o;
}
/** Quick guess before the full history has been simulated */
export function roughFrame(p, L, t) {
  const S = insolation(L, p.a), Te = 278.6 * Math.pow(S / 1361, 0.25) * 0.94, solid = p.env < 0.003, P = solid ? (p.vol ? Math.min(p.vol.N2 * 0.5, 3) * smooth(1.5, 6, 11.2 * Math.sqrt(p.m / p.r)) : 0) : 1000, T = Te + (P > 0.05 && solid ? 28 * Math.sqrt(Math.min(P, 4)) : 0), hot = T > 340;
  return { t, T, Tmin: T * 0.85, Tmax: T * 1.06, ice: T < 262 && p.water > 1e-5 ? 1 : 0, P, N2: P, O2: 0, CO2: hot ? P * 5 : 1e-3 * P, CH4: 0, H2: 0, Ar: 0, H2O: 0.01, ocean: !hot && T > 262 ? p.ocean ?? 0 : 0, water: p.oceans ?? 0, biomass: 0, landBio: 0, n: 0, L, S, heat: 1, rot: p.lock < t ? p.period / 3600 : p.rot0, bands: Float32Array.from({ length: 24 }, (_, i) => { const x = -1 + (i + 0.5) / 12; return T * (1.05 - 0.17 * x * x); }), rough: true, liquid: false };
}
