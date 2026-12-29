// SYSTEM 37 - The Creature Library. The same trick as the planet library, for living things: an address walks a chain of
// keyed permutations and spells out a skeleton with flesh on it, skin, habits, a name and two genes. Every describable
// creature has exactly one address. This file does not know what a human or a dog is. (See speciesTargets.js.)
import { start, advance, keys, perm, readName, letterAfter } from './library.js';
import { hash2, hashString } from '../core/rng.js';
import { clamp } from '../core/units.js';
import { GENES, T } from '../life/dna.js';

export const BONES = 32, BB = 14, NAME = 22, COMMON = 14;
export const TR = [['logM', -6, 5.2], ['len', -3, 1.6], ['life', -1, 2.7], ['units', 0, 12], ['chrom', 0, 255], ['temp', 0, 63.75], ['speed', -2, 2], ['genome', 0, 12.75], ['cover', 4], ['hab', 4], ['diet', 5], ['aR', 0, 1], ['aG', 0, 1], ['aB', 0, 1], ['bR', 0, 1], ['bG', 0, 1], ['bB', 0, 1], ['cR', 0, 1], ['cG', 0, 1], ['cB', 0, 1], ['pat', 0, 1], ['pscale', 1, 12], ['ptype', 4], ['gloss', 0, 1], ['walk', 6], ['mind', 0, 1]];
export const SEC = { traits: { at: 0, n: 13 }, bones: { at: 13, n: BONES * BB / 2 }, names: { at: 13 + BONES * 7, n: 18 }, genes: { at: 31 + BONES * 7, n: 82 } }, WORDS = 113 + BONES * 7, FULL = 1n << BigInt(16 * WORDS);
export const VEC = 0.34, rad = (b) => 0.0015 + 0.13 * Math.pow(b / 255, 1.5), fl = (b) => 0.12 + 1.7 * b / 255;
export function readWords(digits, salt) { const out = new Uint16Array(WORDS); let s = start(salt), k = 0; for (; k < digits.length && k < WORDS; k++) { out[k] = perm(digits[k], keys(s)); s = advance(s, digits[k]); } for (; k < WORDS; k++) { s = advance(s, 0x5bd1); out[k] = s[1] & 0xffff; } return out; }
export function readCreature(digits, salt) {
  const words = readWords(digits, salt), b = (sec, i) => { const v = words[SEC[sec].at + (i >> 1)]; return i & 1 ? v >> 8 : v & 255; }, t = {}; TR.forEach(([k, lo, hi], i) => { const v = b('traits', i); t[k] = hi === undefined ? v % lo : lo + (hi - lo) * v / 255; });
  const bones = []; for (let i = 0; i < BONES; i++) { const g = (j) => b('bones', i * BB + j), f = g(12); bones.push({ on: i === 0 || f < 128, parent: i ? g(0) % i : -1, t: g(1) / 255, v: [2, 4, 6].map((j) => ((g(j) + 256 * g(j + 1)) / 65535 * 2 - 1) * VEC), ra: rad(g(8)), rb: rad(g(9)), fx: fl(g(10)), fy: fl(g(11)), mir: !!(f & 1), mat: f >> 1 & 7, mode: f >> 4 & 7 }); }
  const bases = []; for (let i = 0; i < SEC.genes.n * 8; i++) bases.push(words[SEC.genes.at + (i >> 3)] >> (2 * (i & 7)) & 3); return { words, t, bones, name: readName((i) => b('names', i), NAME), common: readName((i) => b('names', NAME + i), COMMON), bases };
}
/** Lay the bone tree out in space. Bones on a mirrored parent are mirrored too. */
export function skeleton(bones) { const out = []; bones.forEach((q, i) => { const par = i ? out[q.parent] : null; if (!q.on && i) { out.push(par ? { ...par, hidden: true } : null); return; } const a = par ? par.a.map((x, k) => x + (par.e[k] - x) * q.t) : [0, 0.3, 0]; out.push({ a, e: a.map((x, k) => x + q.v[k]), mir: q.mir || (par?.mir ?? false), q }); }); return out.filter((o) => o && !o.hidden); }
/** A body the renderer and the surface view can use like any other */
export function creatureBody(c, seed = 1) { const t = c.t, h = hashString(c.name + seed), x = new Float32Array(GENES).fill(0.5), hab = ['water', 'water', 'land', 'air'][t.hab]; x[T.brain] = t.mind; x[T.nerve] = 0.5 + 0.5 * t.mind; x[T.social] = 0.6; x[T.carn] = t.diet === 2 ? 0.8 : 0.3; x[T.photo] = 0; x[T.multi] = 0.9; x[T.cell] = 0.9; return { skeleton: skeleton(c.bones), x, hash: h, multi: true, plant: false, mass: 10 ** t.logM, logM: t.logM, len: 10 ** t.len, hab, segs: [{ limb: 1, len: 1, r: 1, spike: 0 }], form: 'flesh', template: true, sym: 1, stretch: 0.6, eyes: 2, hue: 0.1, hue2: 0.1, sat: 0.3, dark: 0.5, pattern: t.pat, pscale: t.pscale, ptype: t.ptype, gloss: t.gloss, cover: t.cover, rgbA: [t.aR, t.aG, t.aB], rgbB: [t.bR, t.bG, t.bB], rgbC: [t.cR, t.cG, t.cB], brain: t.mind, nerve: x[T.nerve], social: 0.6, hands: 0.5, carn: x[T.carn], pigment: 0.5, warp: [0, 0, 0, 0.5], stalk: 0, crest: 0, posture: 0, eyeSize: 0.1 }; }
