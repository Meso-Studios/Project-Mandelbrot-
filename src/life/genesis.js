// SYSTEM 25 - Genesis. What life is made of is itself rolled from physics. Every place offers solvents; every solvent
// favours some scaffolds; every scaffold can store memory in several ways. Carbon, water and a DNA-like tape win most
// often because their chemistry is fastest. Sometimes something else wins.
import { Rng, hash2, hash3, u01 } from '../core/rng.js';
import { clamp } from '../core/units.js';
import { Heredity, GENES, TRAITS, T } from './dna.js';

// Liquid (or dense fluid) media, with the temperatures where they flow, in our chemistry's kelvin.
export const SOLVENTS = {
  water: { n: 'water', lo: 258, hi: 395, T0: 250, dT: 130 }, brine: { n: 'ammonia brine', lo: 176, hi: 262, T0: 170, dT: 100 }, methane: { n: 'liquid methane', lo: 88, hi: 155, T0: 82, dT: 75 },
  acid: { n: 'sulphuric acid mist', lo: 300, hi: 620, T0: 290, dT: 320 }, scco2: { n: 'supercritical carbon dioxide', lo: 306, hi: 760, T0: 300, dT: 440 }, melt: { n: 'molten rock', lo: 1250, hi: 2600, T0: 1150, dT: 1400 }, sky: { n: 'open sky', lo: 90, hi: 900, T0: 80, dT: 800 },
};
// kinetics: relative chance per unit time that this pairing starts to copy itself
export const SCAFFOLDS = {
  carbon: { n: 'carbon', k: { water: 1, brine: 0.10, methane: 0.012, acid: 0.004, scco2: 0.012, sky: 0.006 }, hue: 0.3 },
  silicon: { n: 'silicon', k: { acid: 0.02, melt: 0.010, methane: 0.006, scco2: 0.004 }, hue: 0.58 },
  metal: { n: 'metal oxide', k: { water: 0.035, scco2: 0.012, melt: 0.006, acid: 0.006 }, hue: 0.08 },
  boron: { n: 'boron and nitrogen', k: { brine: 0.018, methane: 0.004 }, hue: 0.8 },
  sulfur: { n: 'sulphur and phosphorus', k: { acid: 0.016, water: 0.012, scco2: 0.006 }, hue: 0.15 },
  plasma: { n: 'charged dust', k: { sky: 0.006, melt: 0.001 }, hue: 0.7 },
};
const CARRIER = {
  dna: { n: 'double-stranded tape', poly: 1 }, rna: { n: 'single-stranded tape', poly: 1, mut: 4 }, pna: { n: 'peptide tape', poly: 1, mut: 0.7 },
  fold: { n: 'folded shapes that teach their fold', ca: 1, mut: 1.5 }, crystal: { n: 'flaws in a growing crystal', ca: 1, mut: 0.6 }, waves: { n: 'standing chemical waves', ca: 1, mut: 2.5 },
  droplet: { n: 'the mix inside a droplet', ca: 1, mut: 3 }, magnet: { n: 'magnetic domains', ca: 1, mut: 0.9 }, knots: { n: 'knots in long loops', ca: 1, mut: 0.8 }, helix: { n: 'twists in a dust spiral', ca: 1, mut: 2 },
};
const FIT = { carbon: { dna: 78, rna: 7, pna: 5, fold: 3, droplet: 3, knots: 2, waves: 2 }, silicon: { crystal: 5, fold: 2, waves: 2, knots: 2, pna: 1 }, metal: { magnet: 4, crystal: 5, waves: 2 }, boron: { pna: 4, fold: 3, droplet: 3 }, sulfur: { droplet: 4, waves: 4, fold: 2 }, plasma: { helix: 6, waves: 3, magnet: 1 } };
const MINDS = {
  neurons: { n: 'one central brain', f: 1 }, net: { n: 'a nerve net with no centre', f: 0.8 }, swarm: { n: 'a mind shared across many bodies', f: 0.9 }, lattice: { n: 'thoughts that ring through a crystal', f: 0.75 }, tides: { n: 'slow chemical weather', f: 0.6 }, field: { n: 'patterns in a magnetic field', f: 0.8 }, none: { n: 'nothing that thinks', f: 0 },
};
const MFIT = { carbon: { neurons: 72, net: 14, swarm: 9, tides: 3, none: 2 }, silicon: { lattice: 5, tides: 3, none: 4 }, metal: { field: 4, lattice: 3, swarm: 2, none: 3 }, boron: { net: 3, tides: 3, none: 4 }, sulfur: { tides: 4, swarm: 3, none: 4 }, plasma: { field: 6, swarm: 2, none: 2 } };
const weighted = (r, o) => { let s = 0; for (const k in o) s += o[k]; let u = r.next() * s; for (const k in o) if ((u -= o[k]) < 0) return k; return Object.keys(o)[0]; };

