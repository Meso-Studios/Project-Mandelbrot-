// SYSTEM 9 - Atoms. A periodic table computed from the liquid-drop binding energy of this universe's own
// forces, seeded by stars. One atom in five (a knob) is a "strange twin": same element, different nucleus,
// with its own weight, bond strength, glow and half-life. The twins are rolled fresh for every universe.
import { Rng, hash2, hash3, u01 } from '../core/rng.js';
import { clamp } from '../core/units.js';

const NAMES = 'H He Li Be B C N O F Ne Na Mg Al Si P S Cl Ar K Ca Sc Ti V Cr Mn Fe Co Ni Cu Zn Ga Ge As Se Br Kr Rb Sr Y Zr Nb Mo Tc Ru Rh Pd Ag Cd In Sn Sb Te I Xe Cs Ba La Ce Pr Nd Pm Sm Eu Gd Tb Dy Ho Er Tm Yb Lu Hf Ta W Re Os Ir Pt Au Hg Tl Pb Bi Po At Rn Fr Ra Ac Th Pa U Np Pu Am Cm Bk Cf Es Fm Md No Lr Rf Db Sg Bh Hs Mt Ds Rg Cn Nh Fl Mc Lv Ts Og'.split(' ');
const ON = ['va', 'zor', 'qui', 'ne', 'thal', 'mir', 'ox', 'eli', 'dra', 'ky', 'ul', 'sen', 'bra', 'tyr', 'pho', 'lun', 'ax', 'ir', 'cae', 'om', 'vey', 'stra', 'gli', 'hep', 'jor', 'nyx'];

