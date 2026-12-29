// SYSTEM 18 - Heredity. Real sequences, not trait sliders. Each gene has a promoter and a coding stretch:
//   letters -> codons -> amino acids -> folded score, then switched up or down by the regulatory network (regulation.js).
// Every origin of life invents its own genetic code. Mutations hit letters; bodies follow.
import { Rng, hash2, hash3, u01 } from '../core/rng.js';
import { clamp } from '../core/units.js';
import { NREG, NSIG, network, settle } from './regulation.js';

export const LETTERS = 'ACGTPZBS';
export const CODON = { 2: 5, 4: 3, 6: 2, 8: 2 };
// Hydropathy (Kyte-Doolittle), volume (cubic angstrom), charge at pH 7
export const AA = { A: [1.8, 88.6, 0], R: [-4.5, 173.4, 1], N: [-3.5, 114.1, 0], D: [-3.5, 111.1, -1], C: [2.5, 108.5, 0], Q: [-3.5, 143.8, 0], E: [-3.5, 138.4, -1], G: [-0.4, 60.1, 0], H: [-3.2, 153.2, 0.1], I: [4.5, 166.7, 0], L: [3.8, 166.7, 0], K: [-3.9, 168.6, 1], M: [1.9, 162.9, 0], F: [2.8, 189.9, 0], P: [-1.6, 112.7, 0], S: [-0.8, 89, 0], T: [-0.7, 116.1, 0], W: [-0.9, 227.8, 0], Y: [-1.3, 193.6, 0], V: [4.2, 140, 0] };
export const AAS = Object.keys(AA);
const HYD = AAS.map((a) => AA[a][0] / 3), VOL = AAS.map((a) => (AA[a][1] - 137) / 42), CHG = AAS.map((a) => AA[a][2] * 1.4);
export const TRAITS = ['heat optimum', 'heat range', 'light harvest', 'pigment colour', 'oxygen use', 'cell complexity', 'cell adhesion', 'body size', 'segments', 'limb pairs', 'limb length', 'limb shape', 'body stretch', 'armour', 'nerves', 'brain', 'eyes', 'bonding', 'grasping', 'brood size', 'meat eating', 'skin hue', 'markings', 'habitat', 'lifespan', 'copy repair', 'form: limb load', 'form: heat keeping', 'form: reach', 'form: eye size', 'form: hide', 'form: colour match', 'form: smoothness', 'form: chest', 'form: sails', 'form: feelers'];
export const GENES = TRAITS.length, GLEN = 14, PLEN = 10, NG = GENES + NREG;
export const T = Object.fromEntries(['topt', 'trange', 'photo', 'pigment', 'oxy', 'cell', 'multi', 'size', 'seg', 'limbs', 'limbLen', 'limbType', 'stretch', 'armor', 'nerve', 'brain', 'eyes', 'social', 'hands', 'brood', 'carn', 'hue', 'pattern', 'habitat', 'life', 'repair', 'form'].map((k, i) => [k, i]));
/** The ten form genes as measures from -1.2 to 1.2 */
export const formOf = (x) => Float32Array.from({ length: 10 }, (_, i) => (x[T.form + i] - 0.5) * 2.4);
export const geneName = (i) => (i < GENES ? TRAITS[i] : `switch ${String.fromCharCode(65 + i - GENES)}`);