/** Which media exist right now on this world? Values 0..1 say how much of the place they fill. */
export function media({ solid, T, Tmin, Tmax, P, water, liquid, subOcean, CO2, icy, oc }) {
  const m = {};
  if (liquid) m.water = clamp(water * 2, 0, 1);
  if (subOcean) { m.water = 0.12; m.brine = 0.25; }
  if (solid && icy && Tmin < 150 && Tmax > 90 && P > 0.25) m.methane = 0.6;
  if (solid && CO2 > 5 && T > 330 && T < 900) m.acid = 0.4;
  if (solid && CO2 > 74 && T > 306 && T < 760) m.scco2 = 1;
  if (solid && Tmax > 1300 && Tmax < 2600) m.melt = clamp((Tmax - 1300) / 300, 0, 1);
  if (!solid && T > 90 && T < 900) m.sky = 1;
  return m;
}
/** Total rate of spontaneous self-copying (per Gyr) and the odds of each pairing. */
export function sparkRate(m, Tk, lawFactor, luck) {
  const list = []; let sum = 0;
  for (const s in m) for (const c in SCAFFOLDS) {
    const k = SCAFFOLDS[c].k[s]; if (!k) continue; const S = SOLVENTS[s], mid = (S.lo + S.hi) / 2, w = (S.hi - S.lo) / 2;
    const fit = s === 'water' && m.brine ? 1 : Math.exp(-(((Tk - mid) / w) ** 2)), chem = c === 'carbon' ? lawFactor : Math.max(lawFactor, 0.3);
    const q = k * m[s] * fit * chem * luck; if (q > 0) { sum += q; list.push([q, c, s]); }
  }
  return { sum, list };
}
export function choose(r, { list, sum }) { let u = r.next() * sum; for (const x of list) if ((u -= x[0]) < 0) return x; return list[list.length - 1]; }

/** SYSTEM 26 - Machine heredity: memory is a row of cells, and the body is what those cells become after an
 *  automaton law (invented for this biosphere, tuned near the edge of chaos) has run on them. */