const MAGIC = [50, 82, 126, 184];
/** Bethe-Weizsaecker binding energy in MeV with forces scaled by the law engine, plus closed-shell bonuses. */
export function binding(A, Z, L) {
  if (A < 1) return 0;
  const s = L.alphaS, aC = 0.711 * L.alpha;
  const pair = (A % 2 ? 0 : Z % 2 ? -1 : 1) * 11.2 / Math.sqrt(A);
  const shell = MAGIC.reduce((q, g) => q + Math.exp(-(((Z - g) / 2.6) ** 2)) + Math.exp(-(((A - Z - g) / 3.4) ** 2)), 0) * 4.2 * s;
  return Math.max(0, (A > 60 ? shell : 0) + s * (15.75 * A - 17.8 * A ** (2 / 3)) - aC * Z * (Z - 1) / Math.cbrt(A) - s * 23.7 * (A - 2 * Z) ** 2 / A + pair);
}
export function periodicTable(L, seed) {
  const out = [];
  for (let Z = 1; Z <= 118; Z++) {
    // Isotopes on the beta-stable valley floor; keep the longest-lived, then the tightest bound.
    let A = Z === 1 ? 1 : 0, bb = 0, logHalf = -Infinity;
    for (let q = Z; q < Z * 2.8 + 6 && Z > 1; q++) {
      const zs = (4 * 23.7 * L.alphaS + 0.78) / (2 * (4 * 23.7 * L.alphaS / q + 0.711 * L.alpha / Math.cbrt(q)));
      if (Math.abs(zs - Z) > (Z % 2 ? 0.55 : 1.05)) continue;
      const B = binding(q, Z, L), Ba = Math.max(28.3 * L.alphaS, 1), qa = q > 100 ? binding(q - 4, Z - 2, L) + Ba - B : -9;
      const fiss = Z * Z / q * L.alpha / (L.alphaS * 49), gn = fiss > 1 ? -18 : qa > 1.5 ? clamp(1.61 * Z / Math.sqrt(qa) - 1.61 * Z ** (2 / 3) - 28.9, -20, 30) : 99;   // Geiger-Nuttall, log10 yr
      const lh = Math.min(gn, 30); if (lh > logHalf + 0.01 || (lh > logHalf - 0.01 && B / q > bb)) { logHalf = lh; A = q; bb = B / q; }
    }
    if (!A) { A = Math.round(2.5 * Z); logHalf = -20; } if (Z === 1 || logHalf >= 30) logHalf = 99;
    const r = new Rng(hash3(seed, 0xa70, Z));
    const nm = r.pick(ON) + r.pick(ON), mass = clamp(1 + r.normal(0.06, 0.1), 0.8, 1.5), bond = clamp(r.lognormal(1, 0.1), 0.5, 2);
    out.push({
      Z, A, sym: NAMES[Z - 1], B: bb, logHalf, bound: bb > 0 || Z === 1,
      twin: {
        name: nm[0].toUpperCase() + nm.slice(1) + (Z > 1 && r.chance(0.6) ? 'ium' : 'on'), sym: NAMES[Z - 1] + '*',
        mass, bond, hue: r.next(), logHalf: r.chance(0.72) ? 99 : r.range(3, 14), spin: r.int(7) / 2,
      },
    });
  }
  return out;
}
/** Number abundances relative to hydrogen: bang yields, then star yields (alpha ladder, iron peak, slow/rapid capture). */
export function abundances(L, d, bbn, Z = 0.014) {
  const m = Z / 0.014, X = Math.max(bbn.X, 1e-6), n = new Float64Array(119); n[1] = 1; n[2] = bbn.Y / 4 / X;
  n[3] = bbn.Li;
  for (let z = 4; z <= 118; z++) {
    let l;
    if (z === 4) l = -10.6; else if (z === 5) l = -9.3;
    else if (z < 21) l = -3.35 - 0.155 * (z - 6) + (z % 2 ? -1.0 : 0) + (z === 8 ? 0.35 : 0) + (z === 9 ? -2.4 : 0);
    else if (z < 32) l = -4.5 - 0.17 * (z - 26) ** 2 * (z < 26 ? 0.55 : 0.75) + (z % 2 ? -0.9 : 0);
    else l = -8.8 - 0.019 * (z - 32) + 0.7 * Math.exp(-(((z - 54) / 4) ** 2)) + 1.2 * Math.exp(-(((z - 78) / 4) ** 2)) + (z % 2 ? -0.5 : 0) - (z > 83 ? 1.6 : 0);
    let y = Math.pow(10, clamp(l, -14, 0)) * m * d.stars;
    if (z >= 6) y *= clamp(d.carbon * 1.03, 0, 1); if (z > d.Zmax) y = 0;
    n[z] = y;
  }
  return n;
}
export class Matter {
  constructor(L, d, bbn, seed) {
    this.L = L; this.seed = seed; this.share = L.strange; this.table = periodicTable(L, seed);
    this.n = abundances(L, d, bbn);
    // Bulk effect on rock: average over the elements that make planets
    const rock = [[8, 0.48], [12, 0.16], [14, 0.15], [26, 0.15], [13, 0.015], [20, 0.011], [28, 0.008], [16, 0.03]];
    let dm = 0, db = 0, heat = 0, w = 0;
    for (const [z, f] of rock) { const t = this.table[z - 1].twin; dm += f * (t.mass - 1); db += f * (t.bond - 1); if (t.logHalf < 20) heat += f * 10 ** (9.3 - Math.max(t.logHalf, 8)); w += f; }
    this.density = 1 + this.share * dm / w; this.bond = 1 + this.share * db / w; this.heat = this.share * heat / w;
    this.muta = 1 + this.share * Math.min(4, heat);
  }
  /** The i-th atom of a sample. Exactly one in every 1/share is strange. */
  atom(sample, i, mix) {
    const phase = u01(hash2(this.seed, sample)), f = this.share, strange = Math.floor((i + 1) * f + phase) > Math.floor(i * f + phase);
    let u = u01(hash3(this.seed ^ sample, i, 7)), z = 1;
    for (const [zz, p] of mix) { z = zz; if ((u -= p) < 0) break; }
    return { el: this.table[z - 1], strange };
  }
}
export const MIXES = {
  star: [[1, 0.92], [2, 0.078], [8, 0.0005], [6, 0.0003], [10, 0.0001], [7, 0.0001], [26, 0.0001]],
  rock: [[8, 0.488], [12, 0.167], [14, 0.152], [26, 0.149], [16, 0.018], [13, 0.012], [20, 0.009], [28, 0.005]],
  water: [[1, 0.66], [8, 0.33], [11, 0.005], [17, 0.005]],
  gas: [[1, 0.86], [2, 0.136], [6, 0.002], [7, 0.001], [8, 0.001]],
  life: [[1, 0.62], [8, 0.24], [6, 0.12], [7, 0.011], [20, 0.0022], [15, 0.0022], [16, 0.0004], [19, 0.0006], [11, 0.0004], [26, 0.0001]],
};
