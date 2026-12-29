// SYSTEM 18 - Heredity. Real sequences, not trait sliders: bases -> codons -> amino acids -> folded score -> trait.
// Every origin of life invents its own genetic code. Mutations hit letters; bodies follow.
import { Rng, hash2, hash3, u01 } from '../core/rng.js';
import { clamp } from '../core/units.js';

export const LETTERS = 'ACGTPZBS';
export const CODON = { 2: 5, 4: 3, 6: 2, 8: 2 };
// Hydropathy (Kyte-Doolittle), volume (Å³), charge at pH 7
export const AA = { A: [1.8, 88.6, 0], R: [-4.5, 173.4, 1], N: [-3.5, 114.1, 0], D: [-3.5, 111.1, -1], C: [2.5, 108.5, 0], Q: [-3.5, 143.8, 0], E: [-3.5, 138.4, -1], G: [-0.4, 60.1, 0], H: [-3.2, 153.2, 0.1], I: [4.5, 166.7, 0], L: [3.8, 166.7, 0], K: [-3.9, 168.6, 1], M: [1.9, 162.9, 0], F: [2.8, 189.9, 0], P: [-1.6, 112.7, 0], S: [-0.8, 89, 0], T: [-0.7, 116.1, 0], W: [-0.9, 227.8, 0], Y: [-1.3, 193.6, 0], V: [4.2, 140, 0] };
export const AAS = Object.keys(AA);
export const TRAITS = ['heat optimum', 'heat range', 'light harvest', 'pigment colour', 'oxygen use', 'cell complexity', 'cell adhesion', 'body size', 'segments', 'limb pairs', 'limb length', 'limb shape', 'body stretch', 'armour', 'nerves', 'brain', 'eyes', 'bonding', 'grasping', 'brood size', 'meat eating', 'skin hue', 'markings', 'habitat', 'lifespan', 'copy repair'];
export const GENES = TRAITS.length, GLEN = 14;
export const T = Object.fromEntries(['topt', 'trange', 'photo', 'pigment', 'oxy', 'cell', 'multi', 'size', 'seg', 'limbs', 'limbLen', 'limbType', 'stretch', 'armor', 'nerve', 'brain', 'eyes', 'social', 'hands', 'brood', 'carn', 'hue', 'pattern', 'habitat', 'life', 'repair'].map((k, i) => [k, i]));