export class AutomatonHeredity {
  constructor(seed) {
    const r = new Rng(seed ^ 0xca11); this.seed = seed; this.kind = 'automaton'; this.B = 2 + r.int(4); this.n = 1; this.gene = 34; this.size = GENES * this.gene; this.steps = 7 + r.int(12);
    const k = this.B, lam = r.range(0.35, 0.62) * (1 - 1 / k) * 1.5; this.rule = new Uint8Array(k ** 3); for (let i = 1; i < this.rule.length; i++) this.rule[i] = r.chance(lam) ? 1 + r.int(k - 1) : (i / k | 0) % k;
    this.w = new Float32Array(GENES * k * 2); for (let i = 0; i < this.w.length; i++) this.w[i] = r.normal(); this.a = new Uint8Array(this.gene); this.b = new Uint8Array(this.gene);
    this.glyphs = r.pick(['·○◐●◉◎', '░▒▓█▚▞', '⌁⌇⌒⌓⏦⏥', '╱╲╳│─┼', '◇◈◆❖⬖⬗']);
  }
  random(r) { const g = new Uint8Array(this.size); for (let i = 0; i < g.length; i++) g[i] = r.int(this.B); return g; }
  run(g, t, steps = this.steps, each) {
    const n = this.gene, k = this.B, R = this.rule; let { a, b } = this; for (let i = 0; i < n; i++) a[i] = g[t * n + i];
    for (let s = 0; s < steps; s++) { if (each) each(a, s); for (let i = 0; i < n; i++) b[i] = R[(a[i ? i - 1 : n - 1] * k + a[i]) * k + a[i + 1 < n ? i + 1 : 0]]; [a, b] = [b, a]; }
    return a;
  }
  trait(g, t) {
    const a = this.run(g, t), n = this.gene, k = this.B; let s = 0;
    for (let i = 0; i < n; i++) s += this.w[(t * 2 + (i & 1)) * k + a[i]] + 0.45 * this.w[(t * 2 + (i & 1)) * k + g[t * n + i]];
    return 1 / (1 + Math.exp(-s * 0.26));
  }
  express(g, out = new Float32Array(GENES)) { for (let t = 0; t < GENES; t++) out[t] = this.trait(g, t); return out; }
  mutate(g, r, donor) {
    const h = g.slice(), i = r.int(this.size), t = Math.floor(i / this.gene), o = t * this.gene, u = r.next();
    if (u < 0.75) { h[i] = (h[i] + 1 + r.int(this.B - 1)) % this.B; return [h, t, `cell ${i + 1} flips`]; }
    if (u < 0.88) { const f = h[o]; for (let j = o; j < o + this.gene - 1; j++) h[j] = h[j + 1]; h[o + this.gene - 1] = f; return [h, t, `row ${t + 1} slips`]; }
    const s = (donor && u < 0.96 ? donor : g), q = donor && u < 0.96 ? o : r.int(GENES) * this.gene; h.set(s.subarray(q, q + this.gene), o); return [h, t, `row ${t + 1} overwritten`];
  }
  text(g, a = 0, b = g.length) { let s = ''; for (let i = a; i < b; i++) s += this.glyphs[g[i]]; return s; }
}
export function makeHeredity(o) { return o.ca ? new AutomatonHeredity(o.hseed) : Object.assign(new Heredity(o.hseed, o.bases), { kind: 'tape' }); }

/** Roll the full design of a new origin of life. A small share are thrown together with no regard for what is likely. */
export function rollOrigin(r, scaffold, solvent, bases, seed) {
  const wild = r.chance(0.04), carrier = wild ? r.pick(Object.keys(CARRIER)) : weighted(r, FIT[scaffold]), mind = wild ? r.pick(Object.keys(MINDS)) : weighted(r, MFIT[scaffold]), C = CARRIER[carrier], S = SOLVENTS[solvent];
  const normal = scaffold === 'carbon' && solvent === 'water' && carrier === 'dna';
  const form = scaffold === 'carbon' && !wild ? (solvent === 'sky' ? 'floater' : 'flesh') : scaffold === 'plasma' ? 'plasma' : solvent === 'sky' ? 'floater' : r.pick(scaffold === 'boron' || scaffold === 'sulfur' ? ['fractal', 'flesh', 'lattice'] : ['crystal', 'fractal', 'lattice']);
  return {
    scaffold, solvent, carrier, mind, wild, normal, ca: !!C.ca, hseed: hash2(seed, r.u32()), bases: normal ? bases : r.pick([2, 4, 4, 6, 8]), mut: C.mut || 1, mindF: MINDS[mind].f, form, hue: SCAFFOLDS[scaffold].hue,
    T0: S.T0, dT: S.dT, oxygenic: scaffold === 'carbon' && solvent === 'water', pace: solvent === 'water' ? 1 : solvent === 'methane' ? 0.25 : solvent === 'melt' ? 3 : 0.6,
    // KIFS fractal body law: unique to this biosphere
    frac: { k: r.range(1.6, 2.6), ax: r.range(-0.9, 0.9), ay: r.range(-0.9, 0.9), az: r.range(-0.9, 0.9), p: r.range(2, 9), fold: r.int(3) },
    text: `${cap(SCAFFOLDS[scaffold].n)} in ${S.n}. Memory kept as ${C.n}. Mind: ${MINDS[mind].n}.`,
    names: { scaffold: SCAFFOLDS[scaffold].n, solvent: S.n, carrier: C.n, mind: MINDS[mind].n },
  };
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);
