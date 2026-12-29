// SYSTEM 31 - Development. An embryo is a line of segments bathed in gradients of its own switch proteins. Each segment
// reads the local mix through the same regulatory network, so limbs, armour, colour and nerves differ along the body.
// No two genomes give the same field, so no two species share a shape. Rare individuals carry a fresh mutation.
import { Rng, hash2, hash3, hashString, u01 } from '../core/rng.js';
import { clamp, smooth, lerp } from '../core/units.js';
import { T, GENES, switchOn } from './dna.js';
import { NREG, settle } from './regulation.js';

export const FORMS = ['flesh', 'crystal', 'fractal', 'lattice', 'floater', 'plasma'];
export function genomeHash(g) { let h = 0x811c9dc5; for (let i = 0; i < g.length; i++) h = Math.imul(h ^ g[i] ^ (i << 3), 16777619); return h >>> 0; }

export function develop(H, genome, origin) {
  const { x, net } = H.full(genome), hs = genomeHash(genome), u = (k) => u01(hash2(hs, k));
  const multi = x[T.multi] > 0.5 && x[T.cell] > 0.42, plant = x[T.photo] > 0.5, N = multi ? 3 + Math.round(x[T.seg] * 5) : 1, segs = [];
  // Where along the body each switch protein is made, and how far it spreads, comes from its own sequence
  const mu = [], sg = []; for (let j = 0; j < NREG; j++) { const q = H.score(genome, GENES + j); mu.push(clamp(q * 1.3 - 0.15 + 0.25 * (u01(hash3(hs, 5, j)) - 0.5), 0, 1)); sg.push(0.14 + 0.5 * u01(hash3(hs, 6, net.motif[j].m[0] + 7 * j))); }
  const field = new Float32Array(NREG), read = (e, t, k = 2.4) => switchOn(x[t], clamp(0.5 + (e[t] - 0.5) * k * 0.6, 0, 1));
  for (let s = 0; s < N; s++) {
    const p = N > 1 ? s / (N - 1) : 0.5; for (let j = 0; j < NREG; j++) field[j] = net.reg[j] * 2.2 * Math.exp(-(((p - mu[j]) / sg[j]) ** 2));
    const e = settle(net, field), limb = read(e, T.limbs), taper = Math.sin(Math.PI * clamp(0.12 + 0.8 * p, 0, 1)) ** 0.7;
    segs.push({ p, r: clamp((0.35 + 0.9 * read(e, T.size)) * (0.55 + 0.6 * taper) * (1.25 - 0.55 * x[T.stretch]), 0.18, 1.35), limb: !plant && limb > 0.47 ? clamp((limb - 0.4) * 2, 0.2, 1) : 0, len: 0.3 + 1.5 * read(e, T.limbLen), spike: smooth(0.5, 0.95, read(e, T.armor)), hue: (x[T.hue] + (read(e, T.hue) - x[T.hue]) * 0.45 + 1) % 1, nerve: read(e, T.nerve), eye: read(e, T.eyes) });
  }
  const pairs = segs.filter((s) => s.limb > 0).length, want = Math.round(clamp(x[T.limbs] * 1.25 - 0.1, 0, 1) * 5); let extra = pairs - want;
  for (const s of [...segs].sort((a, b) => a.limb - b.limb)) if (extra > 0 && s.limb > 0) { s.limb = 0; extra--; }
  const logM = !multi ? -15 + 6 * x[T.cell] + 3 * x[T.size] : -4 + 9.2 * Math.pow(x[T.size], 1.5) + (x[T.cell] - 0.5) * 2, hab = origin.solvent === 'sky' ? 'air' : x[T.habitat] < 0.42 ? 'water' : x[T.habitat] < 0.86 || x[T.limbType] < 0.62 ? 'land' : 'air';
  const mass = 10 ** logM, len = multi ? 0.55 * Math.cbrt(mass) * (0.7 + 1.6 * x[T.stretch]) : 1e-6 * 10 ** (1.2 * x[T.cell]);
  return {
    x, net, hash: hs, multi, plant, mass, logM, len, hab, segs, form: multi || origin.form !== 'flesh' ? origin.form : 'flesh', stretch: x[T.stretch],
    sym: x[T.stretch] < 0.3 && u(1) < 0.75 ? 3 + Math.floor(u(2) * 6) : 1,                          // radial when squat, else mirror-symmetric
    head: clamp(0.35 + 0.9 * x[T.brain] + 0.4 * x[T.nerve] * u(3), 0.3, 1.5), neck: u(4) ** 2 * 1.4 * (hab === 'land' ? 1 : 0.5), tail: u(5) * 1.8 * x[T.stretch] + (hab === 'water' ? 0.5 : 0), eyes: Math.round(x[T.eyes] ** 1.4 * 8), eyeSize: 0.06 + 0.16 * u(6), stalk: u(7) > 0.8 ? u(8) * 0.5 : 0, crest: u(9) > 0.6 ? u(10) : 0, posture: hab === 'land' && x[T.hands] > 0.62 ? smooth(0.62, 0.85, x[T.hands]) : 0,
    foot: hab === 'water' ? 1 : hab === 'air' ? 2 : 0, wing: hab === 'air' ? 1 : 0, hue: x[T.hue], hue2: (x[T.hue] + 0.12 + 0.5 * u(11)) % 1, sat: 0.25 + 0.6 * u(12), dark: 0.25 + 0.6 * u(13), pattern: x[T.pattern], pscale: 2 + 9 * u(14), ptype: Math.floor(u(15) * 4), gloss: u(16), fuzz: hab !== 'water' ? smooth(0.55, 0.95, u(17)) : 0, jaw: x[T.carn], bend: u(18) - 0.5, warp: [u(19) - 0.5, u(20) - 0.5, u(21) - 0.5, u(22)], pigment: x[T.pigment],
    brain: x[T.brain], nerve: x[T.nerve], social: x[T.social], hands: x[T.hands], carn: x[T.carn],
  };
}
const MUTANTS = [['albino', (b) => { b.sat = 0.03; b.dark = 0.95; }], ['melanic', (b) => { b.dark = 0.06; }], ['giant', (b) => { b.mass *= 2.4; b.len *= 1.35; }], ['dwarf', (b) => { b.mass *= 0.2; b.len *= 0.6; }], ['extra limbs', (b) => { const s = b.segs.find((q) => !q.limb); if (s) { s.limb = 0.8; s.len = 1; } }], ['many eyes', (b) => { b.eyes = b.eyes * 2 + 1; }], ['horned', (b) => { b.crest = 1; b.segs.forEach((s) => (s.spike = Math.max(s.spike, 0.8))); }], ['wrong colours', (b) => { b.hue = (b.hue + 0.45) % 1; b.hue2 = (b.hue2 + 0.3) % 1; b.sat = 0.95; }], ['glowing', (b) => { b.glow = 1; }], ['long body', (b) => { b.stretch = 1; b.len *= 1.5; }]];
/** The n-th individual of a species: small natural variation, and about 1 in 60 shows a visible new mutation. */
export function individual(H, genome, origin, n, lawMut = 1) {
  const r = new Rng(hash3(genomeHash(genome), 0x1d1, n)); let g = genome, note = ''; const hits = n === 0 ? 0 : r.poisson(0.8 * Math.sqrt(lawMut)), notes = [];
  for (let i = 0; i < hits; i++) { const [q, t, s] = H.mutate(g, r, null); if (t < GENES && Math.abs(H.score(q, t) - H.score(g, t)) < 0.12) { g = q; notes.push(s); } }
  const b = develop(H, g, origin); b.mass *= Math.exp(r.normal(0, 0.09)); b.len *= Math.exp(r.normal(0, 0.03)); b.hue = (b.hue + r.normal(0, 0.008) + 1) % 1;
  if (n > 0 && r.chance(clamp(Math.sqrt(lawMut) / 60, 0, 0.5))) { const [k, f] = r.pick(MUTANTS); b.segs = b.segs.map((s) => ({ ...s })); f(b); note = k; }
  return { body: b, genome: g, mutant: note, changes: notes, n, age: r.next(), sex: r.int(2) };
}