/** A code table for one origin of life: codon index -> amino acid index (20 = stop). Neighbouring codons mean similar things. */
export function geneticCode(seed, B = 4) {
  const n = CODON[B], N = B ** n, r = new Rng(seed ^ 0xc0de), order = AAS.map((k, i) => [AA[k][0] + r.normal(0, 1.6), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const code = new Uint8Array(N), blocks = Math.min(N, Math.max(21, Math.floor(N / 2.4))), cuts = new Set([0]);
  while (cuts.size < blocks) cuts.add(r.int(N));
  const cs = [...cuts].sort((a, b) => a - b), m = cs.length;
  for (let b = 0; b < m; b++) { const aa = order[Math.floor(b / m * 20)]; for (let i = cs[b]; i < (cs[b + 1] ?? N); i++) code[i] = aa; }
  const count = (v) => { let c = 0; for (const x of code) if (x === v) c++; return c; };
  for (let a = 0; a < 20; a++) if (!count(a)) for (let t = 0; t < 400; t++) { const i = r.int(N); if (count(code[i]) > 1) { code[i] = a; break; } }
  for (let s = 0; s < Math.max(1, Math.round(N * 3 / 64)); s++) for (let t = 0; t < 99; t++) { const i = r.int(N); if (code[i] !== 20 && count(code[i]) > 1) { code[i] = 20; break; } }
  return code;
}
const logit = (p) => Math.log(clamp(p, 0.003, 0.997) / (1 - clamp(p, 0.003, 0.997)));
export const switchOn = (p, e) => 1 / (1 + Math.exp(-(logit(p) + 2.2 * (e - 0.5))));

/** Shared machinery: anything with proteins (or their stand-ins), promoters and motifs can be regulated and evolved. */
const signalMotifs = (seed, B) => Array.from({ length: NSIG }, (_, j) => ({ m: Uint8Array.from({ length: 5 }, (_, i) => hash3(seed, 21 + j, i) % B), q: u01(hash3(seed, 31, j)) < 0.5 ? -1.1 : 1.1 }));
export class Genome {
  /** Set the outside signals (heat, light, weight, air), each about -1 to 1 */
  feel(sig) { this.sig = Float32Array.from(sig); return this; }
  /** Expression levels of every gene plus cached network, and the finished traits */
  full(g) {
    const net = network(this, g), e = settle(net), x = new Float32Array(GENES);
    for (let t = 0; t < GENES; t++) x[t] = switchOn(this.score(g, t), e[t]);
    return { x, net, e };
  }
  express(g) { return this.full(g).x; }
  /** Trait after a change confined to one ordinary gene (switch genes need full()) */
  quick(g, t, net) { let s = net.bias[t] = this.basal(g, t); if (this.sigMotif) for (let j = 0; j < NSIG; j++) s += (net.E[t * NSIG + j] = this.bind(this.sigMotif, j, g, t) * this.sigMotif[j].q) * net.sig[j]; for (let j = 0; j < NREG; j++) s += (net.W[t * NREG + j] = this.bind(net.motif, j, g, t) * net.sign[j]) * net.reg[j]; return switchOn(this.score(g, t), 1 / (1 + Math.exp(-s))); }
  trait(g, t) { return this.full(g).x[t]; }
}
export class Tape extends Genome {
  constructor(seed, B = 4) {
    super(); this.kind = 'tape'; this.seed = seed; this.B = B; this.n = CODON[B]; this.code = geneticCode(seed, B); this.gene = PLEN + GLEN * this.n; this.size = NG * this.gene; this.pl = PLEN;
    this.w = new Float32Array(NG * GLEN * 3);                                       // which residues matter in each protein
    for (let i = 0; i < this.w.length; i++) this.w[i] = Math.sqrt(-2 * Math.log(u01(hash3(seed, 11, i)) + 1e-9)) * Math.cos(6.2831853 * u01(hash3(seed, 12, i)));
    this.recog = Uint8Array.from({ length: 21 * 5 }, (_, i) => hash3(seed, 13, i) % B);   // which letter each residue likes to touch
    this.sigMotif = signalMotifs(seed, B);
    this.prom = Float32Array.from({ length: PLEN * B }, (_, i) => (u01(hash3(seed, 14, i)) - 0.5) * 1.1);
  }
  random(r) { const g = new Uint8Array(this.size); for (let i = 0; i < g.length; i++) g[i] = r.int(this.B); return g; }
  aa(g, t, i) { let c = 0, o = t * this.gene + PLEN + i * this.n; for (let k = 0; k < this.n; k++) c = c * this.B + g[o + k]; return this.code[c]; }
  protein(g, t) { let s = ''; for (let i = 0; i < GLEN; i++) { const a = this.aa(g, t, i); if (a === 20) { s += '*'; break; } s += AAS[a]; } return s; }
  /** Folded score 0..1. A stop codon cuts the protein short and usually kills its job. */
  score(g, t) {
    let s = 0, len = 0;
    for (let i = 0; i < GLEN; i++) { const a = this.aa(g, t, i); if (a === 20) break; len++; const k = (t * GLEN + i) * 3; s += this.w[k] * HYD[a] + this.w[k + 1] * VOL[a] + this.w[k + 2] * CHG[a]; }
    const f = len / GLEN; return f * f / (1 + Math.exp(-s * 0.36)) + 0.02 * (1 - f);
  }
  motif(g, j) { const t = GENES + j, m = new Uint8Array(5); let q = 0; for (let i = 0; i < 5; i++) { const a = this.aa(g, t, 3 + i); m[i] = this.recog[a * 5 + i]; } for (let i = 0; i < GLEN; i++) { const a = this.aa(g, t, i); if (a === 20) break; q += CHG[a] + 0.35 * HYD[a]; } return { m, q }; }
  basal(g, t) { let s = 0; const o = t * this.gene; for (let i = 0; i < PLEN; i++) s += this.prom[i * this.B + g[o + i]]; return s; }
  bind(motif, j, g, t) { let best = 0; const o = t * this.gene, m = motif[j].m; for (let p = 0; p <= PLEN - 5; p++) { let c = 0; for (let i = 0; i < 5; i++) if (g[o + p + i] === m[i]) c++; if (c > best) best = c; } return best < 3 ? 0 : best === 3 ? 0.35 : best === 4 ? 0.9 : 1.7; }
  /** One heritable change: [new genome, gene touched, what happened]. Switch genes are guarded, so they change less often. */
  mutate(g, r, donor) {
    const h = g.slice(), B = this.B, u = r.next(); let t = r.int(NG); if (t >= GENES && r.chance(0.72)) t = r.int(GENES);
    const o = t * this.gene, e = o + this.gene, i = o + r.int(this.gene), pos = i - o < PLEN ? 'p' : 'c';
    if (u < 0.80) { const old = h[i]; h[i] = B >= 4 && r.chance(0.66) ? (old ^ 2) % B : (old + 1 + r.int(B - 1)) % B; return [h, t, `${geneName(t)} ${pos}.${i - o + 1}${LETTERS[old]}>${LETTERS[h[i]]}`]; }   // transitions twice as common (Kimura 1980)
    if (u < 0.87) { const k = r.chance(0.7) ? this.n : 1; for (let j = i; j < e; j++) h[j] = j + k < e ? h[j + k] : r.int(B); return [h, t, `${geneName(t)} ${pos}.${i - o + 1}del${k}`]; }
    if (u < 0.93) { const k = r.chance(0.7) ? this.n : 1; for (let j = e - 1; j >= i + k; j--) h[j] = h[j - k]; for (let j = i; j < Math.min(i + k, e); j++) h[j] = r.int(B); return [h, t, `${geneName(t)} ${pos}.${i - o + 1}ins${k}`]; }
    if (u < 0.965) { const len = Math.min(3 + r.int(24), e - i); for (let j = 0; j < len; j++) h[i + j] = (B - 1) - g[i + len - 1 - j]; return [h, t, `${geneName(t)} inv${len}`]; }
    if (donor && u < 0.99) { h.set(donor.subarray(o, e), o); return [h, t, `${geneName(t)} taken from a neighbour`]; }
    const s = r.int(NG) * this.gene; h.set(g.subarray(s, s + this.gene), o); return [h, t, `${geneName(t)} overwritten by a copy`];
  }
  text(g, a = 0, b = g.length) { let s = ''; for (let i = a; i < b; i++) s += LETTERS[g[i]]; return s; }
}
/** SYSTEM 26 - Machine heredity: memory is a row of cells, and each gene's product is what those cells become after an
 *  automaton law, invented by the anomaly that started this biosphere, has run on them. */
export class Machine extends Genome {
  constructor(seed, shape = {}) {
    super(); const r = new Rng(seed ^ 0xca11); this.kind = 'machine'; this.seed = seed; this.B = clamp(shape.states ?? 2 + r.int(4), 2, 5); this.n = 1; this.gene = 34; this.pl = 9; this.size = NG * this.gene; this.steps = shape.steps ?? 7 + r.int(12);
    const k = this.B, lam = (shape.lambda ?? r.range(0.35, 0.62)) * (1 - 1 / k) * 1.5; this.rule = new Uint8Array(k ** 3); for (let i = 1; i < this.rule.length; i++) this.rule[i] = r.chance(lam) ? 1 + r.int(k - 1) : (i / k | 0) % k;   // Langton's lambda sets how lively the law is
    this.w = Float32Array.from({ length: NG * k * 2 }, () => r.normal()); this.a = new Uint8Array(this.gene); this.b = new Uint8Array(this.gene); this.sigMotif = signalMotifs(seed, k); this.prom = Float32Array.from({ length: 9 * k }, () => r.range(-0.55, 0.55));
    this.glyphs = r.pick(['·○◐●◎', '░▒▓█▚', '╱╲╳│─', '◇◈◆❖⬖', '▁▃▅▇▉']);
  }
  random(r) { const g = new Uint8Array(this.size); for (let i = 0; i < g.length; i++) g[i] = r.int(this.B); return g; }
  run(g, t, each) {
    const n = this.gene, k = this.B, R = this.rule; let { a, b } = this; for (let i = 0; i < n; i++) a[i] = g[t * n + i];
    for (let s = 0; s < this.steps; s++) { if (each) each(a, s); for (let i = 0; i < n; i++) b[i] = R[(a[i ? i - 1 : n - 1] * k + a[i]) * k + a[i + 1 < n ? i + 1 : 0]]; const c = a; a = b; b = c; } return a;
  }
  score(g, t) { const a = this.run(g, t), n = this.gene, k = this.B; let s = 0; for (let i = 0; i < n; i++) s += this.w[(t * 2 + (i & 1)) * k + a[i]] + 0.45 * this.w[(t * 2 + (i & 1)) * k + g[t * n + i]]; return 1 / (1 + Math.exp(-s * 0.26)); }
  motif(g, j) { const a = this.run(g, GENES + j), m = a.slice(3, 8); let q = 0; for (let i = 0; i < this.gene; i++) q += a[i] - (this.B - 1) / 2; return { m, q }; }
  basal(g, t) { let s = 0; for (let i = 0; i < 9; i++) s += this.prom[i * this.B + g[t * this.gene + i]]; return s; }
  bind(motif, j, g, t) { let best = 0; const o = t * this.gene, m = motif[j].m; for (let p = 0; p <= 4; p++) { let c = 0; for (let i = 0; i < 5; i++) if (g[o + p + i] === m[i]) c++; if (c > best) best = c; } return best < 4 ? 0 : best === 4 ? 0.7 : 1.5; }
  mutate(g, r, donor) {
    const h = g.slice(), u = r.next(); let t = r.int(NG); if (t >= GENES && r.chance(0.72)) t = r.int(GENES); const o = t * this.gene, i = o + r.int(this.gene);
    if (u < 0.75) { h[i] = (h[i] + 1 + r.int(this.B - 1)) % this.B; return [h, t, `${geneName(t)}: cell ${i - o + 1} flips`]; }
    if (u < 0.88) { const f = h[o]; for (let j = o; j < o + this.gene - 1; j++) h[j] = h[j + 1]; h[o + this.gene - 1] = f; return [h, t, `${geneName(t)}: row slips`]; }
    const far = donor && u < 0.96, q = far ? o : r.int(NG) * this.gene; h.set((far ? donor : g).subarray(q, q + this.gene), o); return [h, t, `${geneName(t)}: row overwritten`];
  }
  text(g, a = 0, b = g.length) { let s = ''; for (let i = a; i < b; i++) s += this.glyphs[g[i]]; return s; }
}