/** A code table for one origin of life: codon index -> amino acid index (20 = stop). Similar codons mean similar things. */
export function geneticCode(seed, B = 4) {
  const n = CODON[B], N = B ** n, r = new Rng(seed ^ 0xc0de), order = AAS.map((k, i) => [AA[k][0] + r.normal(0, 1.6), i]).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const code = new Uint8Array(N), blocks = Math.max(21, Math.floor(N / 2.4));
  // Assign contiguous wobble blocks so one-letter slips usually swap like for like
  const seq = []; for (let i = 0; i < N; i++) { let j = 0, k = i; for (let q = 0; q < n; q++) { j = j * B + (k % B); k = Math.floor(k / B); } seq.push(i); }
  const cuts = new Set([0]); while (cuts.size < Math.min(blocks, N)) cuts.add(r.int(N));
  const cs = [...cuts].sort((a, b) => a - b), m = cs.length;
  for (let b = 0; b < m; b++) { const aa = b < 21 && m <= 21 ? order[Math.floor(b * 20 / m)] : order[Math.floor(b / m * 20)]; for (let i = cs[b]; i < (cs[b + 1] ?? N); i++) code[seq[i]] = aa; }
  const have = new Set(code); for (let a = 0; a < 20; a++) if (!have.has(a)) { const cnt = new Uint16Array(21); for (const c of code) cnt[c]++; for (let t = 0; t < 400; t++) { const i = r.int(N); if (cnt[code[i]] > 1) { code[i] = a; break; } } }
  for (let s = 0; s < Math.max(1, Math.round(N * 3 / 64)); s++) { for (let t = 0; t < 99; t++) { const i = r.int(N); let c = 0; for (const x of code) if (x === code[i]) c++; if (c > 1 && code[i] !== 20) { code[i] = 20; break; } } }
  return code;
}
export class Heredity {
  constructor(seed, B = 4) {
    this.seed = seed; this.B = B; this.n = CODON[B]; this.code = geneticCode(seed, B); this.gene = GLEN * this.n; this.size = GENES * this.gene;
    // Position-specific weights: which residues matter for each protein is set by this biosphere's chemistry
    this.w = new Float32Array(GENES * GLEN * 3);
    for (let i = 0; i < this.w.length; i++) this.w[i] = Math.sqrt(-2 * Math.log(u01(hash3(seed, 11, i)) + 1e-9)) * Math.cos(6.2831853 * u01(hash3(seed, 12, i)));
  }
  random(r) { const g = new Uint8Array(this.size); for (let i = 0; i < g.length; i++) g[i] = r.int(this.B); return g; }
  codonAt(g, i) { let c = 0; for (let k = 0; k < this.n; k++) c = c * this.B + g[i + k]; return c; }
  protein(g, t) { let s = ''; const o = t * this.gene; for (let i = 0; i < GLEN; i++) { const a = this.code[this.codonAt(g, o + i * this.n)]; if (a === 20) { s += '*'; break; } s += AAS[a]; } return s; }
  /** Trait value 0..1 from the folded score of its protein. A stop codon truncates it. */
  trait(g, t) {
    const o = t * this.gene; let s = 0, len = 0;
    for (let i = 0; i < GLEN; i++) {
      const a = this.code[this.codonAt(g, o + i * this.n)]; if (a === 20) break; len++;
      const p = AA[AAS[a]], k = (t * GLEN + i) * 3; s += this.w[k] * p[0] / 3 + this.w[k + 1] * (p[1] - 137) / 42 + this.w[k + 2] * p[2] * 1.4;
    }
    const f = len / GLEN; return 1 / (1 + Math.exp(-s * 0.36)) * f * f + 0.02 * (1 - f);
  }
  express(g, out = new Float32Array(GENES)) { for (let t = 0; t < GENES; t++) out[t] = this.trait(g, t); return out; }
  /** One heritable change. Returns [new genome, gene index touched (-1 = many), description]. */
  mutate(g, r, donor) {
    const h = g.slice(), B = this.B, u = r.next(), i = r.int(this.size), t = Math.floor(i / this.gene);
    if (u < 0.80) {                                                                 // substitution, transitions twice as common (Kimura 1980)
      const old = h[i]; h[i] = B >= 4 && r.chance(0.66) ? (old ^ 2) % B : (old + 1 + r.int(B - 1)) % B; return [h, t, `${LETTERS[old]}${i + 1}${LETTERS[h[i]]}`];
    }
    const o = t * this.gene, e = o + this.gene;
    if (u < 0.87) { const k = r.chance(0.7) ? this.n : 1; for (let j = i; j < e; j++) h[j] = j + k < e ? h[j + k] : r.int(B); return [h, t, `${i + 1}del${k}`]; }
    if (u < 0.93) { const k = r.chance(0.7) ? this.n : 1; for (let j = e - 1; j >= i + k; j--) h[j] = h[j - k]; for (let j = i; j < Math.min(i + k, e); j++) h[j] = r.int(B); return [h, t, `${i + 1}ins${k}`]; }
    if (u < 0.965) { const len = Math.min(3 + r.int(24), e - i); for (let j = 0; j < len; j++) h[i + j] = (B - 1) - g[i + len - 1 - j]; return [h, t, `${i + 1}inv${len}`]; }
    if (donor && u < 0.99) { h.set(donor.subarray(o, e), o); return [h, t, `gene ${t + 1} transfer`]; }
    const s = r.int(GENES) * this.gene; h.set(g.subarray(s, s + this.gene), o); return [h, t, `gene ${t + 1} copied over`];
  }
  text(g, a = 0, b = g.length) { let s = ''; for (let i = a; i < b; i++) s += LETTERS[g[i]]; return s; }
}

/** Body plan read out of expressed traits; the renderer turns this into a creature. */
export function bodyPlan(x) {
  const multi = x[T.multi] > 0.5 && x[T.cell] > 0.5, plant = x[T.photo] > 0.5;
  const logM = !multi ? -15 + 6 * x[T.cell] + 3 * x[T.size] : -4 + 9.2 * Math.pow(x[T.size], 1.5) + (x[T.cell] - 0.5) * 2;   // log10 kg
  const hab = x[T.habitat] < 0.42 ? 'water' : x[T.habitat] < 0.86 || x[T.limbType] < 0.62 ? 'land' : 'air';
  return {
    multi, plant, logM, mass: 10 ** logM, hab, len: multi ? 0.55 * Math.cbrt(10 ** logM) * (0.7 + 1.6 * x[T.stretch]) : 1e-6 * 10 ** (1.2 * x[T.cell]),
    seg: 1 + Math.round(x[T.seg] * 7), limbs: Math.round(clamp(x[T.limbs] * 1.25 - 0.12, 0, 1) * 5), limbLen: x[T.limbLen], limbType: hab === 'water' ? 1 : hab === 'air' ? 2 : 0,
    stretch: x[T.stretch], armor: x[T.armor], brain: x[T.brain], eyes: Math.round(x[T.eyes] * 6), hue: x[T.hue], pattern: x[T.pattern], pigment: x[T.pigment], carn: x[T.carn], hands: x[T.hands],
    swim: x[T.limbType],
  };
}
