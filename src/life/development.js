// SYSTEM 31 - Development. An embryo is a line of segments bathed in gradients of its own switch proteins. Each segment
// reads the local mix through the same regulatory network, so limbs, armour, colour and nerves differ along the body.
// No two genomes give the same field, so no two species share a shape. Rare individuals carry a fresh mutation.
import { Rng, hash2, hash3, hashString, u01 } from '../core/rng.js';
import { clamp, smooth, lerp } from '../core/units.js';
import { T, GENES, switchOn, formOf } from './dna.js';
import { NREG, settle } from './regulation.js';

export const FORMS = ['flesh', 'crystal', 'fractal', 'lattice', 'floater', 'plasma'];
export function genomeHash(g) { let h = 0x811c9dc5; for (let i = 0; i < g.length; i++) h = Math.imul(h ^ g[i] ^ (i << 3), 16777619); return h >>> 0; }

export function develop(H, genome, origin, ctx = null) {
  if (ctx?.sig) H.feel(ctx.sig); const full0 = H.full(genome), z = formOf(full0.x), env = ctx?.env || null, eco = { load: z[0], warm: z[1], reach: z[2], eye: z[3], armor: z[4], camo: z[5], stream: z[6], lung: z[7], sail: z[8], feel: z[9] };
  const { x, net } = full0, hs = genomeHash(genome), u = (k) => u01(hash2(hs, k));
  const multi = x[T.multi] > 0.5 && x[T.cell] > 0.42, plant = x[T.photo] > 0.5, N = multi ? 3 + Math.round(x[T.seg] * 5) : 1, segs = [];
  // Where along the body each switch protein is made, and how far it spreads, comes from its own sequence
  const mu = [], sg = []; for (let j = 0; j < NREG; j++) { const q = H.score(genome, GENES + j); mu.push(clamp(q * 1.3 - 0.15 + 0.25 * (u01(hash3(hs, 5, j)) - 0.5), 0, 1)); sg.push(0.14 + 0.5 * u01(hash3(hs, 6, net.motif[j].m[0] + 7 * j))); }
  const field = new Float32Array(NREG), read = (e, t, k = 2.4) => switchOn(x[t], clamp(0.5 + (e[t] - 0.5) * k * 0.6, 0, 1));
  for (let s = 0; s < N; s++) {
    const p = N > 1 ? s / (N - 1) : 0.5; for (let j = 0; j < NREG; j++) field[j] = net.reg[j] * 2.2 * Math.exp(-(((p - mu[j]) / sg[j]) ** 2));
    const e = settle(net, field), limb = read(e, T.limbs), taper = Math.sin(Math.PI * clamp(0.12 + 0.8 * p, 0, 1)) ** 0.7;
    segs.push({ p, r: clamp((0.35 + 0.9 * read(e, T.size)) * (0.55 + 0.6 * taper) * (1.25 - 0.55 * x[T.stretch]), 0.18, 1.35), limb: !plant && limb > 0.47 ? clamp((limb - 0.4) * 2, 0.2, 1) : 0, len: 0.3 + 1.5 * read(e, T.limbLen), spike: smooth(0.5, 0.95, read(e, T.armor)), hue: (x[T.hue] + (read(e, T.hue) - x[T.hue]) * 0.45 + 1) % 1, nerve: read(e, T.nerve), eye: read(e, T.eyes) });
  }
  const pairs = segs.filter((s) => s.limb > 0).length, lm = clamp(x[T.limbs] * 1.2 - 0.06, 0, 1), want = lm < 0.1 ? 0 : lm < 0.26 ? 1 : lm < 0.68 ? 2 : lm < 0.88 ? 3 : lm < 0.96 ? 4 : 5; let extra = pairs - want;
  for (const s of [...segs].sort((a, b) => a.limb - b.limb)) if (extra > 0 && s.limb > 0) { s.limb = 0; extra--; }
  const logM = !multi ? -15 + 6 * x[T.cell] + 3 * x[T.size] : -4 + 9.2 * Math.pow(x[T.size], 1.5) + (x[T.cell] - 0.5) * 2, hab = origin.solvent === 'sky' ? 'air' : x[T.habitat] < 0.42 ? 'water' : x[T.habitat] < 0.86 || x[T.limbType] < 0.62 ? 'land' : 'air';
  const mass = 10 ** logM, len = multi ? 0.55 * Math.cbrt(mass) * (0.7 + 1.6 * x[T.stretch]) : 1e-6 * 10 ** (1.2 * x[T.cell]);
  // Growth programs: extra branching outgrowths whose rule is written by the switch genes. Most bodies have one or two, some none.
  const grow = [], ng = !multi || plant ? 0 : u(30) < 0.36 ? 0 : u(30) < 0.78 ? 1 : u(30) < 0.95 ? 2 : 3;
  for (let k = 0; k < Math.min(4, ng); k++) { const j = Math.floor(u(31 + k * 9) * NREG), v = (i) => u(100 + k * 16 + i), a = net.reg[j]; grow.push({ at: v(0), sym: v(1) < 0.55 ? 2 : v(1) < 0.8 ? 3 + Math.floor(v(2) * 5) : 1, up: v(3) * 2.2 - 0.6, out: 0.25 + v(4), back: v(5) * 1.6 - 0.8, len: 0.07 + 0.22 * v(6) ** 1.3 * (0.6 + a * 0.6), thick: 0.014 + 0.05 * v(7) ** 2, depth: 1 + Math.floor(v(8) * 2.99), nb: 1 + Math.floor(v(9) * 2.8), ang: 0.25 + 0.9 * v(10), ratio: 0.5 + 0.35 * v(11), curl: (v(12) - 0.5) * 2.4, tip: [1, 0, 2, 4, 1, 3, 2][Math.floor(v(13) * 7)], swing: v(14), mat: v(15) < 0.6 ? 0 : v(15) < 0.8 ? 2 : 3 }); }
  return {
    z, sig: ctx?.sig || null, env, eco, camo: u(70) > 0.9 ? 0 : clamp(eco.camo, 0, 1), grow, twist: 0, hump: u(28) ** 3, flat: Math.pow(2, (u(29) - 0.5) * 1.5), tilt: 0, bulk: (0.72 + 0.62 * u(50)) * (1 + 0.22 * eco.warm + 0.2 * Math.max(0, eco.lung)), chest: 0.5 * u(51) ** 1.5, hip: 0.4 * u(52) ** 1.5, leg: 0.6 + 0.9 * u(53), snout: u(54), ear: u(55), earS: 0.4 + 0.9 * u(56), dorsal: u(57), slim: u(58), arch: u(59) - 0.5, tailT: 0.4 + 0.8 * u(60), legStyle: u(63) < 0.42 ? 0 : u(63) < 0.58 ? 1 : u(63) < 0.74 ? 2 : u(63) < 0.88 ? 4 : 3, sail: u(64) > 0.8 ? u(65) : 0, heads: u(66) > 0.965 ? 2 : 1, cover: eco.armor > 0.55 && u(67) < 0.7 ? 3 : hab !== 'water' && eco.warm > 0.35 && u(68) < 0.85 ? 2 : hab !== 'water' && eco.warm < -0.35 && u(68) < 0.8 ? (u(69) < 0.6 ? 0 : 1) : hab === 'water' ? (u(61) < 0.55 ? 0 : u(61) < 0.92 ? 1 : 3) : x[T.armor] > 0.68 ? 3 : u(61) < 0.42 ? 2 : u(61) < 0.78 ? 1 : 0,
    x, net, hash: hs, multi, plant, mass, logM, len, hab, segs, form: multi || origin.form !== 'flesh' ? origin.form : 'flesh', stretch: x[T.stretch],
    sym: x[T.stretch] < 0.3 && u(1) < 0.75 ? 3 + Math.floor(u(2) * 6) : 1,                          // radial when squat, else mirror-symmetric
    head: clamp(0.35 + 0.9 * x[T.brain] + 0.4 * x[T.nerve] * u(3), 0.3, 1.5), neck: u(4) ** 2 * 1.4 * (hab === 'land' ? 1 : 0.5), tail: u(5) * 1.8 * x[T.stretch] + (hab === 'water' ? 0.5 : 0), eyes: eco.eye < -0.6 ? 0 : Math.max(eco.eye > 0.4 && x[T.eyes] > 0.2 ? 1 : 0, Math.round(x[T.eyes] ** 1.4 * 8)), eyeSize: (0.05 + 0.13 * u(6)) * (1 + 0.9 * eco.eye), stalk: u(7) > 0.86 ? 0.2 + u(8) * 0.4 : 0, crest: u(9) > 0.58 ? u(10) : 0, posture: hab === 'land' && x[T.hands] > 0.62 ? smooth(0.62, 0.85, x[T.hands]) : 0,
    foot: hab === 'water' ? 1 : hab === 'air' ? 2 : 0, wing: hab === 'air' ? 1 : 0, hue: x[T.hue], hue2: (x[T.hue] + 0.12 + 0.5 * u(11)) % 1, sat: 0.16 + 0.5 * u(12) ** 1.2 + (u(62) > 0.8 ? 0.25 : 0), dark: 0.18 + 0.6 * u(13), pattern: x[T.pattern], pscale: 2 + 9 * u(14), ptype: Math.floor(u(15) * 4), gloss: u(16), fuzz: 0, jaw: x[T.carn], bend: u(18) - 0.5, warp: [u(19) - 0.5, u(20) - 0.5, u(21) - 0.5, u(22)], pigment: x[T.pigment],
    brain: x[T.brain], nerve: x[T.nerve], social: x[T.social], hands: x[T.hands], carn: x[T.carn],
  };
}
const MUTANTS = [['albino', (b) => { b.sat = 0.03; b.dark = 0.95; }], ['melanic', (b) => { b.dark = 0.06; }], ['giant', (b) => { b.mass *= 2.4; b.len *= 1.35; }], ['dwarf', (b) => { b.mass *= 0.2; b.len *= 0.6; }], ['extra limbs', (b) => { const s = b.segs.find((q) => !q.limb); if (s) { s.limb = 0.8; s.len = 1; } }], ['many eyes', (b) => { b.eyes = b.eyes * 2 + 1; }], ['horned', (b) => { b.crest = 1; b.segs.forEach((s) => (s.spike = Math.max(s.spike, 0.8))); }], ['wrong colours', (b) => { b.hue = (b.hue + 0.45) % 1; b.hue2 = (b.hue2 + 0.3) % 1; b.sat = 0.95; }], ['glowing', (b) => { b.glow = 1; }], ['long body', (b) => { b.stretch = 1; b.len *= 1.5; }]];
/** The n-th individual of a species: small natural variation, and about 1 in 60 shows a visible new mutation. */
export function individual(H, genome, origin, n, lawMut = 1, ctx = null) {
  const r = new Rng(hash3(genomeHash(genome), 0x1d1, n)); let g = genome, note = ''; const hits = n === 0 ? 0 : r.poisson(0.8 * Math.sqrt(lawMut)), notes = [];
  for (let i = 0; i < hits; i++) { const [q, t, s] = H.mutate(g, r, null); if (t < GENES && Math.abs(H.score(q, t) - H.score(g, t)) < 0.12) { g = q; notes.push(s); } }
  const b = develop(H, g, origin, ctx); b.mass *= Math.exp(r.normal(0, 0.09)); b.len *= Math.exp(r.normal(0, 0.03)); b.hue = (b.hue + r.normal(0, 0.008) + 1) % 1;
  if (n > 0 && r.chance(clamp(Math.sqrt(lawMut) / 60, 0, 0.5))) { const [k, f] = r.pick(MUTANTS); b.segs = b.segs.map((s) => ({ ...s })); f(b); note = k; }
  return { body: b, genome: g, mutant: note, changes: notes, n, age: r.next(), sex: r.int(2) };
}
