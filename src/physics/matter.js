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
      const B = binding(q, Z, L), Ba = Math.max(28.3 * L.alphaS, 1), qa = q > 100 ? binding(q - 4, Z - 2, L) + Ba - B - (Z > 87 && Z < 100 ? 0.27 : 0) : -9;           // football-shaped actinides hold on a little longer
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
    else if (z < 21) l = -3.35 - 0.155 * (z - 6) + (z % 2 ? -1.0 : 0) + (z === 8 ? 0.35 : z === 14 ? 0.2 : z === 12 ? -0.1 : 0) + (z === 9 ? -2.4 : 0);
    else if (z < 32) l = -4.5 - 0.17 * (z - 26) ** 2 * (z < 26 ? 2.7 : 1.85) + (z % 2 ? -0.9 : 0);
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

// SYSTEM 27 - The whole table, everywhere. Where each of the 118 elements was forged, when it first appeared in this
// universe, and how a planet sorts them: iron-lovers sink, rock-lovers float, gas-lovers fly, short-lived ones vanish.
const SID = new Set([26, 27, 28, 42, 44, 45, 46, 74, 75, 76, 77, 78, 79, 32, 43, 107, 108, 109, 110, 111]);
const CHA = new Set([16, 29, 30, 31, 33, 34, 47, 48, 49, 50, 51, 52, 80, 81, 82, 83, 84, 112, 113, 114, 115, 116]);
const ATM = new Set([1, 2, 7, 10, 18, 36, 54, 86, 118]);
export const affinity = (Z) => (ATM.has(Z) ? 'air' : SID.has(Z) ? 'iron' : CHA.has(Z) ? 'sulphide' : 'rock');
export function forge(Z) {
  if (Z <= 2) return 'the big bang'; if (Z === 3) return 'the big bang and small stars'; if (Z <= 5) return 'cosmic rays breaking bigger atoms';
  if (Z <= 7) return 'dying small stars'; if (Z <= 20) return 'exploding big stars'; if (Z <= 30) return 'exploding white dwarfs and big stars';
  if (Z <= 41 || [56, 57, 58, 82, 38, 39, 40, 50].includes(Z)) return 'slow neutron cooking in giant stars'; if (Z <= 98) return 'colliding neutron stars'; return 'the first second after neutron stars collide';
}
/** When does element Z first exist? (seconds) */
export function firstTime(Z, cosmo) {
  if (Z <= 3) return 200; const t = cosmo.aFirst > 0 ? cosmo.tOf(cosmo.aFirst) : Infinity, Y = 3.15576e7;
  return t + (Z <= 5 ? 5e6 : Z <= 7 ? 4e7 : Z <= 30 ? 3e6 : Z <= 41 ? 1.2e8 : 3e7) * Y;
}
// how strongly the first melts carry each element up into the crust
const KR = { 3: 14, 8: 1.05, 11: 9, 12: 0.12, 13: 4.2, 14: 1.45, 19: 60, 20: 2.2, 22: 6, 24: 0.05, 25: 0.6, 26: 0.13, 37: 80, 55: 90, 56: 60, 57: 30, 58: 30, 90: 60, 92: 70 };
/** Mass fractions of every element in a planet's core, mantle, crust, sea and air, at a given age (s). */
export function planetElements(mt, p, frame, age) {
  const r = new Rng(hash3(p.seed, 0xe1e, 3)), n = mt.n, out = { core: new Float64Array(119), mantle: new Float64Array(119), crust: new Float64Array(119), sea: new Float64Array(119), air: new Float64Array(119), total: new Float64Array(119) }, yr = age / 3.15576e7;
  const gas = p.env > 0.3, hot = clamp((p.F ?? 1) / 6, 0, 1), fc = gas ? 0.02 : clamp(p.cmf, 0.02, 0.9), fm = gas ? 0.05 : 1 - fc;
  for (let Z = 1; Z <= 118; Z++) {
    const e = mt.table[Z - 1], A = e.A, k = affinity(Z), spice = Math.pow(10, r.normal(0, Z > 30 ? 0.35 : 0.08)); let q = n[Z] * A * spice;
    if (gas) { /* giants keep nearly everything */ } else if (k === 'air') q *= Z === 1 ? 2e-5 + p.water * 0.15 : Z === 7 ? 4e-3 : 1e-6; else if (Z === 6) q *= 3e-3; else if (Z === 8) q *= 0.47 + p.water; else if (Z === 16 || CHA.has(Z)) q *= 0.12 * (1 - 0.8 * hot); else if ([11, 19, 37, 55, 9, 17, 35, 53].includes(Z)) q *= 0.25 * (1 - 0.7 * hot);
    if (e.logHalf < 30) q *= Math.pow(2, -Math.min(1000, yr / Math.pow(10, e.logHalf))) + (Z > 83 && Z < 92 ? 1e-9 : 0) * (n[92] + n[90]) / Math.max(n[Z], 1e-30);   // decay, topped up by uranium and thorium chains
    const kc = k === 'iron' ? 12 : k === 'sulphide' ? 1.6 : k === 'air' ? 0.05 : Z === 26 ? 12 : 0.02, kr = KR[Z] ?? (k === 'iron' ? (Z > 31 ? 4e-4 : 0.02) : k === 'rock' && Z > 30 ? 12 : 1.1), km = Z === 26 ? 0.14 : k === 'iron' ? (Z > 31 ? 3e-3 : 0.05) : 1;
    out.core[Z] = gas ? (Z > 2 ? q : 0) : q * kc; out.mantle[Z] = gas ? q : q * km; out.crust[Z] = gas ? 0 : q * kr; out.total[Z] = q;
    out.sea[Z] = Z === 1 ? 0.108 : Z === 8 ? 0.857 : q * ([11, 17, 35, 53, 5, 16, 12, 20, 19].includes(Z) ? 0.9 : 1e-5);
  }
  if (frame) { const P = (frame.N2 + frame.O2 + frame.CO2 + frame.CH4 + frame.Ar + frame.H2 + frame.H2O) || 1; out.air[7] = frame.N2 * 28 / P; out.air[8] = (frame.O2 * 32 + frame.CO2 * 32 + frame.H2O * 16) / P; out.air[6] = (frame.CO2 * 12 + frame.CH4 * 12) / P; out.air[18] = frame.Ar * 40 / P; out.air[1] = (frame.H2 * 2 + frame.H2O * 2 + frame.CH4 * 4) / P; for (const [z, f] of [[2, 5e-6], [10, 1.8e-5], [36, 1e-6], [54, 9e-8], [86, 1e-18]]) out.air[z] = f; if (gas) for (let Z = 1; Z <= 118; Z++) out.air[Z] = n[Z] * mt.table[Z - 1].A; }
  for (const k in out) { let s = 0; for (const v of out[k]) s += v; if (s > 0) for (let i = 0; i < 119; i++) out[k][i] /= s; }
  if (!gas) for (let Z = 1; Z <= 118; Z++) out.total[Z] = fc * out.core[Z] + fm * out.mantle[Z];
  // Which element is this world unusually rich in? (against the cosmic average)
  let best = 0, bz = 26; for (let Z = 21; Z <= 92; Z++) { const c = n[Z] * mt.table[Z - 1].A, f = c > 0 ? out.crust[Z] / c : 0; if (f > best && Z !== 26) { best = f; bz = Z; } } out.famous = bz;
  return out;
}
export const NAMES_LONG = 'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminium Silicon Phosphorus Sulphur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel Copper Zinc Gallium Germanium Arsenic Selenium Bromine Krypton Rubidium Strontium Yttrium Zirconium Niobium Molybdenum Technetium Ruthenium Rhodium Palladium Silver Cadmium Indium Tin Antimony Tellurium Iodine Xenon Caesium Barium Lanthanum Cerium Praseodymium Neodymium Promethium Samarium Europium Gadolinium Terbium Dysprosium Holmium Erbium Thulium Ytterbium Lutetium Hafnium Tantalum Tungsten Rhenium Osmium Iridium Platinum Gold Mercury Thallium Lead Bismuth Polonium Astatine Radon Francium Radium Actinium Thorium Protactinium Uranium Neptunium Plutonium Americium Curium Berkelium Californium Einsteinium Fermium Mendelevium Nobelium Lawrencium Rutherfordium Dubnium Seaborgium Bohrium Hassium Meitnerium Darmstadtium Roentgenium Copernicium Nihonium Flerovium Moscovium Livermorium Tennessine Oganesson'.split(' ');
